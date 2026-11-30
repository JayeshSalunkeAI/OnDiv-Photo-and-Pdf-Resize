import { buildPhotoSheet, computeSheetLayout, type PhotoSheetSettings, type SheetPhotoPreset } from '../lib/photosheet';
import { bindDropzone, qs, qsa, setButtonBusy, setProgress } from '../lib/ui';
import { downloadBlob, formatBytes, isImageFile, showToast } from '../lib/utils';

function must<T extends Element>(selector: string): T {
  const element = qs<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const dropzone = must<HTMLElement>('#sheet-dropzone');
const input = must<HTMLInputElement>('#sheet-input');
const list = must<HTMLUListElement>('#sheet-list');
const empty = must<HTMLElement>('#sheet-empty');
const count = must<HTMLElement>('#sheet-count');
const photoPreset = must<HTMLSelectElement>('#sheet-photo-preset');
const customWrap = must<HTMLElement>('#sheet-custom-wrap');
const photoWidth = must<HTMLInputElement>('#sheet-photo-width');
const photoHeight = must<HTMLInputElement>('#sheet-photo-height');
const photoUnit = must<HTMLSelectElement>('#sheet-photo-unit');
const pageSize = must<HTMLSelectElement>('#sheet-page-size');
const orientationGroup = must<HTMLElement>('#sheet-orientation');
const marginInput = must<HTMLInputElement>('#sheet-margin');
const gapInput = must<HTMLInputElement>('#sheet-gap');
const bgSwatches = must<HTMLElement>('#sheet-bg-swatches');
const customBg = must<HTMLInputElement>('#sheet-custom-bg');
const cutMarks = must<HTMLInputElement>('#sheet-cut-marks');
const fillPage = must<HTMLInputElement>('#sheet-fill-page');
const summary = must<HTMLElement>('#sheet-summary');
const preview = must<HTMLCanvasElement>('#sheet-preview');
const previewNote = must<HTMLElement>('#sheet-preview-note');
const generateButton = must<HTMLButtonElement>('#sheet-generate');
const progressWrap = must<HTMLElement>('#sheet-progress');
const progressBar = must<HTMLElement>('#sheet-progress-bar');
const progressText = must<HTMLElement>('#sheet-progress-text');
const resultSection = must<HTMLElement>('#sheet-result');
const resultList = must<HTMLElement>('#sheet-result-list');
const downloadButton = must<HTMLButtonElement>('#sheet-download');
const clearResultButton = must<HTMLButtonElement>('#sheet-clear-result');

interface SheetEntry {
  file: File;
  thumb: string;
  image: HTMLImageElement | null;
}

interface SheetResult {
  blob: Blob;
  url: string;
  pages: number;
  bytes: number;
  photosPlaced: number;
  filename: string;
}

const files: SheetEntry[] = [];
let background = '#ffffff';
let orientation: 'portrait' | 'landscape' = 'portrait';
let result: SheetResult | null = null;

function readSettings(): PhotoSheetSettings {
  return {
    photoPreset: photoPreset.value as SheetPhotoPreset,
    photoWidth: Number.parseFloat(photoWidth.value) || 0,
    photoHeight: Number.parseFloat(photoHeight.value) || 0,
    photoUnit: photoUnit.value as 'mm' | 'in',
    pageSize: pageSize.value as PhotoSheetSettings['pageSize'],
    orientation,
    marginMm: Number.parseFloat(marginInput.value) || 0,
    gapMm: Number.parseFloat(gapInput.value) || 0,
    background,
    cutMarks: cutMarks.checked,
    fillPage: fillPage.checked,
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not preview this image.'));
    image.src = url;
  });
}

function renderFiles(): void {
  list.innerHTML = '';
  empty.classList.toggle('hidden', files.length > 0);
  count.textContent = `${files.length} file${files.length === 1 ? '' : 's'}`;

  files.forEach((entry, index) => {
    const item = document.createElement('li');
    item.className = 'file-item';
    item.innerHTML = `
      <span class="file-thumb"><img src="${entry.thumb}" alt="" /></span>
      <span class="file-meta">
        <span class="file-name"></span>
        <span class="file-sub">${formatBytes(entry.file.size)} · ${entry.file.type.split('/')[1]?.toUpperCase() ?? 'IMAGE'}</span>
      </span>
      <button class="file-remove" type="button" aria-label="Remove photo" data-index="${index}">×</button>
    `;
    const name = item.querySelector<HTMLElement>('.file-name');
    if (name) name.textContent = entry.file.name;
    list.appendChild(item);
  });
}

function addFiles(incoming: File[]): void {
  const images = incoming.filter(isImageFile);
  if (images.length === 0) {
    showToast('Choose JPG, PNG, or WebP images.', 'error');
    return;
  }

  const keys = new Set(files.map((entry) => `${entry.file.name}:${entry.file.size}:${entry.file.lastModified}`));
  let added = 0;

  for (const file of images) {
    if (files.length >= 40) {
      showToast('40 photos is the limit for one sheet batch.', 'error');
      break;
    }
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (keys.has(key)) continue;
    keys.add(key);
    const entry: SheetEntry = { file, thumb: URL.createObjectURL(file), image: null };
    files.push(entry);
    added += 1;
    void loadImage(entry.thumb)
      .then((image) => {
        entry.image = image;
        if (files.includes(entry)) renderPreview();
      })
      .catch(() => {
        // The thumbnail is still useful; the PDF step will report a real error.
      });
  }

  if (added === 0) showToast('Those photos are already in the list.', 'error');
  renderFiles();
  renderPreview();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const value = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean;
  const number = Number.parseInt(value, 16);
  if (!Number.isFinite(number)) return { r: 255, g: 255, b: 255 };
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

function drawCutMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  scale: number,
  pageWidth: number,
  pageHeight: number,
): void {
  const gap = 0.7 * scale;
  const length = 2.4 * scale;
  const mark = (x1: number, y1: number, x2: number, y2: number) => {
    if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0 || x1 > pageWidth || y1 > pageHeight || x2 > pageWidth || y2 > pageHeight) return;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  ctx.strokeStyle = 'rgba(60, 60, 55, 0.45)';
  ctx.lineWidth = Math.max(1, 0.35 * scale);
  mark(x - gap - length, y, x - gap, y);
  mark(x, y - gap - length, x, y - gap);
  mark(x + width + gap, y, x + width + gap + length, y);
  mark(x + width, y - gap - length, x + width, y - gap);
  mark(x - gap - length, y + height, x - gap, y + height);
  mark(x, y + height + gap, x, y + height + gap + length);
  mark(x + width + gap, y + height, x + width + gap + length, y + height);
  mark(x + width, y + height + gap, x + width, y + height + gap + length);
}

function renderPreview(): void {
  const settings = readSettings();
  const layout = computeSheetLayout(settings);
  const scale = Math.min(3.2, 900 / layout.pageW);
  const width = Math.max(1, Math.round(layout.pageW * scale));
  const height = Math.max(1, Math.round(layout.pageH * scale));
  preview.width = width;
  preview.height = height;
  const ctx = preview.getContext('2d');
  if (!ctx) return;

  const fill = hexToRgb(background);
  ctx.fillStyle = `rgb(${fill.r}, ${fill.g}, ${fill.b})`;
  ctx.fillRect(0, 0, width, height);

  if (layout.slotsPerPage === 0) {
    ctx.fillStyle = 'rgba(60, 60, 55, 0.7)';
    ctx.font = '600 14px "Instrument Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('The photo is too large for this page.', width / 2, height / 2);
    summary.textContent = 'Photo too large for this sheet. Reduce the photo size or margin.';
    previewNote.textContent = 'No layout';
    return;
  }

  const pageCount = Math.max(1, Math.ceil(files.length / layout.slotsPerPage));
  const photoW = layout.photoW * scale;
  const photoH = layout.photoH * scale;
  const gap = layout.gap * scale;
  const offsetX = layout.offsetX * scale;
  const offsetY = layout.offsetY * scale;

  for (let slot = 0; slot < layout.slotsPerPage; slot += 1) {
    const row = Math.floor(slot / layout.cols);
    const col = slot % layout.cols;
    const x = offsetX + col * (photoW + gap);
    const y = offsetY + row * (photoH + gap);
    const hasPhoto = files.length > 0 && (settings.fillPage || slot < files.length);

    if (!hasPhoto) {
      ctx.save();
      ctx.strokeStyle = 'rgba(60, 60, 55, 0.22)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, photoW, photoH);
      ctx.restore();
      continue;
    }

    const photoIndex = slot % files.length;
    const entry = files[photoIndex];
    if (entry.image) {
      drawCover(ctx, entry.image, x, y, photoW, photoH);
    } else {
      ctx.fillStyle = 'rgba(60, 60, 55, 0.08)';
      ctx.fillRect(x, y, photoW, photoH);
    }

    if (settings.cutMarks) {
      drawCutMarks(ctx, x, y, photoW, photoH, scale, width, height);
    }
  }

  summary.textContent = `${PAGE_NAME[settings.pageSize]} · ${layout.cols} × ${layout.rows} = ${layout.slotsPerPage} per page · ${pageCount} page${pageCount === 1 ? '' : 's'}`;
  previewNote.textContent = pageCount > 1 ? `Page 1 of ${pageCount}` : 'First page';
}

const PAGE_NAME: Record<PhotoSheetSettings['pageSize'], string> = {
  a4: 'A4',
  letter: 'Letter',
  a5: 'A5',
  legal: 'Legal',
  photo4x6: '4 × 6 in',
  photo5x7: '5 × 7 in',
};

function setBackground(value: string): void {
  background = value === 'custom' ? customBg.value : value;
  if (value !== 'custom') customBg.value = value;
  qsa<HTMLButtonElement>('button', bgSwatches).forEach((button) => {
    const active =
      button.dataset.bg === 'custom'
        ? !['#ffffff', '#dbe7f5', '#d9d9d6'].includes(background)
        : button.dataset.bg === background;
    button.setAttribute('aria-pressed', String(active));
  });
  renderPreview();
}

function updateCustomVisibility(): void {
  customWrap.classList.toggle('hidden', photoPreset.value !== 'custom');
}

function clearResult(): void {
  if (result) URL.revokeObjectURL(result.url);
  result = null;
  resultList.innerHTML = '';
  resultSection.classList.add('hidden');
  downloadButton.disabled = true;
}

async function generate(): Promise<void> {
  if (files.length === 0) {
    showToast('Add at least one photo first.', 'error');
    return;
  }

  const settings = readSettings();
  const layout = computeSheetLayout(settings);
  if (layout.slotsPerPage === 0) {
    showToast('The photo is too large for this page. Reduce the size or margin.', 'error');
    return;
  }

  clearResult();
  setButtonBusy(generateButton, true, 'Generating…');
  setProgress(progressWrap, progressBar, progressText, 8, 'Preparing photos');

  try {
    const output = await buildPhotoSheet(files.map((entry) => entry.file), settings, (message) => {
      progressText.textContent = message;
    });
    setProgress(progressWrap, progressBar, progressText, 100, 'Done');
    result = {
      ...output,
      filename: 'ondiv-photo-sheet.pdf',
    };

    const item = document.createElement('div');
    item.className = 'result-item';
    item.innerHTML = `
      <span class="result-thumb"><span class="file-ext">PDF</span></span>
      <span class="result-info">
        <span class="result-name">ondiv-photo-sheet.pdf</span>
        <span class="result-meta">
          <span>${output.pages} page${output.pages === 1 ? '' : 's'}</span>
          <span>${output.photosPlaced} photos placed</span>
          <span class="ok">${formatBytes(output.bytes)}</span>
        </span>
      </span>
      <span class="result-actions">
        <button class="btn btn-small btn-secondary" type="button" id="sheet-result-download">Download</button>
      </span>
    `;
    resultList.appendChild(item);
    resultSection.classList.remove('hidden');
    downloadButton.disabled = false;
    item.querySelector<HTMLButtonElement>('#sheet-result-download')?.addEventListener('click', () => {
      if (result) downloadBlob(result.blob, result.filename);
    });
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    console.error(error);
    showToast(error instanceof Error ? error.message : 'Could not build the photo sheet.', 'error');
  } finally {
    setButtonBusy(generateButton, false);
    window.setTimeout(() => progressWrap.classList.add('hidden'), 900);
  }
}

bindDropzone(dropzone, input, addFiles);

list.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-index]');
  if (!button) return;
  const index = Number.parseInt(button.dataset.index ?? '-1', 10);
  if (index < 0 || index >= files.length) return;
  URL.revokeObjectURL(files[index].thumb);
  files.splice(index, 1);
  renderFiles();
  renderPreview();
});

photoPreset.addEventListener('change', () => {
  updateCustomVisibility();
  renderPreview();
});

[photoWidth, photoHeight].forEach((field) => {
  field.addEventListener('input', renderPreview);
});

photoUnit.addEventListener('change', renderPreview);
pageSize.addEventListener('change', renderPreview);
marginInput.addEventListener('input', renderPreview);
gapInput.addEventListener('input', renderPreview);
cutMarks.addEventListener('change', renderPreview);
fillPage.addEventListener('change', renderPreview);

orientationGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-sheet-orientation]');
  if (!button) return;
  orientation = button.dataset.sheetOrientation as 'portrait' | 'landscape';
  qsa<HTMLButtonElement>('button', orientationGroup).forEach((item) => {
    item.setAttribute('aria-pressed', String(item.dataset.sheetOrientation === orientation));
  });
  renderPreview();
});

bgSwatches.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-bg]');
  if (!button) return;
  setBackground(button.dataset.bg ?? '#ffffff');
});

customBg.addEventListener('input', () => setBackground('custom'));

generateButton.addEventListener('click', () => {
  void generate();
});

downloadButton.addEventListener('click', () => {
  if (result) downloadBlob(result.blob, result.filename);
});

clearResultButton.addEventListener('click', clearResult);

window.addEventListener('beforeunload', () => {
  files.forEach((entry) => URL.revokeObjectURL(entry.thumb));
  if (result) URL.revokeObjectURL(result.url);
});

updateCustomVisibility();
renderPreview();
