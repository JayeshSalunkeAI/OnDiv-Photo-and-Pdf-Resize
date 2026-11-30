import { PDFDocument, degrees } from 'pdf-lib';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PAGE_SIZES, type PageSizeKey } from './site';
import { sanitizeFilename } from './utils';

export type PdfCompressMode = 'lossless' | 'strong';
export type PdfSizeMode = 'target' | 'quality';

export interface PdfCompressSettings {
  mode: PdfCompressMode;
  dpi: number;
  sizeMode: PdfSizeMode;
  targetKB: number;
  quality: number;
}

export interface PdfResizeSettings {
  pageSize: PageSizeKey | 'original' | 'custom';
  customWidth: number;
  customHeight: number;
  customUnit: 'mm' | 'in';
  orientation: 'auto' | 'portrait' | 'landscape';
  fit: 'fit' | 'stretch';
}

export interface PdfResult {
  id: string;
  originalName: string;
  outputName: string;
  blob: Blob;
  url: string;
  bytes: number;
  originalBytes: number;
  pages: number;
  warning?: string;
}

export interface PdfProgress {
  stage: 'reading' | 'rendering' | 'encoding' | 'building' | 'done';
  current: number;
  total: number;
  message: string;
}

type PdfjsModule = typeof import('pdfjs-dist');
let pdfjsPromise: Promise<PdfjsModule> | null = null;

async function getPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((module) => {
      module.GlobalWorkerOptions.workerSrc = workerUrl;
      return module;
    });
  }
  return pdfjsPromise;
}

function bytesToBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
}

export async function inspectPdf(file: File): Promise<{ pages: number; widthMm: number; heightMm: number } | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const page = doc.getPage(0);
    const { width, height } = page.getSize();
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const rotated = rotation === 90 || rotation === 270;
    return {
      pages: doc.getPageCount(),
      widthMm: ((rotated ? height : width) * 25.4) / 72,
      heightMm: ((rotated ? width : height) * 25.4) / 72,
    };
  } catch {
    return null;
  }
}

export async function compressPdf(
  file: File,
  settings: PdfCompressSettings,
  onProgress?: (progress: PdfProgress) => void,
): Promise<PdfResult> {
  onProgress?.({ stage: 'reading', current: 0, total: 1, message: 'Reading the PDF' });
  const originalBytes = new Uint8Array(await file.arrayBuffer());

  if (settings.mode === 'lossless') {
    const doc = await PDFDocument.load(originalBytes, { updateMetadata: false });
    const pages = doc.getPageCount();
    onProgress?.({ stage: 'building', current: 1, total: 1, message: 'Cleaning up the file' });
    const saved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const smaller = saved.length < originalBytes.length;
    const bytes = smaller ? saved : originalBytes;
    const warning = smaller
      ? undefined
      : 'This PDF is already tightly packed. The original was kept because re-saving made it larger.';
    return {
      id: crypto.randomUUID(),
      originalName: file.name,
      outputName: `${sanitizeFilename(file.name)}-compressed.pdf`,
      blob: bytesToBlob(bytes),
      url: URL.createObjectURL(bytesToBlob(bytes)),
      bytes: bytes.length,
      originalBytes: file.size,
      pages,
      warning,
    };
  }

  const pdfjs = await getPdfjs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(originalBytes),
    useSystemFonts: true,
  });

  let pdf: Awaited<typeof loadingTask.promise> | null = null;

  try {
    pdf = await loadingTask.promise;
    if (pdf.numPages > 60) {
      throw new Error('This PDF has more than 60 pages. Compress it in smaller parts.');
    }

    const levels = settings.sizeMode === 'target' ? [0.94, 0.86, 0.76, 0.64, 0.5, 0.36, 0.24, 0.14] : [settings.quality];
    const pages: Array<{ levels: Uint8Array[]; widthPt: number; heightPt: number }> = [];
    const targetBytes = settings.sizeMode === 'target' ? Math.round(settings.targetKB * 1024) : 0;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress?.({
        stage: 'rendering',
        current: pageNumber,
        total: pdf.numPages,
        message: `Rendering page ${pageNumber} of ${pdf.numPages}`,
      });

      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxSide = 5000;
      const renderScale = Math.min(settings.dpi / 72, maxSide / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale: renderScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const encoded: Uint8Array[] = [];
      for (const quality of levels) {
        onProgress?.({
          stage: 'encoding',
          current: pageNumber,
          total: pdf.numPages,
          message: `Encoding page ${pageNumber} of ${pdf.numPages}`,
        });
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob) throw new Error('The browser could not encode a PDF page.');
        encoded.push(new Uint8Array(await blob.arrayBuffer()));
      }

      pages.push({
        levels: encoded,
        widthPt: baseViewport.width,
        heightPt: baseViewport.height,
      });

      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }

    const build = async (levelIndex: number): Promise<Uint8Array> => {
      const doc = await PDFDocument.create();
      doc.setTitle(file.name);
      doc.setCreator('OnDiv');
      doc.setProducer('OnDiv');
      for (const page of pages) {
        const image = await doc.embedJpg(page.levels[levelIndex]);
        const output = doc.addPage([page.widthPt, page.heightPt]);
        output.drawImage(image, { x: 0, y: 0, width: page.widthPt, height: page.heightPt });
      }
      return doc.save({ useObjectStreams: true, addDefaultPage: false });
    };

    let bestBytes: Uint8Array | null = null;
    let warning: string | undefined;

    if (settings.sizeMode === 'target' && targetBytes > 0) {
      let low = 0;
      let high = levels.length - 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        onProgress?.({
          stage: 'building',
          current: mid + 1,
          total: levels.length,
          message: 'Tuning the file size',
        });
        const candidate = await build(mid);
        if (candidate.length <= targetBytes) {
          bestBytes = candidate;
          high = mid - 1;
        } else {
          low = mid + 1;
        }
      }

      if (!bestBytes) {
        onProgress?.({ stage: 'building', current: levels.length, total: levels.length, message: 'Using the smallest setting' });
        bestBytes = await build(levels.length - 1);
        warning = `Could not reach ${Math.round(targetBytes / 1024)} KB. The smallest output is ${(bestBytes.length / 1024).toFixed(0)} KB — try a lower DPI or split the PDF.`;
      }
    } else {
      onProgress?.({ stage: 'building', current: 1, total: 1, message: 'Building the compressed PDF' });
      bestBytes = await build(0);
    }

    const bytes = bestBytes;
    return {
      id: crypto.randomUUID(),
      originalName: file.name,
      outputName: `${sanitizeFilename(file.name)}-compressed.pdf`,
      blob: bytesToBlob(bytes),
      url: URL.createObjectURL(bytesToBlob(bytes)),
      bytes: bytes.length,
      originalBytes: file.size,
      pages: pages.length,
      warning,
    };
  } finally {
    await loadingTask.destroy();
  }
}

function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

function resolvePageSize(
  settings: PdfResizeSettings,
  visualWidth: number,
  visualHeight: number,
): { width: number; height: number } {
  if (settings.pageSize === 'original') {
    return { width: visualWidth, height: visualHeight };
  }

  let width: number;
  let height: number;

  if (settings.pageSize === 'custom') {
    const factor = settings.customUnit === 'in' ? 25.4 : 1;
    width = mmToPt(settings.customWidth * factor);
    height = mmToPt(settings.customHeight * factor);
  } else {
    const preset = PAGE_SIZES[settings.pageSize];
    width = mmToPt(preset.w);
    height = mmToPt(preset.h);
  }

  if (settings.orientation === 'portrait' && width > height) {
    [width, height] = [height, width];
  } else if (settings.orientation === 'landscape' && width < height) {
    [width, height] = [height, width];
  }

  return { width, height };
}

export async function resizePdf(
  file: File,
  settings: PdfResizeSettings,
  onProgress?: (progress: PdfProgress) => void,
): Promise<PdfResult> {
  onProgress?.({ stage: 'reading', current: 0, total: 1, message: 'Reading the PDF' });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  const output = await PDFDocument.create();
  const pageCount = source.getPageCount();
  let warning: string | undefined;

  output.setTitle(file.name);
  output.setCreator('OnDiv');
  output.setProducer('OnDiv');

  for (let index = 0; index < pageCount; index += 1) {
    onProgress?.({
      stage: 'building',
      current: index + 1,
      total: pageCount,
      message: `Resizing page ${index + 1} of ${pageCount}`,
    });

    const page = source.getPage(index);
    const { width, height } = page.getSize();
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const isRotated = rotation === 90 || rotation === 270;
    const visualWidth = isRotated ? height : width;
    const visualHeight = isRotated ? width : height;
    const target = resolvePageSize(settings, visualWidth, visualHeight);

    let xScale: number;
    let yScale: number;
    if (settings.fit === 'fit') {
      xScale = Math.min(target.width / visualWidth, target.height / visualHeight);
      yScale = xScale;
    } else {
      xScale = target.width / visualWidth;
      yScale = target.height / visualHeight;
    }

    let extentWidth: number;
    let extentHeight: number;
    let rotationX: number;
    let rotationY: number;

    if (rotation === 90) {
      extentWidth = yScale * height;
      extentHeight = xScale * width;
      rotationX = extentWidth;
      rotationY = 0;
    } else if (rotation === 180) {
      extentWidth = xScale * width;
      extentHeight = yScale * height;
      rotationX = extentWidth;
      rotationY = extentHeight;
    } else if (rotation === 270) {
      extentWidth = yScale * height;
      extentHeight = xScale * width;
      rotationX = 0;
      rotationY = extentHeight;
    } else {
      extentWidth = xScale * width;
      extentHeight = yScale * height;
      rotationX = 0;
      rotationY = 0;
    }

    const offsetX = (target.width - extentWidth) / 2;
    const offsetY = (target.height - extentHeight) / 2;
    const embedded = await output.embedPage(page);
    const outputPage = output.addPage([target.width, target.height]);
    outputPage.drawPage(embedded, {
      x: offsetX + rotationX,
      y: offsetY + rotationY,
      xScale,
      yScale,
      rotate: degrees(rotation),
    });
  }

  if (pageCount > 0) {
    const first = source.getPage(0);
    const rotation = ((first.getRotation().angle % 360) + 360) % 360;
    if (rotation !== 0) {
      warning = 'Rotated pages are kept upright. Form fields, links, and annotations are not preserved when resizing.';
    } else {
      warning = 'Form fields, links, and annotations are not preserved when resizing.';
    }
  }

  const saved = await output.save({ useObjectStreams: true, addDefaultPage: false });
  const blob = bytesToBlob(saved);
  return {
    id: crypto.randomUUID(),
    originalName: file.name,
    outputName: `${sanitizeFilename(file.name)}-resized.pdf`,
    blob,
    url: URL.createObjectURL(blob),
    bytes: saved.length,
    originalBytes: file.size,
    pages: pageCount,
    warning,
  };
}
