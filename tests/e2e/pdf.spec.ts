import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const sample = 'tests/fixtures/sample.pdf';
const sampleTwo = 'tests/fixtures/sample-2.pdf';

async function downloadPdf(page: import('@playwright/test').Page, buttonSelector: string): Promise<Uint8Array> {
  const downloadPromise = page.waitForEvent('download');
  await page.locator(buttonSelector).first().click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  return new Uint8Array(await readFile(path!));
}

test.describe('PDF tool', () => {
  test('strong compression hits a target KB and keeps the page size', async ({ page }) => {
    await page.goto('/pdf/');
    await page.setInputFiles('#pdf-input', sample);
    await expect(page.locator('#pdf-count')).toHaveText('1 file');
    await expect(page.locator('.file-sub')).toContainText('1 page', { timeout: 20_000 });

    await page.selectOption('#pdf-dpi', '96');
    await page.fill('#pdf-target-kb', '120');
    await page.click('#pdf-process');

    await expect(page.locator('#pdf-results-count')).toHaveText('1 ready', { timeout: 90_000 });
    const bytes = await downloadPdf(page, '[data-download]');
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(bytes.length).toBeLessThanOrEqual(120 * 1024 + 2048);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.abs(width - 595.28)).toBeLessThan(1.5);
    expect(Math.abs(height - 841.89)).toBeLessThan(1.5);
  });

  test('lossless cleanup produces a valid PDF no larger than the original', async ({ page }) => {
    const original = await readFile(sample);
    await page.goto('/pdf/');
    await page.setInputFiles('#pdf-input', sample);
    await page.click('button[data-compression="lossless"]');
    await page.click('#pdf-process');

    await expect(page.locator('#pdf-results-count')).toHaveText('1 ready', { timeout: 60_000 });
    const bytes = await downloadPdf(page, '[data-download]');
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(bytes.length).toBeLessThanOrEqual(original.length);
  });

  test('resizes pages to A5 with the correct physical dimensions', async ({ page }) => {
    await page.goto('/pdf/');
    await page.setInputFiles('#pdf-input', sample);
    await page.click('button[data-pdf-mode="resize"]');
    await page.selectOption('#pdf-page-size', 'a5');
    await page.click('#pdf-process');

    await expect(page.locator('#pdf-results-count')).toHaveText('1 ready', { timeout: 60_000 });
    const bytes = await downloadPdf(page, '[data-download]');
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.abs(width - 419.53)).toBeLessThan(1.5);
    expect(Math.abs(height - 595.28)).toBeLessThan(1.5);
  });

  test('processes two PDFs as a batch and zips both outputs', async ({ page }) => {
    await page.goto('/pdf/');
    await page.setInputFiles('#pdf-input', [sample, sampleTwo]);
    await expect(page.locator('#pdf-count')).toHaveText('2 files');
    await page.click('button[data-compression="lossless"]');
    await page.click('#pdf-process');

    await expect(page.locator('#pdf-results-count')).toHaveText('2 ready', { timeout: 90_000 });
    const downloadPromise = page.waitForEvent('download');
    await page.click('#pdf-download-all');
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = await readFile(path!);

    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
    expect(names).toHaveLength(2);
  });
});
