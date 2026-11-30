import { uniqueName } from './utils';

export function qs<T extends Element>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

export function qsa<T extends Element>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

export function bindDropzone(
  dropzone: HTMLElement,
  input: HTMLInputElement,
  accept: (files: File[]) => void,
): void {
  let depth = 0;

  const stop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  dropzone.addEventListener('dragenter', (event) => {
    stop(event);
    depth += 1;
    dropzone.classList.add('is-dragover');
  });

  dropzone.addEventListener('dragover', (event) => {
    stop(event);
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });

  dropzone.addEventListener('dragleave', (event) => {
    stop(event);
    depth = Math.max(0, depth - 1);
    if (depth === 0) dropzone.classList.remove('is-dragover');
  });

  dropzone.addEventListener('drop', (event) => {
    stop(event);
    depth = 0;
    dropzone.classList.remove('is-dragover');
    if (event.dataTransfer?.files.length) {
      accept(Array.from(event.dataTransfer.files));
    }
  });

  input.addEventListener('change', () => {
    if (input.files?.length) accept(Array.from(input.files));
    input.value = '';
  });
}

export function setButtonBusy(button: HTMLButtonElement, busy: boolean, label?: string): void {
  if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent ?? '';
  button.disabled = busy;
  button.textContent = busy ? (label ?? 'Working…') : button.dataset.idleLabel;
}

export function setProgress(wrapper: HTMLElement, bar: HTMLElement, text: HTMLElement, percent: number, message: string): void {
  wrapper.classList.remove('hidden');
  bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  text.textContent = message;
}

export async function zipFiles(items: Array<{ name: string; blob: Blob }>, filename: string): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();
  for (const item of items) {
    zip.file(uniqueName(item.name, used), item.blob);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function iconForExtension(name: string): string {
  const extension = name.split('.').pop()?.toUpperCase() ?? 'FILE';
  return extension.slice(0, 4);
}
