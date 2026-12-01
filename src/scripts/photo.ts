import { PHOTO_PRESETS, presetKbLabel } from '../lib/site';
import {
  preloadBackgroundModel,
  processPhoto,
  resolveDimensions,
  unitToPx,
  type BackgroundMode,
  type PhotoFormat,
  type PhotoMode,
  type PhotoResult,
  type PhotoSettings,
  type PhotoUnit,
  type SizeMode,
} from '../lib/image';
import { bindDropzone, qs, qsa, setButtonBusy, setProgress, zipFiles } from '../lib/ui';
import { downloadBlob, formatBytes, isImageFile, showToast, uniqueName } from '../lib/utils';

function must<T extends Element>(selector: string): T {
  const element = qs<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const dropzone = must<HTMLElement>('#photo-dropzone');
const input = must<HTMLInputElement>('#photo-input');
const list = must<HTMLUListElement>('#photo-list');
const empty = must<HTMLElement>('#photo-empty');
const count = must<HTMLElement>('#photo-count');
const presetSelect = must<HTMLSelectElement>('#photo-preset');
const presetHint = must<HTMLElement>('#photo-preset-hint');
const widthInput = must<HTMLInputElement>('#photo-width');
const heightInput = must<HTMLInputElement>('#photo-height');
const unitSelect = must<HTMLSelectElement>('#photo-unit');
const dpiSelect = must<HTMLSelectElement>('#photo-dpi');
const modeGroup = must<HTMLElement>('#photo-mode');
const formatGroup = must<HTMLElement>('#photo-format');
const sizeModeGroup = must<HTMLElement>('#photo-size-mode');
const targetWrap = must<HTMLElement>('#photo-target-wrap');
const targetKBInput = must<HTMLInputElement>('#photo-target-kb');
const targetHint = must<HTMLElement>('#photo-kb-hint');
const qualityWrap = must<HTMLElement>('#photo-quality-wrap');
const qualityInput = must<HTMLInputElement>('#photo-quality');
const qualityValue = must<HTMLElement>('#photo-quality-value');
const outputDims = must<HTMLElement>('#photo-output-dims');
const bgSwatches = must<HTMLElement>('#photo-bg-swatches');
const customBgInput = must<HTMLInputElement>('#photo-custom-bg');
const bgModeGroup = must<HTMLElement>('#photo-bg-mode');
const bgHint = must<HTMLElement>('#photo-bg-hint');
const modelNote = must<HTMLElement>('#photo-model-note');
const preloadButton = must<HTMLButtonElement>('#photo-preload-model');
const processButton = must<HTMLButtonElement>('#photo-process');
const progressWrap = must<HTMLElement>('#photo-progress');
const progressBar = must<HTMLElement>('#photo-progress-bar');
const progressText = must<HTMLElement>('#photo-progress-text');
const resultsSection = must<HTMLElement>('#photo-results');
const resultsList = must<HTMLElement>('#photo-results-list');
const resultsCount = must<HTMLElement>('#photo-results-count');
const downloadAllButton = must<HTMLButtonElement>('#photo-download-all');
const clearResultsButton = must<HTMLButtonElement>('#photo-clear-results');

interface FileEntry {
  file: File;
  thumb: string;
}

const files: FileEntry[] = [];
const results: PhotoResult[] = [];
let mode: PhotoMode = 'fit';
let format: PhotoFormat = 'image/jpeg';
let sizeMode: SizeMode = 'target';
let background = 'original';
let backgroundMode: BackgroundMode = 'keep';
let previousUnit: PhotoUnit = 'mm';
let presetMinKB = 0;
let presetMaxKB = 0;
let signaturePreset = false;
let preloadState: 'idle' | 'loading' | 'ready' = 'idle';

function readSettings(): PhotoSettings {
  return {
    width: Number.parseFloat(widthInput.value) || 0,
    height: Number.parseFloat(heightInput.value) || 0,
    unit: unitSelect.value as PhotoUnit,
    dpi: Number.parseInt(dpiSelect.value, 10) || 300,
    mode,
    format,
    sizeMode,
    targetKB: Number.parseFloat(targetKBInput.value) || 0,
    minKB: presetMinKB,
    quality: (Number.parseInt(qualityInput.value, 10) || 86) / 100,
    background,
    backgroundMode,
  };
}

function updateOutputDims(): void {
  const settings = readSettings();
  const dimensions = resolveDimensions(settings, 1, 1);
  if (settings.width > 0 && settings.height > 0) {
    outputDims.textContent = `${dimensions.width} × ${dimensions.height} px`;
  } else if (settings.width > 0) {
    outputDims.textContent = `${Math.round(unitToPx(settings.width, settings.unit, settings.dpi))} px wide`;
  } else if (settings.height > 0) {
    outputDims.textContent = `${Math.round(unitToPx(settings.height, settings.unit, settings.dpi))} px tall`;
  } else {
    outputDims.textContent = 'Original size';
  }
}

function setSegmented(group: HTMLElement, attribute: string, value: string): void {
  qsa<HTMLButtonElement>('button', group).forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset[attribute] === value));
  });
}

function updatePresetHint(): void {
  presetHint.replaceChildren();
  if (presetSelect.value === 'custom') {
    presetHint.textContent = 'Custom: enter the dimensions and KB limit from the form.';
    return;
  }

  const preset = PHOTO_PRESETS.find((item) => item.id === presetSelect.value);
  if (!preset) return;

  const noteHasSize = /\bKB\b|\bMB\b/i.test(preset.note);
  const suffix = noteHasSize ? '' : ` · ${presetKbLabel(preset)}`;
  presetHint.appendChild(document.createTextNode(`${preset.note}${suffix}.`));
  if (preset.source) {
    presetHint.appendChild(document.createTextNode(' '));
    const link = document.createElement('a');
    link.href = preset.source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'spec-source';
    link.textContent = 'Official source';
    presetHint.appendChild(link);
  }
}

function updateTargetHint(): void {
  if (presetMinKB > 0 && presetMaxKB > 0) {
    targetHint.textContent = `${presetMinKB}–${presetMaxKB} KB`;
  } else if (presetMaxKB > 0) {
    targetHint.textContent = `Max ${presetMaxKB} KB`;
  } else {
    targetHint.textContent = 'KB maximum';
  }
}

function updateBackgroundUi(): void {
  const hasColour = background !== 'original';
  if (!hasColour) backgroundMode = 'keep';
  if (signaturePreset && backgroundMode === 'cutout') backgroundMode = 'fill';

  qsa<HTMLButtonElement>('button', bgSwatches).forEach((button) => {
    const value = button.dataset.bg;
    const active =
      value === 'custom'
        ? hasColour && !['#ffffff', '#dbe7f5', '#d9d9d6'].includes(background)
        : value === background;
    button.setAttribute('aria-pressed', String(active));
  });

  qsa<HTMLButtonElement>('button', bgModeGroup).forEach((button) => {
    const value = button.dataset.bgMode;
    if (!value) return;
    const isCutout = value === 'cutout';
    button.disabled = !hasColour || (isCutout && signaturePreset);
    button.setAttribute('aria-pressed', String(value === backgroundMode));
    if (isCutout && signaturePreset) {
      button.title = 'Signatures use a plain white background; person cutout is not applied.';
    } else if (!hasColour && value !== 'keep') {
      button.title = 'Choose a background colour first.';
    } else {
      button.removeAttribute('title');
    }
  });

  modelNote.classList.toggle('hidden', backgroundMode !== 'cutout');

  if (signaturePreset) {
    bgHint.textContent = 'Signature preset: white fill, no person cutout. Sign on plain white paper and crop close to the ink.';
  } else if (!hasColour) {
    bgHint.textContent = 'Keep the original background. Choose a colour to fill padding or remove the background.';
  } else if (backgroundMode === 'cutout') {
    bgHint.textContent = 'The person is kept and the background is replaced. The model runs on your device and is cached after the first use.';
  } else if (backgroundMode === 'fill') {
    bgHint.textContent = 'The colour fills letterbox padding and transparent areas. The photo background stays as it is.';
  } else {
    bgHint.textContent = 'The original background is kept. Choose Fill padding or Remove bg to use the selected colour.';
  }
}

function setCustom(): void {
  presetMinKB = 0;
  presetMaxKB = 0;
  signaturePreset = false;
  updatePresetHint();
  updateTargetHint();
  updateBackgroundUi();
}

function setPreset(id: string): void {
  const preset = PHOTO_PRESETS.find((item) => item.id === id);
  if (!preset) return;

  presetSelect.value = preset.id;
  if (preset.preserveDimensions) {
    widthInput.value = '';
    heightInput.value = '';
  } else {
    widthInput.value = String(preset.w);
    heightInput.value = String(preset.h);
  }
  unitSelect.value = preset.unit;
  dpiSelect.value = String(preset.dpi);
  presetMinKB = preset.minKB ?? 0;
  presetMaxKB = preset.maxKB;
  signaturePreset = preset.kind === 'signature';
  previousUnit = preset.unit;
  format = preset.format as PhotoFormat;
  setSegmented(formatGroup, 'format', format);

  if (preset.maxKB > 0) {
    sizeMode = 'target';
    targetKBInput.value = String(preset.maxKB);
  } else {
    sizeMode = 'quality';
  }
  setSegmented(sizeModeGroup, 'sizeMode', sizeMode);
  targetWrap.classList.toggle('hidden', sizeMode !== 'target');
  qualityWrap.classList.toggle('hidden', sizeMode !== 'quality');

  if (signaturePreset) {
    mode = 'fit';
    setSegmented(modeGroup, 'mode', mode);
    background = '#ffffff';
    backgroundMode = 'fill';
    customBgInput.value = '#ffffff';
  }

  updatePresetHint();
  updateTargetHint();
  updateOutputDims();
  updateBackgroundUi();
}

function markCustom(): void {
  if (presetSelect.value === 'custom') return;
  presetSelect.value = 'custom';
  setCustom();
}

function chooseBackground(value: string): void {
  if (value === 'original') {
    background = 'original';
    backgroundMode = 'keep';
  } else {
    background = value === 'custom' ? customBgInput.value : value;
    if (value !== 'custom') customBgInput.value = value;
    if (backgroundMode === 'keep') backgroundMode = 'fill';
  }
  updateBackgroundUi();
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
      showToast('40 photos is the limit for one batch. Process this set first.', 'error');
      break;
    }
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (keys.has(key)) continue;
    keys.add(key);
    files.push({ file, thumb: URL.createObjectURL(file) });
    added += 1;
  }

  if (added === 0) {
    showToast('Those photos are already in the list.', 'error');
  }
  renderFiles();
}

function clearResults(): void {
  results.forEach((result) => URL.revokeObjectURL(result.url));
  results.length = 0;
  resultsList.innerHTML = '';
  resultsSection.classList.add('hidden');
  resultsCount.textContent = '';
  downloadAllButton.disabled = true;
}

function renderResult(result: PhotoResult): void {
  const item = document.createElement('div');
  item.className = 'result-item';
  item.innerHTML = `
    <span class="result-thumb"><img src="${result.url}" alt="" /></span>
    <span class="result-info">
      <span class="result-name"></span>
      <span class="result-meta">
        <span>${formatBytes(result.originalBytes)} → <span class="ok">${formatBytes(result.bytes)}</span></span>
        <span>${result.width} × ${result.height} px</span>
        <span>${result.outputName.split('.').pop()?.toUpperCase() ?? ''}</span>
      </span>
      ${result.warning ? `<span class="hint" style="display:block;margin-top:4px">${result.warning}</span>` : ''}
    </span>
    <span class="result-actions">
      <button class="btn btn-small btn-secondary" type="button" data-download="${result.id}">Download</button>
    </span>
  `;
  const name = item.querySelector<HTMLElement>('.result-name');
  if (name) name.textContent = result.outputName;
  resultsList.appendChild(item);
}

async function run(): Promise<void> {
  if (files.length === 0) {
    showToast('Add at least one photo first.', 'error');
    return;
  }

  const settings = readSettings();
  if (settings.sizeMode === 'target' && settings.targetKB <= 0) {
    showToast('Enter a target file size in KB.', 'error');
    return;
  }

  clearResults();
  setButtonBusy(processButton, true, 'Processing…');
  setProgress(progressWrap, progressBar, progressText, 2, 'Starting');

  const snapshot = files.map((entry) => entry.file);
  const usedNames = new Set<string>();
  let failed = 0;

  try {
    for (let index = 0; index < snapshot.length; index += 1) {
      const file = snapshot[index];
      const start = (index / snapshot.length) * 100;
      setProgress(
        progressWrap,
        progressBar,
        progressText,
        start,
        `Photo ${index + 1} of ${snapshot.length} · ${file.name}`,
      );

      try {
        const result = await processPhoto(file, settings, (message) => {
          progressText.textContent = `Photo ${index + 1} of ${snapshot.length} · ${message}`;
        });
        result.outputName = uniqueName(result.outputName, usedNames);
        results.push(result);
        renderResult(result);
        setProgress(
          progressWrap,
          progressBar,
          progressText,
          ((index + 1) / snapshot.length) * 100,
          `Photo ${index + 1} of ${snapshot.length} done`,
        );
      } catch (error) {
        failed += 1;
        console.error(error);
        showToast(`Could not process ${file.name}. Try a different image.`, 'error');
      }
    }

    if (results.length > 0) {
      resultsSection.classList.remove('hidden');
      resultsCount.textContent = `${results.length} ready`;
      downloadAllButton.disabled = false;
      resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (failed > 0 && results.length > 0) {
      showToast(`${results.length} processed, ${failed} failed.`, 'error');
    }
  } finally {
    setButtonBusy(processButton, false);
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
});

presetSelect.addEventListener('change', () => {
  if (presetSelect.value === 'custom') {
    setCustom();
    return;
  }
  setPreset(presetSelect.value);
});

[widthInput, heightInput].forEach((field) => {
  field.addEventListener('input', () => {
    markCustom();
    updateOutputDims();
  });
});

dpiSelect.addEventListener('change', () => {
  markCustom();
  updateOutputDims();
});

unitSelect.addEventListener('change', () => {
  const nextUnit = unitSelect.value as PhotoUnit;
  const dpi = Number.parseInt(dpiSelect.value, 10) || 300;
  const convert = (value: number): number => {
    if (!Number.isFinite(value)) return 0;
    const mm = previousUnit === 'mm' ? value : previousUnit === 'in' ? value * 25.4 : (value * 25.4) / dpi;
    if (nextUnit === 'mm') return Math.round(mm * 100) / 100;
    if (nextUnit === 'in') return Math.round((mm / 25.4) * 100) / 100;
    return Math.round((mm * dpi) / 25.4);
  };
  widthInput.value = String(convert(Number.parseFloat(widthInput.value) || 0));
  heightInput.value = String(convert(Number.parseFloat(heightInput.value) || 0));
  previousUnit = nextUnit;
  markCustom();
  updateOutputDims();
});

modeGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
  if (!button) return;
  mode = button.dataset.mode as PhotoMode;
  setSegmented(modeGroup, 'mode', mode);
});

formatGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-format]');
  if (!button) return;
  format = button.dataset.format as PhotoFormat;
  setSegmented(formatGroup, 'format', format);
});

sizeModeGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-size-mode]');
  if (!button) return;
  sizeMode = button.dataset.sizeMode as SizeMode;
  setSegmented(sizeModeGroup, 'sizeMode', sizeMode);
  targetWrap.classList.toggle('hidden', sizeMode !== 'target');
  qualityWrap.classList.toggle('hidden', sizeMode !== 'quality');
  if (sizeMode === 'target' && (Number.parseFloat(targetKBInput.value) || 0) <= 0) {
    targetKBInput.value = String(presetMaxKB > 0 ? presetMaxKB : 100);
  }
});

qualityInput.addEventListener('input', () => {
  qualityValue.textContent = qualityInput.value;
});

bgSwatches.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-bg]');
  if (!button) return;
  chooseBackground(button.dataset.bg ?? 'original');
});

customBgInput.addEventListener('input', () => {
  chooseBackground('custom');
});

bgModeGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-bg-mode]');
  if (!button || button.disabled) return;
  const next = button.dataset.bgMode as BackgroundMode | undefined;
  if (!next) return;
  if (next === 'cutout' && signaturePreset) {
    showToast('Signatures use a plain white background; person cutout is not applied.', 'error');
    return;
  }
  backgroundMode = next;
  if (backgroundMode !== 'keep' && background === 'original') {
    background = '#ffffff';
    customBgInput.value = '#ffffff';
  }
  updateBackgroundUi();
});

preloadButton.addEventListener('click', async () => {
  if (preloadState !== 'idle') return;
  preloadState = 'loading';
  preloadButton.disabled = true;
  preloadButton.textContent = 'Loading model…';
  try {
    await preloadBackgroundModel((message) => {
      preloadButton.textContent = message.includes('Loading') ? 'Loading model…' : 'Preparing model…';
    });
    preloadState = 'ready';
    preloadButton.textContent = 'Model ready';
    showToast('Background model loaded and cached for later photos.');
  } catch (error) {
    console.error(error);
    preloadState = 'idle';
    preloadButton.disabled = false;
    preloadButton.textContent = 'Load model now';
    showToast('Could not load the background model. Check your connection and try again.', 'error');
  }
});

processButton.addEventListener('click', () => {
  void run();
});

resultsList.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-download]');
  if (!button) return;
  const result = results.find((item) => item.id === button.dataset.download);
  if (result) downloadBlob(result.blob, result.outputName);
});

downloadAllButton.addEventListener('click', () => {
  if (results.length === 0) return;
  void zipFiles(
    results.map((result) => ({ name: result.outputName, blob: result.blob })),
    'ondiv-photos.zip',
  ).catch(() => showToast('Could not build the ZIP file.', 'error'));
});

clearResultsButton.addEventListener('click', clearResults);

window.addEventListener('beforeunload', () => {
  files.forEach((entry) => URL.revokeObjectURL(entry.thumb));
  results.forEach((result) => URL.revokeObjectURL(result.url));
});

if (presetSelect.value !== 'custom') setPreset(presetSelect.value);
updateOutputDims();
updateBackgroundUi();
