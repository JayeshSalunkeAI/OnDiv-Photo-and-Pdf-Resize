import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const to = resolve(root, 'public/mediapipe/wasm');

const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

mkdirSync(to, { recursive: true });

for (const file of files) {
  const src = resolve(from, file);
  if (!existsSync(src)) {
    console.warn(`[copy-mediapipe] missing ${src}`);
    continue;
  }
  copyFileSync(src, resolve(to, file));
  console.log(`[copy-mediapipe] copied ${file}`);
}
