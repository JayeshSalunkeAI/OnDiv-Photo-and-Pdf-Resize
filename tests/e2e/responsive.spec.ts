import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

const routes = ['/', '/photo/', '/pdf/', '/photo-sheet/', '/guides/', '/guides/passport-photo-size/', '/privacy/'];

test.describe('mobile layout', () => {
  for (const route of routes) {
    test(`${route} has no horizontal overflow`, async ({ page }) => {
      await page.goto(route);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test('tool controls remain usable and labelled at 390 px', async ({ page }) => {
    await page.goto('/photo/');
    await expect(page.locator('#photo-dropzone')).toBeVisible();
    await expect(page.locator('#photo-process')).toBeVisible();
    await expect(page.locator('#photo-width')).toBeVisible();

    const width = await page.locator('#photo-process').evaluate((element) => element.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(250);
  });
});
