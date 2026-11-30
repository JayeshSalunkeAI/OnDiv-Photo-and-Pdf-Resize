import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = resolve(root, 'public');
const favicon = readFileSync(resolve(publicDir, 'favicon.svg'));

const sizes = [
  ['favicon-32.png', 32],
  ['favicon-192.png', 192],
  ['favicon-512.png', 512],
  ['apple-touch-icon.png', 180],
];

for (const [name, size] of sizes) {
  await sharp(favicon).resize(size, size).png().toFile(resolve(publicDir, name));
  console.log(`[assets] ${name}`);
}

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#f4f1e9"/>
  <rect x="40" y="40" width="1120" height="550" fill="none" stroke="#dcd6c8" stroke-width="1"/>
  <g transform="translate(78 72)">
    <rect x="0" y="0" width="34" height="34" rx="4" fill="none" stroke="#161613" stroke-width="2.4"/>
    <path d="M9 8h7a9 9 0 0 1 0 18H9V8Z" fill="none" stroke="#161613" stroke-width="2.4"/>
    <circle cx="29" cy="8" r="3" fill="#c8421f"/>
    <text x="48" y="24" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="700" fill="#161613">OnDiv</text>
  </g>
  <text x="80" y="176" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="3.5" fill="#6d6a60">PHOTO · PDF · PHOTO SHEET</text>
  <text x="76" y="268" font-family="Georgia, 'Times New Roman', serif" font-size="78" fill="#161613">Resize a photo.</text>
  <text x="76" y="350" font-family="Georgia, 'Times New Roman', serif" font-size="78" fill="#161613">Compress a PDF.</text>
  <text x="76" y="432" font-family="Georgia, 'Times New Roman', serif" font-size="78" font-style="italic" fill="#c8421f">Keep it private.</text>
  <text x="80" y="512" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#3c3a34">Free, browser-only tools for the files government forms ask for.</text>
  <text x="80" y="548" font-family="Arial, Helvetica, sans-serif" font-size="14" letter-spacing="2" fill="#6d6a60">ONDIV-TOOLS.PAGES.DEV</text>

  <g transform="translate(860 150)">
    <rect x="0" y="0" width="240" height="308" fill="#fffdf8" stroke="#b8b1a1" stroke-width="1.5"/>
    <rect x="14" y="14" width="212" height="280" fill="#ece7db"/>
    <circle cx="120" cy="120" r="46" fill="#d8d2c3"/>
    <path d="M120 74a46 46 0 0 1 46 46v40H74v-40a46 46 0 0 1 46-46Z" fill="#c9c2b0"/>
    <path d="M50 294c0-58 31-92 70-92s70 34 70 92" fill="#bdb5a2"/>
    <g stroke="#c8421f" stroke-width="2" fill="none">
      <path d="M-12 0h12M0 -12v12"/>
      <path d="M252 0h-12M240 -12v12"/>
      <path d="M-12 308h12M0 320v-12"/>
      <path d="M252 308h-12M240 320v-12"/>
    </g>
    <text x="120" y="344" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="1.5" fill="#6d6a60">35 × 45 MM</text>
  </g>

  <g transform="translate(78 572)">
    <circle cx="5" cy="-5" r="4" fill="#23633d"/>
    <text x="18" y="0" font-family="Arial, Helvetica, sans-serif" font-size="13" letter-spacing="1.6" fill="#6d6a60">100% LOCAL · NO UPLOAD · NO ACCOUNT</text>
  </g>
</svg>`;

await sharp(Buffer.from(og)).png().toFile(resolve(publicDir, 'og.png'));
console.log('[assets] og.png');
