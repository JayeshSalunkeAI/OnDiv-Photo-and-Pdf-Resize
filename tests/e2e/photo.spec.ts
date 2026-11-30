import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const portrait = 'tests/fixtures/portrait.jpg';
const wide = 'tests/fixtures/wide.jpg';

test.describe('photo tool', () => {
  test('resizes a passport photo to exact pixels and a target KB without uploading', async ({ page }) => {
    const writes: string[] = [];
    const external: string[] = [];
    page.on('request', (request) => {
      if (!['GET', 'HEAD'].includes(request.method())) writes.push(request.url());
      const url = new URL(request.url());
      if (url.protocol.startsWith('http') && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
        external.push(request.url());
      }
    });

    await page.goto('/photo/');
    await expect(page).toHaveTitle(/Photo Resizer/);
    await page.setInputFiles('#photo-input', portrait);
    await expect(page.locator('#photo-count')).toHaveText('1 file');

    await page.selectOption('#photo-preset', 'passport');
    await expect(page.locator('#photo-output-dims')).toHaveText('413 × 531 px');
    await page.fill('#photo-target-kb', '100');

    writes.length = 0;
    external.length = 0;
    await page.click('#photo-process');

    await expect(page.locator('#photo-results-count')).toHaveText('1 ready', { timeout: 60_000 });
    await expect(page.locator('.result-meta').first()).toContainText('413 × 531 px');

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-download]').first().click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).toBeTruthy();
    const bytes = await readFile(path!);
    const metadata = await sharp(bytes).metadata();

    expect(metadata.width).toBe(413);
    expect(metadata.height).toBe(531);
    expect(metadata.format).toBe('jpeg');
    expect(bytes.length).toBeLessThanOrEqual(100 * 1024);
    expect(writes).toEqual([]);
    expect(external).toEqual([]);
  });

  test('fills letterbox padding with the chosen background colour', async ({ page }) => {
    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', wide);
    await page.selectOption('#photo-preset', 'passport');
    await page.click('button[data-bg="#dbe7f5"]');
    await page.uncheck('#photo-replace');
    await page.fill('#photo-target-kb', '100');
    await page.click('#photo-process');

    await expect(page.locator('#photo-results-count')).toHaveText('1 ready', { timeout: 60_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-download]').first().click();
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = await readFile(path!);
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });

    expect(info.width).toBe(413);
    expect(info.height).toBe(531);
    const [r, g, b] = [data[0], data[1], data[2]];
    expect(Math.abs(r - 219)).toBeLessThanOrEqual(15);
    expect(Math.abs(g - 231)).toBeLessThanOrEqual(15);
    expect(Math.abs(b - 245)).toBeLessThanOrEqual(15);
  });

  test('processes a batch and downloads a ZIP with every result', async ({ page }) => {
    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', [portrait, wide]);
    await expect(page.locator('#photo-count')).toHaveText('2 files');
    await page.selectOption('#photo-preset', 'passport');
    await page.fill('#photo-target-kb', '100');
    await page.click('#photo-process');

    await expect(page.locator('#photo-results-count')).toHaveText('2 ready', { timeout: 90_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.click('#photo-download-all');
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = await readFile(path!);

    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
    expect(names).toHaveLength(2);
    expect(names.every((name) => name.endsWith('.jpg'))).toBe(true);
  });

  test('accepts PNG and reports a useful warning when the target cannot be met', async ({ page }) => {
    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', 'tests/fixtures/portrait.png');
    await page.selectOption('#photo-preset', 'passport');
    await page.click('button[data-format="image/png"]');
    await page.fill('#photo-target-kb', '20');
    await page.click('#photo-process');

    await expect(page.locator('#photo-results-count')).toHaveText('1 ready', { timeout: 60_000 });
    await expect(page.locator('#photo-results-list')).toContainText('PNG is lossless');
  });
});
