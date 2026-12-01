import { Pica } from 'pica';
import { bytesFromKB, clamp, extensionForMime, formatBytes, sanitizeFilename } from './utils';

export type PhotoUnit = 'mm' | 'px' | 'in';
export type PhotoMode = 'fit' | 'fill' | 'exact';
export type PhotoFormat = 'image/jpeg' | 'image/png' | 'image/webp';
export type SizeMode = 'target' | 'quality';
export type BackgroundMode = 'keep' | 'fill' | 'cutout';

export interface PhotoSettings {
  width: number;
  height: number;
  unit: PhotoUnit;
  dpi: number;
  mode: PhotoMode;
  format: PhotoFormat;
  sizeMode: SizeMode;
  targetKB: number;
  minKB?: number;
  quality: number;
  background: string;
  backgroundMode: BackgroundMode;
  filenameSuffix?: string;
}

export interface PhotoResult {
  id: string;
  originalName: string;
  outputName: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  bytes: number;
  originalBytes: number;
  warning?: string;
}

interface LoadedImage {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  close: () => void;
}

let picaPromise: Promise<Pica> | null = null;

async function getPica(): Promise<Pica> {
  if (!picaPromise) {
    picaPromise = (async () => {
      const instance = new Pica({ features: ['wasm', 'js'] });
      await instance.init();
      return instance;
    })().catch((error) => {
      picaPromise = null;
      throw error;
    });
  }
  return picaPromise;
}

export function unitToPx(value: number, unit: PhotoUnit, dpi: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (unit === 'px') return value;
  if (unit === 'mm') return (value * dpi) / 25.4;
  if (unit === 'in') return value * dpi;
  return value;
}

export function resolveDimensions(
  settings: Pick<PhotoSettings, 'width' | 'height' | 'unit' | 'dpi'>,
  sourceWidth: number,
  sourceHeight: number,
): { width: number; height: number; clamped: boolean } {
  let width = unitToPx(settings.width, settings.unit, settings.dpi);
  let height = unitToPx(settings.height, settings.unit, settings.dpi);

  if (!width && !height) {
    width = sourceWidth;
    height = sourceHeight;
  } else if (!width) {
    width = (height * sourceWidth) / sourceHeight;
  } else if (!height) {
    height = (width * sourceHeight) / sourceWidth;
  }

  const maxSide = 10000;
  const maxPixels = 60_000_000;
  let clamped = false;

  if (width > maxSide || height > maxSide || width * height > maxPixels) {
    const scale = Math.min(maxSide / width, maxSide / height, Math.sqrt(maxPixels / (width * height)));
    width *= scale;
    height *= scale;
    clamped = true;
  }

  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
    clamped,
  };
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to an <img> element.
    }
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode this image.'));
      image.src = url;
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }

  return {
    source: image,
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
    close: () => URL.revokeObjectURL(url),
  };
}

function drawSourceToCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const maxSide = 8000;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function resizeCanvas(source: HTMLCanvasElement, width: number, height: number): Promise<HTMLCanvasElement> {
  const target = document.createElement('canvas');
  target.width = Math.max(1, Math.round(width));
  target.height = Math.max(1, Math.round(height));
  const ctx = target.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  if (target.width === source.width && target.height === source.height) {
    ctx.drawImage(source, 0, 0);
    return target;
  }

  try {
    const pica = await getPica();
    await pica.resize(source, target, {
      filter: 'lanczos3',
      unsharpAmount: 72,
      unsharpRadius: 0.55,
      unsharpThreshold: 2,
    });
  } catch {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, target.width, target.height);
  }

  return target;
}

function capCanvas(source: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  if (scale >= 1) return source;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/* ---------------- Background replacement ---------------- */

interface SegmentMask {
  width: number;
  height: number;
  getAsUint8Array: () => Uint8Array | Uint8ClampedArray;
  getAsFloat32Array?: () => Float32Array;
  close?: () => void;
}

interface SegmentResult {
  confidenceMasks?: SegmentMask[];
  categoryMask?: SegmentMask;
  close?: () => void;
}

interface Segmenter {
  segment: (image: HTMLCanvasElement) => SegmentResult;
  getLabels: () => string[];
  close: () => void;
}

let segmenterPromise: Promise<Segmenter> | null = null;
let segmenterLoaded = false;

async function getSegmenter(onStatus?: (message: string) => void): Promise<Segmenter> {
  if (!segmenterPromise) {
    onStatus?.('Loading the on-device background model — first run only');
    segmenterPromise = (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      const segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/models/selfie_segmenter.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      segmenterLoaded = true;
      return segmenter as unknown as Segmenter;
    })().catch((error) => {
      segmenterPromise = null;
      segmenterLoaded = false;
      throw error;
    });
  }
  return segmenterPromise;
}

function gaussianKernel(radius: number, sigma: number): Float32Array {
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  for (let i = -radius; i <= radius; i += 1) {
    const value = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = value;
    sum += value;
  }
  for (let i = 0; i < size; i += 1) {
    kernel[i] /= sum;
  }
  return kernel;
}

function featherMask(alpha: Uint8ClampedArray, width: number, height: number, radius = 2): void {
  if (radius <= 0) return;
  const kernel = gaussianKernel(radius, Math.max(0.75, radius * 0.55));
  const temp = new Uint8ClampedArray(alpha.length);

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      let value = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        value += alpha[row + clamp(x + offset, 0, width - 1)] * kernel[offset + radius];
      }
      temp[row + x] = value;
    }
  }

  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      let value = 0;
      for (let offset = -radius; offset <= radius; offset += 1) {
        value += temp[clamp(y + offset, 0, height - 1) * width + x] * kernel[offset + radius];
      }
      alpha[y * width + x] = value;
    }
  }
}

/** Fill enclosed background holes (hair gaps, glasses, small mask dropouts) without filling the real backdrop. */
function fillSmallHoles(alpha: Uint8ClampedArray, width: number, height: number, maxAreaRatio = 0.003): void {
  const total = width * height;
  const maxArea = Math.max(24, Math.round(total * maxAreaRatio));
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  const flood = (start: number): { touchesBorder: boolean; area: number } => {
    let head = 0;
    let tail = 0;
    let touchesBorder = false;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    while (head < tail) {
      const index = queue[head];
      head += 1;
      const x = index % width;
      const y = (index - x) / width;

      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesBorder = true;

      if (x > 0) {
        const next = index - 1;
        if (!visited[next] && alpha[next] < 128) {
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
      if (x < width - 1) {
        const next = index + 1;
        if (!visited[next] && alpha[next] < 128) {
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
      if (y > 0) {
        const next = index - width;
        if (!visited[next] && alpha[next] < 128) {
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
      if (y < height - 1) {
        const next = index + width;
        if (!visited[next] && alpha[next] < 128) {
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
    }

    return { touchesBorder, area: tail };
  };

  for (let index = 0; index < total; index += 1) {
    if (visited[index] || alpha[index] >= 128) continue;
    const { touchesBorder, area } = flood(index);
    if (!touchesBorder && area <= maxArea) {
      for (let i = 0; i < area; i += 1) {
        alpha[queue[i]] = 255;
      }
    }
  }
}

async function makePersonCanvas(
  source: HTMLCanvasElement,
  onStatus?: (message: string) => void,
): Promise<{ canvas: HTMLCanvasElement | null; reason?: string }> {
  let result: SegmentResult | null = null;

  try {
    const segmenter = await getSegmenter(onStatus);
    if (segmenterLoaded) onStatus?.('Removing the background');

    const maxSide = 640;
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const input = document.createElement('canvas');
    input.width = Math.max(1, Math.round(source.width * scale));
    input.height = Math.max(1, Math.round(source.height * scale));
    const inputCtx = input.getContext('2d');
    if (!inputCtx) return { canvas: null, reason: 'Canvas is not available.' };
    inputCtx.drawImage(source, 0, 0, input.width, input.height);

    result = segmenter.segment(input);
    const masks = result.confidenceMasks ?? [];
    const labels = segmenter.getLabels();
    let personIndex = labels.findIndex((label) => /person|selfie|foreground|body|hair/i.test(label));
    if (personIndex < 0) {
      personIndex = result.categoryMask
        ? labels.length > 1
          ? 1
          : 0
        : masks.length > 1
          ? 1
          : 0;
    }

    let mask: SegmentMask | undefined;
    let usingCategory = false;
    if (masks.length > 0) {
      mask = masks[Math.min(personIndex, masks.length - 1)];
    } else if (result.categoryMask) {
      mask = result.categoryMask;
      usingCategory = true;
    }
    if (!mask) return { canvas: null, reason: 'The model returned no mask.' };

    const width = mask.width;
    const height = mask.height;
    const pixelCount = width * height;
    const alpha = new Uint8ClampedArray(pixelCount);
    let personPixels = 0;

    if (usingCategory) {
      const values = mask.getAsUint8Array();
      if (values.length < pixelCount) {
        return { canvas: null, reason: 'The model returned an empty mask.' };
      }
      for (let i = 0; i < pixelCount; i += 1) {
        if (values[i] === personIndex) {
          alpha[i] = 255;
          personPixels += 1;
        }
      }
    } else {
      const values = mask.getAsFloat32Array ? mask.getAsFloat32Array() : mask.getAsUint8Array();
      if (values.length < pixelCount) {
        return { canvas: null, reason: 'The model returned an empty mask.' };
      }

      let maxValue = 0;
      for (let i = 0; i < pixelCount; i += 1) {
        if (values[i] > maxValue) maxValue = values[i];
      }
      if (maxValue < 0.15) {
        return {
          canvas: null,
          reason: 'No person was detected, so the original background was kept. Try a clear portrait or use Fill padding.',
        };
      }

      const valueScale = maxValue > 1.5 ? 1 / 255 : 1;
      const low = 0.32;
      const high = 0.68;
      for (let i = 0; i < pixelCount; i += 1) {
        const value = clamp(values[i] * valueScale, 0, 1);
        if (value <= low) continue;
        if (value >= high) {
          alpha[i] = 255;
          personPixels += 1;
          continue;
        }
        const t = (value - low) / (high - low);
        const smooth = t * t * (3 - 2 * t);
        alpha[i] = Math.round(smooth * 255);
        if (smooth > 0.5) personPixels += 1;
      }
    }

    if (personPixels / Math.max(1, pixelCount) < 0.002) {
      return {
        canvas: null,
        reason: 'No person was detected, so the original background was kept. Try a clear portrait or use Fill padding.',
      };
    }

    fillSmallHoles(alpha, width, height);
    featherMask(alpha, width, height, 2);

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = width;
    maskCanvas.height = height;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) return { canvas: null, reason: 'Canvas is not available.' };
    const imageData = maskCtx.createImageData(width, height);
    for (let i = 0; i < alpha.length; i += 1) {
      const offset = i * 4;
      imageData.data[offset] = 255;
      imageData.data[offset + 1] = 255;
      imageData.data[offset + 2] = 255;
      imageData.data[offset + 3] = alpha[i];
    }
    maskCtx.putImageData(imageData, 0, 0);

    const working = capCanvas(source, 3200);
    const person = document.createElement('canvas');
    person.width = working.width;
    person.height = working.height;
    const personCtx = person.getContext('2d');
    if (!personCtx) return { canvas: null, reason: 'Canvas is not available.' };
    personCtx.drawImage(working, 0, 0);
    personCtx.globalCompositeOperation = 'destination-in';
    personCtx.drawImage(maskCanvas, 0, 0, person.width, person.height);
    personCtx.globalCompositeOperation = 'source-over';

    return { canvas: person };
  } catch (error) {
    console.warn('[OnDiv] background removal failed', error);
    return {
      canvas: null,
      reason: 'Background removal could not start, so the original background was kept. Check your connection and try again.',
    };
  } finally {
    try {
      result?.close?.();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

/* ---------------- Encoding ---------------- */

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this image.'));
      },
      mime,
      quality,
    );
  });
}

async function encodePhoto(
  canvas: HTMLCanvasElement,
  mime: PhotoFormat,
  quality: number,
  targetBytes: number,
  minBytes: number,
): Promise<{ blob: Blob; warning?: string }> {
  if (mime === 'image/png') {
    const blob = await canvasToBlob(canvas, mime);
    const issues: string[] = [];
    if (targetBytes > 0 && blob.size > targetBytes) {
      issues.push(
        `PNG is lossless, so the ${formatBytes(targetBytes)} target could not be met (${formatBytes(blob.size)}). Use JPEG or WebP for exact size control.`,
      );
    }
    if (minBytes > 0 && blob.size < minBytes) {
      issues.push(
        `The PNG is ${formatBytes(blob.size)}, below the ${formatBytes(minBytes)} minimum. Use JPEG or a more detailed source.`,
      );
    }
    return { blob, warning: issues.join(' ') || undefined };
  }

  if (targetBytes <= 0) {
    const blob = await canvasToBlob(canvas, mime, clamp(quality, 0.05, 1));
    return {
      blob,
      warning:
        minBytes > 0 && blob.size < minBytes
          ? `The file is ${formatBytes(blob.size)}, below the ${formatBytes(minBytes)} minimum. Increase the pixel dimensions or use a more detailed source.`
          : undefined,
    };
  }

  let low = 0.02;
  let high = 1;
  let best: Blob | null = null;

  for (let i = 0; i < 10; i += 1) {
    const mid = (low + high) / 2;
    const candidate = await canvasToBlob(canvas, mime, mid);
    if (candidate.size <= targetBytes) {
      best = candidate;
      low = mid;
    } else {
      high = mid;
    }
  }

  if (!best) {
    best = await canvasToBlob(canvas, mime, 0.02);
    return {
      blob: best,
      warning: `Could not reach ${formatBytes(targetBytes)} at this resolution. Reduce the pixel dimensions or choose WebP.`,
    };
  }

  if (minBytes > 0 && best.size < minBytes) {
    return {
      blob: best,
      warning: `The largest file under ${formatBytes(targetBytes)} is ${formatBytes(best.size)}, below the ${formatBytes(minBytes)} minimum. Increase the pixel dimensions or use a more detailed source.`,
    };
  }

  return { blob: best };
}

/* ---------------- Main ---------------- */

export async function processPhoto(
  file: File,
  settings: PhotoSettings,
  onStatus?: (message: string) => void,
): Promise<PhotoResult> {
  const loaded = await loadImage(file);
  try {
    if (!loaded.width || !loaded.height) throw new Error('The image has no readable dimensions.');

    const source = drawSourceToCanvas(loaded.source, loaded.width, loaded.height);
    const dimensions = resolveDimensions(settings, source.width, source.height);
    let warning = dimensions.clamped
      ? 'The requested size was very large, so it was capped for browser memory.'
      : undefined;

    const wantsColour = settings.background !== 'original';
    let base = source;

    if (settings.backgroundMode === 'cutout' && wantsColour) {
      const person = await makePersonCanvas(source, onStatus);
      if (person.canvas) {
        base = person.canvas;
      } else {
        warning = person.reason ?? 'Background removal could not start, so the original background was kept.';
      }
    }

    const output = document.createElement('canvas');
    output.width = dimensions.width;
    output.height = dimensions.height;
    const ctx = output.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');

    const useFill = wantsColour && (settings.backgroundMode === 'fill' || settings.backgroundMode === 'cutout');
    const fill = useFill ? settings.background : settings.format === 'image/jpeg' ? '#ffffff' : null;

    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, output.width, output.height);
    }

    if (settings.mode === 'exact') {
      const resized = await resizeCanvas(base, output.width, output.height);
      ctx.drawImage(resized, 0, 0);
    } else if (settings.mode === 'fill') {
      const scale = Math.max(output.width / base.width, output.height / base.height);
      const scaledWidth = Math.max(1, Math.round(base.width * scale));
      const scaledHeight = Math.max(1, Math.round(base.height * scale));
      const resized = await resizeCanvas(base, scaledWidth, scaledHeight);
      ctx.drawImage(resized, (output.width - scaledWidth) / 2, (output.height - scaledHeight) / 2);
    } else {
      const scale = Math.min(output.width / base.width, output.height / base.height);
      const scaledWidth = Math.max(1, Math.round(base.width * scale));
      const scaledHeight = Math.max(1, Math.round(base.height * scale));
      const resized = await resizeCanvas(base, scaledWidth, scaledHeight);
      ctx.drawImage(resized, (output.width - scaledWidth) / 2, (output.height - scaledHeight) / 2);
    }

    onStatus?.('Compressing');
    const targetBytes = settings.sizeMode === 'target' ? bytesFromKB(settings.targetKB) : 0;
    const minBytes = settings.sizeMode === 'target' ? bytesFromKB(settings.minKB ?? 0) : 0;
    const encoded = await encodePhoto(output, settings.format, settings.quality, targetBytes, minBytes);
    if (encoded.warning) warning = encoded.warning;

    const extension = extensionForMime(settings.format);
    const suffix = settings.filenameSuffix ? `-${settings.filenameSuffix}` : '';
    const outputName = `${sanitizeFilename(file.name)}${suffix}.${extension}`;

    return {
      id: crypto.randomUUID(),
      originalName: file.name,
      outputName,
      blob: encoded.blob,
      url: URL.createObjectURL(encoded.blob),
      width: output.width,
      height: output.height,
      bytes: encoded.blob.size,
      originalBytes: file.size,
      warning,
    };
  } finally {
    loaded.close();
  }
}

export async function preloadBackgroundModel(onStatus?: (message: string) => void): Promise<void> {
  await getSegmenter(onStatus);
}

export interface JpegImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export async function imageFileToJpeg(
  file: File,
  options: {
    background?: string;
    maxSide?: number;
    quality?: number;
    aspect?: number;
  } = {},
): Promise<JpegImage> {
  const loaded = await loadImage(file);
  try {
    const background = options.background ?? '#ffffff';
    const maxSide = options.maxSide ?? 2400;
    const quality = options.quality ?? 0.92;
    let source = drawSourceToCanvas(loaded.source, loaded.width, loaded.height);

    if (options.aspect && options.aspect > 0) {
      const current = source.width / source.height;
      const target = options.aspect;
      if (Math.abs(current - target) > 0.001) {
        const crop = document.createElement('canvas');
        if (current > target) {
          crop.width = Math.max(1, Math.round(source.height * target));
          crop.height = source.height;
        } else {
          crop.width = source.width;
          crop.height = Math.max(1, Math.round(source.width / target));
        }
        const cropCtx = crop.getContext('2d');
        if (!cropCtx) throw new Error('Canvas is not available in this browser.');
        cropCtx.drawImage(
          source,
          (source.width - crop.width) / 2,
          (source.height - crop.height) / 2,
          crop.width,
          crop.height,
          0,
          0,
          crop.width,
          crop.height,
        );
        source = crop;
      }
    }

    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.round(source.width * scale));
    output.height = Math.max(1, Math.round(source.height * scale));
    const ctx = output.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, output.width, output.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, output.width, output.height);

    const blob = await canvasToBlob(output, 'image/jpeg', quality);
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: output.width,
      height: output.height,
    };
  } finally {
    loaded.close();
  }
}
