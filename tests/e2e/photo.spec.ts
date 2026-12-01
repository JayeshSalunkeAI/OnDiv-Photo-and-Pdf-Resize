import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const portrait = 'tests/fixtures/portrait.jpg';
const wide = 'tests/fixtures/wide.jpg';
const signature = 'tests/fixtures/signature.png';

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

  test('applies the official exam and ID preset values, including 200 DPI', async ({ page }) => {
    await page.goto('/photo/');

    await page.selectOption('#photo-preset', 'pan-photo');
    await expect(page.locator('#photo-output-dims')).toHaveText('197 × 276 px');
    await expect(page.locator('#photo-dpi')).toHaveValue('200');
    await expect(page.locator('#photo-kb-hint')).toHaveText('Max 20 KB');
    await expect(page.locator('#photo-preset-hint')).toContainText('2.5 × 3.5 cm at 200 DPI');
    await expect(page.locator('#photo-preset-hint a')).toHaveAttribute('href', /proteantech/);

    await page.selectOption('#photo-preset', 'ibps-photo');
    await expect(page.locator('#photo-output-dims')).toHaveText('200 × 230 px');
    await expect(page.locator('#photo-kb-hint')).toHaveText('20–50 KB');

    await page.selectOption('#photo-preset', 'dl-photo');
    await expect(page.locator('#photo-output-dims')).toHaveText('420 × 525 px');
    await expect(page.locator('#photo-kb-hint')).toHaveText('Max 20 KB');

    await page.selectOption('#photo-preset', 'gate-photo');
    await expect(page.locator('#photo-output-dims')).toHaveText('413 × 531 px');
    await expect(page.locator('#photo-kb-hint')).toHaveText('5–600 KB');

    await page.selectOption('#photo-preset', 'aadhaar-photo');
    await expect(page.locator('#photo-target-wrap')).toBeHidden();
    await expect(page.locator('#photo-quality-wrap')).toBeVisible();

    await page.selectOption('#photo-preset', 'voter-photo');
    await expect(page.locator('#photo-output-dims')).toHaveText('413 × 531 px');
    await expect(page.locator('#photo-target-wrap')).toBeHidden();
    await expect(page.locator('#photo-preset-hint')).toContainText('ECI Form 6');

    await page.selectOption('#photo-preset', 'nta-signature');
    await expect(page.locator('#photo-width')).toHaveValue('');
    await expect(page.locator('#photo-height')).toHaveValue('');
    await expect(page.locator('#photo-output-dims')).toHaveText('Original size');
    await expect(page.locator('#photo-kb-hint')).toHaveText('10–100 KB');
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="cutout"]')).toBeDisabled();
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="fill"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('fills letterbox padding with the chosen background colour', async ({ page }) => {
    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', wide);
    await page.selectOption('#photo-preset', 'passport');

    await expect(page.locator('button[data-bg="#dbe7f5"]')).toHaveCSS('background-color', 'rgb(219, 231, 245)');
    await page.click('button[data-bg="#dbe7f5"]');
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="fill"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="cutout"]')).toHaveAttribute('aria-pressed', 'false');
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

  test('removes the portrait background on-device when Remove bg is selected', async ({ page }) => {
    test.setTimeout(180_000);
    const external: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith('http') && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
        external.push(request.url());
      }
    });

    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', portrait);
    await page.selectOption('#photo-preset', 'mpsc-photo');
    await page.click('button[data-bg="#ffffff"]');

    await expect(page.locator('#photo-bg-mode button[data-bg-mode="fill"]')).toBeEnabled();
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="cutout"]')).toBeEnabled();
    await page.click('#photo-bg-mode button[data-bg-mode="cutout"]');
    await expect(page.locator('#photo-model-note')).toBeVisible();
    await expect(page.locator('#photo-model-note')).toContainText('about 15 MB');

    await page.click('#photo-process');
    await expect(page.locator('#photo-results-count')).toHaveText('1 ready', { timeout: 150_000 });
    await expect(page.locator('#photo-results-list')).not.toContainText('No person was detected');

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-download]').first().click();
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = await readFile(path!);
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });

    const corner = [data[0], data[1], data[2]];
    expect(corner.every((value) => value >= 235)).toBe(true);
    const centerOffset = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 3;
    const center = [data[centerOffset], data[centerOffset + 1], data[centerOffset + 2]];
    expect(center.some((value) => value < 245)).toBe(true);
    expect(external).toEqual([]);
  });

  test('signature presets fill white, disable cutout, and keep the signature ink', async ({ page }) => {
    await page.goto('/photo/');
    await page.setInputFiles('#photo-input', signature);
    await page.selectOption('#photo-preset', 'mpsc-signature');

    await expect(page.locator('#photo-output-dims')).toHaveText('413 × 177 px');
    await expect(page.locator('#photo-kb-hint')).toHaveText('Max 50 KB');
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="fill"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#photo-bg-mode button[data-bg-mode="cutout"]')).toBeDisabled();
    await expect(page.locator('#photo-bg-hint')).toContainText('white fill');

    await page.click('#photo-process');
    await expect(page.locator('#photo-results-count')).toHaveText('1 ready', { timeout: 60_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-download]').first().click();
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = await readFile(path!);
    const metadata = await sharp(bytes).metadata();
    const { data } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });

    expect(metadata.width).toBe(413);
    expect(metadata.height).toBe(177);
    expect(metadata.format).toBe('jpeg');
    expect(data[0]).toBeGreaterThan(245);
    expect(data[1]).toBeGreaterThan(245);
    expect(data[2]).toBeGreaterThan(245);
    expect([...data].filter((value) => value < 80).length).toBeGreaterThan(100);
    expect(bytes.length).toBeLessThanOrEqual(50 * 1024);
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
