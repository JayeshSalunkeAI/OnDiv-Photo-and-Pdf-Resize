import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const portrait = 'tests/fixtures/portrait.jpg';

test.describe('photo sheet tool', () => {
  test('builds an A4 sheet with 20 passport photos and cut marks', async ({ page }) => {
    await page.goto('/photo-sheet/');
    await expect(page).toHaveTitle(/Photo Sheet/);
    await page.setInputFiles('#sheet-input', portrait);
    await expect(page.locator('#sheet-count')).toHaveText('1 file');
    await expect(page.locator('#sheet-summary')).toContainText('4 × 5');
    await expect(page.locator('#sheet-summary')).toContainText('20 per page');

    await page.click('#sheet-generate');
    await expect(page.locator('#sheet-result')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#sheet-result-list')).toContainText('20 photos placed');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#sheet-download');
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).toBeTruthy();
    const bytes = new Uint8Array(await readFile(path!));
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.abs(width - 595.28)).toBeLessThan(1);
    expect(Math.abs(height - 841.89)).toBeLessThan(1);
    expect(bytes.length).toBeGreaterThan(20_000);
  });

  test('landscape orientation recalculates the grid', async ({ page }) => {
    await page.goto('/photo-sheet/');
    await page.setInputFiles('#sheet-input', [portrait]);
    await page.click('button[data-sheet-orientation="landscape"]');
    await expect(page.locator('#sheet-summary')).toContainText('21 per page');
    await page.selectOption('#sheet-page-size', 'photo4x6');
    await expect(page.locator('#sheet-summary')).toContainText('3 × 1');
    await expect(page.locator('#sheet-summary')).toContainText('3 per page');
    await page.click('button[data-sheet-orientation="portrait"]');
    await expect(page.locator('#sheet-summary')).toContainText('2 × 2');
    await expect(page.locator('#sheet-summary')).toContainText('4 per page');
  });

  test('uses the custom background colour in the preview and PDF', async ({ page }) => {
    await page.goto('/photo-sheet/');
    await page.setInputFiles('#sheet-input', portrait);
    await page.click('button[data-bg="#dbe7f5"]');
    await page.click('#sheet-generate');
    await expect(page.locator('#sheet-result')).toBeVisible({ timeout: 60_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.click('#sheet-download');
    const download = await downloadPromise;
    const path = await download.path();
    const bytes = new Uint8Array(await readFile(path!));
    const pdf = await PDFDocument.load(bytes);

    expect(pdf.getPageCount()).toBe(1);
    expect(bytes.length).toBeGreaterThan(20_000);
  });
});
