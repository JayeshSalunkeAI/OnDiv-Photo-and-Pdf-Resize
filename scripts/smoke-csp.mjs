import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const base = (process.argv[2] || 'http://127.0.0.1:8788').replace(/\/$/, '');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems = [];

page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().startsWith('INFO:')) {
    problems.push(`console: ${message.text()}`);
  }
});
page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));

async function photoRun({ cutout }) {
  await page.goto(`${base}/photo/`);
  await page.setInputFiles('#photo-input', 'tests/fixtures/portrait.jpg');
  await page.selectOption('#photo-preset', 'passport');
  if (cutout) {
    await page.click('button[data-bg="#ffffff"]');
    await page.click('button[data-bg-mode="cutout"]');
  }
  await page.click('#photo-process');
  await page.locator('#photo-results').waitFor({ state: 'visible', timeout: 240_000 });
  const warning = await page.locator('#photo-results-list .hint').first().textContent().catch(() => null);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-download]').first().click();
  const download = await downloadPromise;
  const path = await download.path();
  return { bytes: await readFile(path), warning };
}

const plain = await photoRun({ cutout: false });
const plainMeta = await sharp(plain.bytes).metadata();
console.log(`[smoke] photo: ${plainMeta.width}x${plainMeta.height}, ${(plain.bytes.length / 1024).toFixed(1)} KB`);

const swatchColour = await page
  .locator('button[data-bg="#dbe7f5"]')
  .evaluate((element) => getComputedStyle(element).backgroundColor);
console.log(`[smoke] blue swatch: ${swatchColour}`);
if (swatchColour !== 'rgb(219, 231, 245)') {
  problems.push(`blue swatch is not styled (got ${swatchColour})`);
}

const replaced = await photoRun({ cutout: true });
const { data } = await sharp(replaced.bytes).raw().toBuffer({ resolveWithObject: true });
const corner = [data[0], data[1], data[2]];
console.log(`[smoke] background cutout: corner rgb(${corner.join(', ')}), warning=${replaced.warning ?? 'none'}`);

await page.goto(`${base}/pdf/`);
await page.setInputFiles('#pdf-input', 'tests/fixtures/sample.pdf');
await page.locator('.file-sub').filter({ hasText: '1 page' }).waitFor({ timeout: 20_000 });
await page.selectOption('#pdf-dpi', '96');
await page.fill('#pdf-target-kb', '120');
await page.click('#pdf-process');
await page.locator('#pdf-results').waitFor({ state: 'visible', timeout: 120_000 });
const pdfDownload = page.waitForEvent('download');
await page.locator('[data-download]').first().click();
const pdf = await pdfDownload;
const pdfBytes = await readFile(await pdf.path());
console.log(`[smoke] PDF strong compression: ${(pdfBytes.length / 1024).toFixed(1)} KB`);

await page.goto(`${base}/photo-sheet/`);
await page.setInputFiles('#sheet-input', 'tests/fixtures/portrait.jpg');
await page.click('#sheet-generate');
await page.locator('#sheet-result').waitFor({ state: 'visible', timeout: 120_000 });
console.log(`[smoke] photo sheet: ${await page.locator('#sheet-result-list .result-meta').innerText()}`);

if (corner.some((value) => value < 235)) {
  problems.push(`background cutout did not produce a white corner (rgb ${corner.join(',')})`);
}
if (replaced.warning) problems.push(`background cutout warning: ${replaced.warning}`);

await browser.close();

if (problems.length > 0) {
  console.error('[smoke] problems:');
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('[smoke] all runtime checks passed');
