import {
  compressPdf,
  inspectPdf,
  resizePdf,
  type PdfCompressMode,
  type PdfCompressSettings,
  type PdfResizeSettings,
  type PdfResult,
  type PdfSizeMode,
} from '../lib/pdf';
import type { PageSizeKey } from '../lib/site';
import { bindDropzone, qs, qsa, setButtonBusy, setProgress, zipFiles } from '../lib/ui';
import { downloadBlob, formatBytes, isPdfFile, showToast, uniqueName } from '../lib/utils';

function must<T extends Element>(selector: string): T {
  const element = qs<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

const dropzone = must<HTMLElement>('#pdf-dropzone');
const input = must<HTMLInputElement>('#pdf-input');
const list = must<HTMLUListElement>('#pdf-list');
const empty = must<HTMLElement>('#pdf-empty');
const count = must<HTMLElement>('#pdf-count');
const modeGroup = must<HTMLElement>('#pdf-mode');
const compressSettings = must<HTMLElement>('#pdf-compress-settings');
const resizeSettings = must<HTMLElement>('#pdf-resize-settings');
const compressionGroup = must<HTMLElement>('#pdf-compression');
const strongSettings = must<HTMLElement>('#pdf-strong-settings');
const losslessNote = must<HTMLElement>('#pdf-lossless-note');
const dpiSelect = must<HTMLSelectElement>('#pdf-dpi');
const sizeModeGroup = must<HTMLElement>('#pdf-size-mode');
const targetWrap = must<HTMLElement>('#pdf-target-wrap');
const targetKBInput = must<HTMLInputElement>('#pdf-target-kb');
const qualityWrap = must<HTMLElement>('#pdf-quality-wrap');
const qualityInput = must<HTMLInputElement>('#pdf-quality');
const qualityValue = must<HTMLElement>('#pdf-quality-value');
const pageSizeSelect = must<HTMLSelectElement>('#pdf-page-size');
const customWrap = must<HTMLElement>('#pdf-custom-wrap');
const customWidth = must<HTMLInputElement>('#pdf-custom-width');
const customHeight = must<HTMLInputElement>('#pdf-custom-height');
const customUnit = must<HTMLSelectElement>('#pdf-custom-unit');
const orientationGroup = must<HTMLElement>('#pdf-orientation');
const fitGroup = must<HTMLElement>('#pdf-fit');
const processButton = must<HTMLButtonElement>('#pdf-process');
const progressWrap = must<HTMLElement>('#pdf-progress');
const progressBar = must<HTMLElement>('#pdf-progress-bar');
const progressText = must<HTMLElement>('#pdf-progress-text');
const resultsSection = must<HTMLElement>('#pdf-results');
const resultsList = must<HTMLElement>('#pdf-results-list');
const resultsCount = must<HTMLElement>('#pdf-results-count');
const downloadAllButton = must<HTMLButtonElement>('#pdf-download-all');
const clearResultsButton = must<HTMLButtonElement>('#pdf-clear-results');

interface PdfEntry {
  file: File;
  info: { pages: number; widthMm: number; heightMm: number } | null;
  checked: boolean;
}

const files: PdfEntry[] = [];
const results: PdfResult[] = [];

let action: 'compress' | 'resize' = 'compress';
let compression: PdfCompressMode = 'strong';
let sizeMode: PdfSizeMode = 'target';
let orientation: PdfResizeSettings['orientation'] = 'auto';
let fit: PdfResizeSettings['fit'] = 'fit';

function setSegmented(group: HTMLElement, attribute: string, value: string): void {
  qsa<HTMLButtonElement>('button', group).forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset[attribute] === value));
  });
}

function updateActionUi(): void {
  compressSettings.classList.toggle('hidden', action !== 'compress');
  resizeSettings.classList.toggle('hidden', action !== 'resize');
  processButton.textContent = action === 'compress' ? 'Compress PDFs' : 'Resize PDFs';
  processButton.dataset.idleLabel = processButton.textContent;
}

function updateCompressionUi(): void {
  const strong = compression === 'strong';
  strongSettings.classList.toggle('hidden', !strong);
  losslessNote.style.display = strong ? 'none' : 'flex';
}

function updateSizeModeUi(): void {
  targetWrap.classList.toggle('hidden', sizeMode !== 'target');
  qualityWrap.classList.toggle('hidden', sizeMode !== 'quality');
}

function updateResizeUi(): void {
  customWrap.classList.toggle('hidden', pageSizeSelect.value !== 'custom');
  const original = pageSizeSelect.value === 'original';
  qsa<HTMLButtonElement>('button', orientationGroup).forEach((button) => {
    button.disabled = original;
  });
  qsa<HTMLButtonElement>('button', fitGroup).forEach((button) => {
    button.disabled = original;
  });
}

function renderFiles(): void {
  list.innerHTML = '';
  empty.classList.toggle('hidden', files.length > 0);
  count.textContent = `${files.length} file${files.length === 1 ? '' : 's'}`;

  files.forEach((entry, index) => {
    const item = document.createElement('li');
    item.className = 'file-item';
    let sub = `${formatBytes(entry.file.size)} · PDF`;
    if (entry.info) {
      sub = `${entry.info.pages} page${entry.info.pages === 1 ? '' : 's'} · ${Math.round(entry.info.widthMm)} × ${Math.round(entry.info.heightMm)} mm · ${formatBytes(entry.file.size)}`;
    } else if (!entry.checked) {
      sub = `${formatBytes(entry.file.size)} · reading pages…`;
    }
    item.innerHTML = `
      <span class="file-thumb"><span class="file-ext">PDF</span></span>
      <span class="file-meta">
        <span class="file-name"></span>
        <span class="file-sub">${sub}</span>
      </span>
      <button class="file-remove" type="button" aria-label="Remove PDF" data-index="${index}">×</button>
    `;
    const name = item.querySelector<HTMLElement>('.file-name');
    if (name) name.textContent = entry.file.name;
    list.appendChild(item);
  });
}

function addFiles(incoming: File[]): void {
  const pdfs = incoming.filter(isPdfFile);
  if (pdfs.length === 0) {
    showToast('Choose PDF files.', 'error');
    return;
  }

  const keys = new Set(files.map((entry) => `${entry.file.name}:${entry.file.size}:${entry.file.lastModified}`));
  let added = 0;

  for (const file of pdfs) {
    if (files.length >= 20) {
      showToast('20 PDFs is the limit for one batch.', 'error');
      break;
    }
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    if (keys.has(key)) continue;
    keys.add(key);
    const entry: PdfEntry = { file, info: null, checked: false };
    files.push(entry);
    added += 1;

    void inspectPdf(file).then((info) => {
      entry.info = info;
      entry.checked = true;
      if (files.includes(entry)) renderFiles();
    });
  }

  if (added === 0) showToast('Those PDFs are already in the list.', 'error');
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

function renderResult(result: PdfResult): void {
  const item = document.createElement('div');
  item.className = 'result-item';
  item.innerHTML = `
    <span class="result-thumb"><span class="file-ext">PDF</span></span>
    <span class="result-info">
      <span class="result-name"></span>
      <span class="result-meta">
        <span>${formatBytes(result.originalBytes)} → <span class="ok">${formatBytes(result.bytes)}</span></span>
        <span>${result.pages} page${result.pages === 1 ? '' : 's'}</span>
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

function compressSettingsFromUi(): PdfCompressSettings {
  return {
    mode: compression,
    dpi: Number.parseInt(dpiSelect.value, 10) || 150,
    sizeMode,
    targetKB: Number.parseFloat(targetKBInput.value) || 0,
    quality: (Number.parseInt(qualityInput.value, 10) || 80) / 100,
  };
}

function resizeSettingsFromUi(): PdfResizeSettings {
  return {
    pageSize: pageSizeSelect.value as PageSizeKey | 'original' | 'custom',
    customWidth: Number.parseFloat(customWidth.value) || 0,
    customHeight: Number.parseFloat(customHeight.value) || 0,
    customUnit: customUnit.value as 'mm' | 'in',
    orientation,
    fit,
  };
}

async function run(): Promise<void> {
  if (files.length === 0) {
    showToast('Add at least one PDF first.', 'error');
    return;
  }
  if (action === 'compress' && compression === 'strong' && sizeMode === 'target' && (Number.parseFloat(targetKBInput.value) || 0) <= 0) {
    showToast('Enter a target size in KB.', 'error');
    return;
  }
  if (action === 'resize' && pageSizeSelect.value === 'custom') {
    if ((Number.parseFloat(customWidth.value) || 0) <= 0 || (Number.parseFloat(customHeight.value) || 0) <= 0) {
      showToast('Enter a custom width and height.', 'error');
      return;
    }
  }

  clearResults();
  setButtonBusy(processButton, true, 'Processing…');
  setProgress(progressWrap, progressBar, progressText, 2, 'Starting');

  const snapshot = files.map((entry) => entry.file);
  const usedNames = new Set<string>();
  const compressConfig = compressSettingsFromUi();
  const resizeConfig = resizeSettingsFromUi();
  let failed = 0;

  try {
    for (let index = 0; index < snapshot.length; index += 1) {
      const file = snapshot[index];
      setProgress(
        progressWrap,
        progressBar,
        progressText,
        (index / snapshot.length) * 100,
        `PDF ${index + 1} of ${snapshot.length} · ${file.name}`,
      );

      try {
        const result =
          action === 'compress'
            ? await compressPdf(file, compressConfig, (progress) => {
                const fraction = progress.total > 0 ? progress.current / progress.total : 0;
                setProgress(
                  progressWrap,
                  progressBar,
                  progressText,
                  ((index + Math.min(1, fraction)) / snapshot.length) * 100,
                  `PDF ${index + 1} of ${snapshot.length} · ${progress.message}`,
                );
              })
            : await resizePdf(file, resizeConfig, (progress) => {
                const fraction = progress.total > 0 ? progress.current / progress.total : 0;
                setProgress(
                  progressWrap,
                  progressBar,
                  progressText,
                  ((index + Math.min(1, fraction)) / snapshot.length) * 100,
                  `PDF ${index + 1} of ${snapshot.length} · ${progress.message}`,
                );
              });

        result.outputName = uniqueName(result.outputName, usedNames);
        results.push(result);
        renderResult(result);
      } catch (error) {
        failed += 1;
        console.error(error);
        const message = error instanceof Error ? error.message : 'Unknown error';
        showToast(`${file.name}: ${message}`, 'error');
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
  files.splice(index, 1);
  renderFiles();
});

modeGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-pdf-mode]');
  if (!button) return;
  action = button.dataset.pdfMode as 'compress' | 'resize';
  setSegmented(modeGroup, 'pdfMode', action);
  updateActionUi();
});

compressionGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-compression]');
  if (!button) return;
  compression = button.dataset.compression as PdfCompressMode;
  setSegmented(compressionGroup, 'compression', compression);
  updateCompressionUi();
});

sizeModeGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-pdf-size-mode]');
  if (!button) return;
  sizeMode = button.dataset.pdfSizeMode as PdfSizeMode;
  setSegmented(sizeModeGroup, 'pdfSizeMode', sizeMode);
  updateSizeModeUi();
});

pageSizeSelect.addEventListener('change', updateResizeUi);

orientationGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-orientation]');
  if (!button) return;
  orientation = button.dataset.orientation as PdfResizeSettings['orientation'];
  setSegmented(orientationGroup, 'orientation', orientation);
});

fitGroup.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-fit]');
  if (!button) return;
  fit = button.dataset.fit as PdfResizeSettings['fit'];
  setSegmented(fitGroup, 'fit', fit);
});

qualityInput.addEventListener('input', () => {
  qualityValue.textContent = qualityInput.value;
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
    'ondiv-pdfs.zip',
  ).catch(() => showToast('Could not build the ZIP file.', 'error'));
});

clearResultsButton.addEventListener('click', clearResults);

window.addEventListener('beforeunload', () => {
  results.forEach((result) => URL.revokeObjectURL(result.url));
});

updateActionUi();
updateCompressionUi();
updateSizeModeUi();
updateResizeUi();
