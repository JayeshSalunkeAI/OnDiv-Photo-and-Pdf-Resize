import { chromium } from 'playwright';

const base = (process.argv[2] || 'https://ondiv-tools.pages.dev').replace(/\/$/, '');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems = [];
const consoleErrors = [];

page.on('console', (message) => {
  if (message.type() === 'error' && !page.url().includes('/404-check/')) {
    consoleErrors.push(`${page.url()} :: ${message.text()}`);
  }
});
page.on('requestfailed', (request) => {
  problems.push(`request failed: ${request.url()} ${request.failure()?.errorText ?? ''}`);
});

const sitemap = await (await fetch(`${base}/sitemap-0.xml`)).text();
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
routes.push('/404-check/');
console.log(`Routes: ${routes.length}`);

const links = new Set();
for (const route of routes) {
  const response = await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
  const status = response?.status() ?? 0;
  const expected = route === '/404-check/' ? 404 : 200;
  if (status !== expected) problems.push(`${route} returned ${status}, expected ${expected}`);

  const info = await page.evaluate(() => ({
    h1s: document.querySelectorAll('h1').length,
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    links: [...document.querySelectorAll('a[href]')].map((anchor) => anchor.href),
  }));

  if (route !== '/404-check/') {
    if (info.h1s !== 1) problems.push(`${route} has ${info.h1s} h1 elements`);
    if (!info.canonical.startsWith(base)) problems.push(`${route} canonical is ${info.canonical}`);
    if (!info.robots.includes('index')) problems.push(`${route} robots is ${info.robots}`);
    if (info.overflow > 1) problems.push(`${route} overflows by ${info.overflow}px`);
  } else if (!info.robots.includes('noindex')) {
    problems.push('404 page is not noindex');
  }

  for (const link of info.links) {
    if (route !== '/404-check/' && link.startsWith(base)) links.add(link);
  }
}

console.log(`Internal links: ${links.size}`);
for (const link of links) {
  const response = await page.request.get(link, { maxRedirects: 0 });
  if (response.status() >= 400) problems.push(`broken link ${link} -> ${response.status()}`);
}

for (const asset of ['/og.png', '/favicon.svg', '/favicon-32.png', '/favicon-192.png', '/favicon-512.png', '/apple-touch-icon.png', '/site.webmanifest', '/sitemap-index.xml', '/sitemap-0.xml', '/robots.txt']) {
  const response = await page.request.get(`${base}${asset}`);
  if (response.status() !== 200) problems.push(`asset ${asset} -> ${response.status()}`);
}

if (consoleErrors.length > 0) {
  console.log('\nConsole errors:');
  for (const error of consoleErrors) console.log(' -', error);
}

await browser.close();

if (problems.length > 0) {
  console.error('\nProblems:');
  for (const problem of problems) console.error(' -', problem);
  process.exit(1);
}
console.log('\nLive crawl passed: every route, internal link, and asset is healthy.');
