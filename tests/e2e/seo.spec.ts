import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const routes = [
  { path: '/', h1: /Resize for the form/ },
  { path: '/photo/', h1: /Resize a photo for your exam/ },
  { path: '/pdf/', h1: /Shrink a PDF/ },
  { path: '/photo-sheet/', h1: /Print passport photos/ },
  { path: '/guides/', h1: /numbers behind the form/ },
  { path: '/guides/passport-photo-size/', h1: /Passport photo size/ },
  { path: '/guides/resize-image-to-100kb/', h1: /Resize an image to 100 KB/ },
  { path: '/guides/compress-pdf-to-200kb/', h1: /Compress a PDF to 200 KB/ },
  { path: '/about/', h1: /Small tools/ },
  { path: '/privacy/', h1: /Your files stay in the tab/ },
  { path: '/terms/', h1: /Free tools, sensible rules/ },
];

test.describe('SEO and crawler metadata', () => {
  for (const route of routes) {
    test(`${route.path} has complete indexable metadata`, async ({ page }) => {
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);

      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText(route.h1);

      const title = await page.title();
      expect(title.length).toBeGreaterThan(15);
      expect(title.length).toBeLessThan(80);

      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description?.length ?? 0).toBeGreaterThan(50);
      expect(description?.length ?? 0).toBeLessThan(220);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toContain('https://ondiv-tools.pages.dev');
      if (route.path !== '/') expect(canonical).toContain(route.path);

      const robots = await page.locator('meta[name="robots"]').getAttribute('content');
      expect(robots).toContain('index');

      const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
      const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(ogTitle).toBe(title);
      expect(ogImage).toContain('/og.png');

      const schemas = await page.locator('script[type="application/ld+json"]').count();
      expect(schemas).toBeGreaterThan(0);

      const lang = await page.locator('html').getAttribute('lang');
      expect(lang).toBe('en');
    });
  }

  test('tool pages expose WebApplication, FAQ, and breadcrumb schema', async ({ page }) => {
    for (const path of ['/photo/', '/pdf/', '/photo-sheet/']) {
      await page.goto(path);
      const types = await page.$$eval('script[type="application/ld+json"]', (scripts) =>
        scripts.flatMap((script) => {
          const parsed = JSON.parse(script.textContent ?? '{}');
          return parsed['@type'] ? [parsed['@type']] : [];
        }),
      );
      expect(types).toContain('WebApplication');
      expect(types).toContain('FAQPage');
      expect(types).toContain('BreadcrumbList');
    }
  });

  test('robots.txt points to the sitemap index', async ({ request }) => {
    const response = await request.get('/robots.txt');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('User-agent: *');
    expect(body).toContain('Allow: /');
    expect(body).toContain('Sitemap: https://ondiv-tools.pages.dev/sitemap-index.xml');
  });

  test('sitemap includes every public page and excludes 404', async ({ request }) => {
    const index = await request.get('/sitemap-index.xml');
    expect(index.status()).toBe(200);
    expect(await index.text()).toContain('sitemap-0.xml');

    const sitemap = await request.get('/sitemap-0.xml');
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    for (const path of ['/photo/', '/pdf/', '/photo-sheet/', '/guides/', '/about/', '/privacy/', '/terms/']) {
      expect(xml).toContain(`https://ondiv-tools.pages.dev${path}`);
    }
    expect(xml).not.toContain('/404');
  });

  test('unknown pages return 404 with noindex', async ({ page }) => {
    const response = await page.goto('/definitely-not-a-real-page/');
    expect(response?.status()).toBe(404);
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).toContain('noindex');
  });

  test('security and cache headers are configured for Pages', async () => {
    const headers = await readFile('public/_headers', 'utf8');
    expect(headers).toContain('Content-Security-Policy');
    expect(headers).toContain("'wasm-unsafe-eval'");
    expect(headers).toContain("worker-src 'self' blob:");
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('Cache-Control: public, max-age=31536000, immutable');

    const redirects = await readFile('public/_redirects', 'utf8');
    expect(redirects).toContain('/photo /photo/ 301');
  });
});
