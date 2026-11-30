import { PHOTO_PRESETS } from '../lib/site';
import {
  processPhoto,
  resolveDimensions,
  unitToPx,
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
const widthInput = must<HTMLInputElement>('#photo-width');
const heightInput = must<HTMLInputElement>('#photo-height');
const unitSelect = must<HTMLSelectElement>('#photo-unit');
const dpiSelect = must<HTMLSelectElement>('#photo-dpi');
const modeGroup = must<HTMLElement>('#photo-mode');
const formatGroup = must<HTMLElement>('#photo-format');
const sizeModeGroup = must<HTMLElement>('#photo-size-mode');
const targetWrap = must<HTMLElement>('#photo-target-wrap');
const targetKBInput = must<HTMLInputElement>('#photo-target-kb');
const qualityWrap = must<HTMLElement>('#photo-quality-wrap');
const qualityInput = must<HTMLInputElement>('#photo-quality');
const qualityValue = must<HTMLElement>('#photo-quality-value');
const outputDims = must<HTMLElement>('#photo-output-dims');
const bgSwatches = must<HTMLElement>('#photo-bg-swatches');
const customBgInput = must<HTMLInputElement>('#photo-custom-bg');
const replaceWrap = must<HTMLElement>('#photo-replace-wrap');
const replaceInput = must<HTMLInputElement>('#photo-replace');
const bgHint = must<HTMLElement>('#photo-bg-hint');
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
let previousUnit: PhotoUnit = 'mm';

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
    quality: (Number.parseInt(qualityInput.value, 10) || 86) / 100,
    background,
    replaceBackground: replaceInput.checked,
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

function setPreset(id: string): void {
  const preset = PHOTO_PRESETS.find((item) => item.id === id);
  if (!preset) return;
  widthInput.value = String(preset.w);
  heightInput.value = String(preset.h);
  unitSelect.value = preset.unit;
  dpiSelect.value = String(preset.dpi);
  targetKBInput.value = String(preset.maxKB);
  previousUnit = preset.unit;
  format = preset.format as PhotoFormat;
  setSegmented(formatGroup, 'format', preset.format);
  updateOutputDims();
}

function setSegmented(group: HTMLElement, attribute: string, value: string): void {
  qsa<HTMLButtonElement>('button', group).forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset[attribute] === value));
  });
}

function updateBackgroundUi(): void {
  qsa<HTMLButtonElement>('button', bgSwatches).forEach((button) => {
    const value = button.dataset.bg;
    const active =
      value === 'custom'
        ? background !== 'original' &&
          !['#ffffff', '#dbe7f5', '#d9d9d6'].includes(background)
        : value === background;
    button.setAttribute('aria-pressed', String(active));
  });

  const hasColour = background !== 'original';
  replaceWrap.classList.toggle('hidden', !hasColour);
  if (!hasColour) {
    replaceInput.checked = false;
    bgHint.textContent = 'A colour fills transparent areas and letterbox padding. Turn on replacement for portrait photos.';
  } else if (replaceInput.checked) {
    bgHint.textContent = 'The person is kept and the background is replaced. The model runs on your device and is cached after the first use.';
  } else {
    bgHint.textContent = 'Background replacement is off. The colour only fills transparent areas and letterbox padding.';
  }
}

function chooseBackground(value: string, useReplace = true): void {
  background = value === 'custom' ? customBgInput.value : value;
  if (value !== 'custom' && value !== 'original') customBgInput.value = value;
  if (background !== 'original' && useReplace) replaceInput.checked = true;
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
  if (settings.width <= 0 && settings.height <= 0) {
    showToast('Enter a width or height.', 'error');
    return;
  }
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
  if (presetSelect.value === 'custom') return;
  setPreset(presetSelect.value);
});

[widthInput, heightInput].forEach((field) => {
  field.addEventListener('input', () => {
    if (presetSelect.value !== 'custom') presetSelect.value = 'custom';
    updateOutputDims();
  });
});

dpiSelect.addEventListener('change', () => {
  if (presetSelect.value !== 'custom') presetSelect.value = 'custom';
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
  if (presetSelect.value !== 'custom') presetSelect.value = 'custom';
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

replaceInput.addEventListener('change', updateBackgroundUi);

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

updateOutputDims();
updateBackgroundUi();
