import { PDFDocument, rgb } from 'pdf-lib';
import { PAGE_SIZES, type PageSizeKey } from './site';
import { imageFileToJpeg } from './image';
import { clamp } from './utils';

export type SheetPhotoPreset = 'passport' | 'us' | 'id' | 'custom';

export interface PhotoSheetSettings {
  photoPreset: SheetPhotoPreset;
  photoWidth: number;
  photoHeight: number;
  photoUnit: 'mm' | 'in';
  pageSize: PageSizeKey;
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  gapMm: number;
  background: string;
  cutMarks: boolean;
  fillPage: boolean;
}

export interface SheetLayout {
  pageW: number;
  pageH: number;
  photoW: number;
  photoH: number;
  cols: number;
  rows: number;
  slotsPerPage: number;
  gap: number;
  offsetX: number;
  offsetY: number;
}

export interface PhotoSheetResult {
  blob: Blob;
  url: string;
  pages: number;
  bytes: number;
  photosPlaced: number;
}

const MM_PER_INCH = 25.4;

function photoSizeMm(settings: PhotoSheetSettings): { width: number; height: number } {
  if (settings.photoPreset === 'passport') return { width: 35, height: 45 };
  if (settings.photoPreset === 'us') return { width: 50.8, height: 50.8 };
  if (settings.photoPreset === 'id') return { width: 25, height: 35 };
  const factor = settings.photoUnit === 'in' ? MM_PER_INCH : 1;
  return {
    width: Math.max(5, settings.photoWidth * factor),
    height: Math.max(5, settings.photoHeight * factor),
  };
}

export function computeSheetLayout(settings: PhotoSheetSettings): SheetLayout {
  const preset = PAGE_SIZES[settings.pageSize];
  let pageW: number = preset.w;
  let pageH: number = preset.h;
  if (settings.orientation === 'landscape' && pageW < pageH) {
    [pageW, pageH] = [pageH, pageW];
  }

  const photo = photoSizeMm(settings);
  const margin = clamp(settings.marginMm, 0, 40);
  const gap = clamp(settings.gapMm, 0, 20);

  const cols = Math.floor((pageW - margin * 2 + gap) / (photo.width + gap));
  const rows = Math.floor((pageH - margin * 2 + gap) / (photo.height + gap));
  const slotsPerPage = Math.max(0, cols * rows);
  const gridW = cols > 0 ? cols * photo.width + (cols - 1) * gap : 0;
  const gridH = rows > 0 ? rows * photo.height + (rows - 1) * gap : 0;

  return {
    pageW,
    pageH,
    photoW: photo.width,
    photoH: photo.height,
    cols,
    rows,
    slotsPerPage,
    gap,
    offsetX: (pageW - gridW) / 2,
    offsetY: (pageH - gridH) / 2,
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const value = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean;
  const number = Number.parseInt(value, 16);
  if (!Number.isFinite(number)) return { r: 1, g: 1, b: 1 };
  return {
    r: ((number >> 16) & 255) / 255,
    g: ((number >> 8) & 255) / 255,
    b: (number & 255) / 255,
  };
}

function mmToPt(mm: number): number {
  return (mm * 72) / MM_PER_INCH;
}

export async function buildPhotoSheet(
  files: File[],
  settings: PhotoSheetSettings,
  onProgress?: (message: string) => void,
): Promise<PhotoSheetResult> {
  if (files.length === 0) throw new Error('Add at least one photo.');
  const layout = computeSheetLayout(settings);
  if (layout.slotsPerPage === 0) {
    throw new Error('The photo is too large for this page. Use a larger page or a smaller photo.');
  }

  const pagesNeeded = Math.ceil(files.length / layout.slotsPerPage);
  const pageCount = Math.max(1, pagesNeeded);
  const output = await PDFDocument.create();
  output.setTitle('OnDiv photo sheet');
  output.setCreator('OnDiv');
  output.setProducer('OnDiv');

  const images: Array<Awaited<ReturnType<typeof output.embedJpg>>> = [];
  const aspect = layout.photoW / layout.photoH;
  const background = settings.background || '#ffffff';

  for (let index = 0; index < files.length; index += 1) {
    onProgress?.(`Preparing photo ${index + 1} of ${files.length}`);
    const jpeg = await imageFileToJpeg(files[index], {
      background,
      maxSide: 1800,
      quality: 0.92,
      aspect,
    });
    images.push(await output.embedJpg(jpeg.bytes));
  }

  const pageW = mmToPt(layout.pageW);
  const pageH = mmToPt(layout.pageH);
  const photoW = mmToPt(layout.photoW);
  const photoH = mmToPt(layout.photoH);
  const gap = mmToPt(layout.gap);
  const offsetX = mmToPt(layout.offsetX);
  const offsetY = mmToPt(layout.offsetY);
  const markColor = rgb(0.55, 0.55, 0.55);
  const markLength = mmToPt(2.4);
  const markGap = mmToPt(0.7);
  const fill = hexToRgb(background);
  let placed = 0;

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    onProgress?.(`Building page ${pageIndex + 1} of ${pageCount}`);
    const page = output.addPage([pageW, pageH]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
      color: rgb(fill.r, fill.g, fill.b),
    });

    for (let slot = 0; slot < layout.slotsPerPage; slot += 1) {
      const globalSlot = pageIndex * layout.slotsPerPage + slot;
      if (!settings.fillPage && globalSlot >= files.length) continue;
      const photoIndex = globalSlot % files.length;
      const row = Math.floor(slot / layout.cols);
      const col = slot % layout.cols;
      const x = offsetX + col * (photoW + gap);
      const y = pageH - offsetY - row * (photoH + gap) - photoH;

      page.drawImage(images[photoIndex], { x, y, width: photoW, height: photoH });
      placed += 1;

      if (settings.cutMarks) {
        const mark = (x1: number, y1: number, x2: number, y2: number) => {
          if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0 || x1 > pageW || y1 > pageH || x2 > pageW || y2 > pageH) return;
          page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: 0.4,
            color: markColor,
          });
        };

        // bottom-left
        mark(x - markGap - markLength, y, x - markGap, y);
        mark(x, y - markGap - markLength, x, y - markGap);
        // bottom-right
        mark(x + photoW + markGap, y, x + photoW + markGap + markLength, y);
        mark(x + photoW, y - markGap - markLength, x + photoW, y - markGap);
        // top-left
        mark(x - markGap - markLength, y + photoH, x - markGap, y + photoH);
        mark(x, y + photoH + markGap, x, y + photoH + markGap + markLength);
        // top-right
        mark(x + photoW + markGap, y + photoH, x + photoW + markGap + markLength, y + photoH);
        mark(x + photoW, y + photoH + markGap, x + photoW, y + photoH + markGap + markLength);
      }
    }
  }

  onProgress?.('Saving the PDF');
  const saved = await output.save({ useObjectStreams: true, addDefaultPage: false });
  const blob = new Blob([saved as unknown as BlobPart], { type: 'application/pdf' });
  return {
    blob,
    url: URL.createObjectURL(blob),
    pages: pageCount,
    bytes: saved.length,
    photosPlaced: placed,
  };
}
