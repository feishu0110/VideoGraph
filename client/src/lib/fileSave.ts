import { useAppStore } from '../store/useAppStore';
import type { CanvasExport } from '../../../shared/types';

// TS 5.9 的 lib.dom 已有 FileSystemFileHandle.createWritable，但没有 picker 函数（WICG）
interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}
interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: FilePickerAcceptType[];
}
interface OpenFilePickerOptions {
  multiple?: boolean;
  types?: FilePickerAcceptType[];
}
declare global {
  interface Window {
    showSaveFilePicker(options?: SaveFilePickerOptions): Promise<FileSystemFileHandle>;
    showOpenFilePicker(options?: OpenFilePickerOptions): Promise<FileSystemFileHandle[]>;
  }
}

const PICKER_TYPES: FilePickerAcceptType[] = [
  { description: 'VideoGraph 画布', accept: { 'application/json': ['.videograph', '.cinegraph', '.json'] } },
];

/** 会话内记住文件句柄：Ctrl+S 覆盖同一文件。刷新后丢失，首次保存重新选。 */
let fileHandle: FileSystemFileHandle | null = null;

const suggestedName = () => `cinegraph-${new Date().toISOString().slice(0, 10)}.cinegraph`;

function canvasJson(): string {
  const { nodes, edges, settings } = useAppStore.getState();
  const data: CanvasExport = { version: 1, nodes, edges, settings };
  return JSON.stringify(data, null, 2);
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

async function writeTo(handle: FileSystemFileHandle, text: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

export interface SaveResult {
  name: string;
  mode: 'overwrite' | 'pick' | 'download';
}

/** 保存画布。取消返回 null；无 File System Access API 时回退浏览器下载。 */
export async function saveCanvas(): Promise<SaveResult | null> {
  const text = canvasJson();

  if (typeof window.showSaveFilePicker === 'function') {
    if (fileHandle) {
      try {
        await writeTo(fileHandle, text);
        return { name: fileHandle.name, mode: 'overwrite' };
      } catch (err) {
        if (isAbort(err)) return null;
        fileHandle = null; // 句柄失效（文件被移动/删除/权限变化）→ 本次重新选
      }
    }
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: suggestedName(), types: PICKER_TYPES });
      await writeTo(handle, text);
      fileHandle = handle;
      return { name: handle.name, mode: 'pick' };
    } catch (err) {
      if (isAbort(err)) return null;
      throw err;
    }
  }

  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = suggestedName();
  a.click();
  URL.revokeObjectURL(a.href);
  return { name: a.download, mode: 'download' };
}

export type OpenResult =
  | { kind: 'file'; file: File }
  | { kind: 'cancelled' }
  | { kind: 'unsupported' };

/** 打开画布文件。unsupported 时由调用方走隐藏 input。 */
export async function openCanvasFile(): Promise<OpenResult> {
  if (typeof window.showOpenFilePicker !== 'function') return { kind: 'unsupported' };
  try {
    const [handle] = await window.showOpenFilePicker({ multiple: false, types: PICKER_TYPES });
    const file = await handle.getFile();
    fileHandle = handle; // 打开后 Ctrl+S 直接覆盖该文件
    return { kind: 'file', file };
  } catch (err) {
    if (isAbort(err)) return { kind: 'cancelled' };
    throw err;
  }
}
