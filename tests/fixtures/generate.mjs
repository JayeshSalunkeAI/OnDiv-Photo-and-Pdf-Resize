import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(root, 'tests/fixtures');
mkdirSync(out, { recursive: true });

const portrait = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b8cfd8"/>
      <stop offset="1" stop-color="#8ba6b2"/>
    </linearGradient>
    <radialGradient id="skin" cx="50%" cy="42%" r="60%">
      <stop offset="0" stop-color="#f3cfae"/>
      <stop offset="1" stop-color="#d9a67f"/>
    </radialGradient>
  </defs>
  <rect width="800" height="1000" fill="url(#bg)"/>
  <rect y="700" width="800" height="300" fill="#5a6b73"/>
  <ellipse cx="400" cy="530" rx="230" ry="270" fill="url(#skin)"/>
  <path d="M170 520c0-160 95-260 230-260s230 100 230 260c0-18-42-80-85-110-60 55-230 70-290 30-30 30-75 62-85 80Z" fill="#3c2b23"/>
  <ellipse cx="320" cy="510" rx="26" ry="17" fill="#2c211c"/>
  <ellipse cx="480" cy="510" rx="26" ry="17" fill="#2c211c"/>
  <circle cx="320" cy="508" r="8" fill="#111"/>
  <circle cx="480" cy="508" r="8" fill="#111"/>
  <path d="M392 555c-10 28-14 45 8 48 22-3 18-20 8-48Z" fill="#c78d68"/>
  <path d="M330 620c45 30 95 30 140 0-35 55-105 55-140 0Z" fill="#9b4a44"/>
  <path d="M280 870c30-120 75-180 120-180s90 60 120 180v130H280Z" fill="#2e4757"/>
  <path d="M355 710h90l-12 90-33 35-33-35Z" fill="#fffdf8"/>
  <path d="M400 835l-15 18h30Z" fill="#c8421f"/>
</svg>`;

const wide = `
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6d7b0"/>
      <stop offset="1" stop-color="#8ab0c4"/>
    </linearGradient>
  </defs>
  <rect width="1400" height="900" fill="url(#sky)"/>
  <circle cx="1080" cy="220" r="110" fill="#f4a259"/>
  <path d="M0 640 240 420 470 620 720 360 1000 640 1200 500 1400 660V900H0Z" fill="#406b57"/>
  <path d="M0 740 300 600 560 760 850 560 1150 760 1400 640V900H0Z" fill="#28493d"/>
  <rect x="120" y="120" width="260" height="90" fill="#fffdf8" opacity=".85"/>
  <rect x="150" y="145" width="190" height="10" fill="#c8421f"/>
  <rect x="150" y="168" width="140" height="8" fill="#6d6a60"/>
</svg>`;

const busy = `
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1800">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4e9d8"/>
      <stop offset=".5" stop-color="#c7d3c0"/>
      <stop offset="1" stop-color="#7e9aa8"/>
    </linearGradient>
    <pattern id="lines" width="18" height="18" patternUnits="userSpaceOnUse">
      <path d="M0 18 18 0" stroke="#5f6f66" stroke-width="2" opacity=".35"/>
    </pattern>
  </defs>
  <rect width="1400" height="1800" fill="url(#g)"/>
  <rect width="1400" height="1800" fill="url(#lines)"/>
  <g fill="#33453f" opacity=".55">
    <rect x="80" y="120" width="520" height="34"/>
    <rect x="80" y="180" width="380" height="22"/>
    <rect x="80" y="230" width="460" height="22"/>
    <rect x="80" y="280" width="300" height="22"/>
    <rect x="80" y="380" width="620" height="22"/>
    <rect x="80" y="430" width="540" height="22"/>
    <rect x="80" y="480" width="600" height="22"/>
    <rect x="80" y="530" width="360" height="22"/>
    <rect x="80" y="640" width="1240" height="2"/>
    <rect x="80" y="700" width="700" height="26"/>
    <rect x="80" y="750" width="660" height="20"/>
    <rect x="80" y="792" width="580" height="20"/>
    <rect x="80" y="834" width="640" height="20"/>
  </g>
  <rect x="80" y="960" width="1240" height="520" fill="#fffdf8" stroke="#9aa79d" stroke-width="3"/>
  <g fill="#43554b" opacity=".7">
    <rect x="120" y="1020" width="420" height="26"/>
    <rect x="120" y="1070" width="360" height="18"/>
    <rect x="120" y="1110" width="400" height="18"/>
    <rect x="120" y="1150" width="300" height="18"/>
    <rect x="120" y="1220" width="1160" height="18"/>
    <rect x="120" y="1260" width="1100" height="18"/>
    <rect x="120" y="1300" width="1140" height="18"/>
  </g>
  <circle cx="1080" cy="700" r="90" fill="#c8421f" opacity=".75"/>
  <path d="M1000 720c60-80 100-80 160 0" fill="none" stroke="#fffdf8" stroke-width="12"/>
</svg>`;

await sharp(Buffer.from(portrait)).jpeg({ quality: 92 }).toFile(resolve(out, 'portrait.jpg'));
await sharp(Buffer.from(wide)).jpeg({ quality: 92 }).toFile(resolve(out, 'wide.jpg'));
await sharp(Buffer.from(portrait)).png().toFile(resolve(out, 'portrait.png'));
console.log('[fixtures] images');

const busyJpeg = await sharp(Buffer.from(busy)).jpeg({ quality: 90 }).toBuffer();

async function makePdf(name, pages) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('OnDiv test document');
  pdf.setCreator('OnDiv fixture generator');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const image = await pdf.embedJpg(busyJpeg);

  for (let index = 0; index < pages; index += 1) {
    const page = pdf.addPage([595.28, 841.89]);
    page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
    page.drawRectangle({ x: 40, y: 740, width: 515, height: 60, color: rgb(1, 0.99, 0.96), opacity: 0.92 });
    page.drawText(`OnDiv sample document — page ${index + 1}`, {
      x: 58,
      y: 770,
      size: 18,
      font,
      color: rgb(0.09, 0.09, 0.07),
    });
    page.drawText('This page is used to test compression and page resizing in the browser.', {
      x: 58,
      y: 752,
      size: 10,
      font,
      color: rgb(0.24, 0.23, 0.2),
    });
  }

  const bytes = await pdf.save();
  writeFileSync(resolve(out, name), bytes);
  console.log(`[fixtures] ${name} (${Math.round(bytes.length / 1024)} KB)`);
}

await makePdf('sample.pdf', 1);
await makePdf('sample-2.pdf', 2);
