import { useAppStore } from '../store/useAppStore';
import type { CanvasExport } from '../../../shared/types';

// TS 5.9 的 lib.dom 已有 FileSystemFileHandle.createWritable，但没有 picker 函数与句柄权限方法（WICG）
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
  interface FileSystemHandlePermissionDescriptor {
    mode?: 'read' | 'readwrite';
  }
  interface FileSystemHandle {
    queryPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
    requestPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
  }
}

const PICKER_TYPES: FilePickerAcceptType[] = [
  { description: 'VideoGraph 画布', accept: { 'application/json': ['.videograph', '.cinegraph', '.json'] } },
];

/** 记住的文件句柄：Ctrl+S 覆盖同一文件。同时写进 IndexedDB，刷新页面后仍然记得。 */
let fileHandle: FileSystemFileHandle | null = null;

/** 上次落盘时的画布内容快照：判断「保存后是否又改过」。随句柄一起存 IndexedDB。 */
let savedSnapshot: string | null = null;

const suggestedName = () => `videograph-${new Date().toISOString().slice(0, 10)}.videograph`;

// ---------- IndexedDB：句柄可结构化克隆，localStorage 存不了 ----------
const DB_NAME = 'videograph-fs';
const DB_STORE = 'handles';
const DB_KEY = 'canvas';

interface StoredTarget {
  handle: FileSystemFileHandle | null;
  snapshot: string | null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

/** 落盘记忆。失败（隐私模式 / 不支持）就退回只记本次会话，不影响保存本身。 */
async function writeTarget(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  // 执行时取最新状态：打开画布会连续触发两次写入，后一次必须覆盖前一次
  const record: StoredTarget = { handle: fileHandle, snapshot: savedSnapshot };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(record, DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* 忽略：仅本次会话记忆 */
  }
}

// 串行写入：句柄与基线快照同一条记录，避免并发事务把旧快照写在后面
let persistChain: Promise<void> = Promise.resolve();
function persistTarget(): void {
  persistChain = persistChain.then(writeTarget, writeTarget);
}

async function readTarget(): Promise<StoredTarget | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    const record = await new Promise<StoredTarget | null>((resolve, reject) => {
      const req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(DB_KEY);
      req.onsuccess = () => resolve((req.result as StoredTarget | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

function setHandle(handle: FileSystemFileHandle | null): void {
  fileHandle = handle;
  useAppStore.setState({ saveTargetName: handle?.name ?? null });
  persistTarget();
}

/** App 挂载时调用：取回上次的保存目标，刷新后 Ctrl+S 不再让用户选路径。 */
export async function initFileHandle(): Promise<void> {
  if (fileHandle) return; // 初始化完成前用户已保存过：以本次会话为准
  await persistChain; // 等在途写入落定，别读到旧记录
  const record = await readTarget();
  if (!record?.handle || fileHandle) return;
  fileHandle = record.handle;
  savedSnapshot = record.snapshot;
  useAppStore.setState({ saveTargetName: record.handle.name });
}

/** 新建画布时调用：忘掉保存目标（含 IndexedDB），下次 Ctrl+S 重新选文件，不会覆盖旧画布。 */
export function resetFileHandle(): void {
  savedSnapshot = null;
  setHandle(null);
}

/** 打开画布 / 新建后调用：把当前内容记为已保存基线。 */
export function markCanvasSaved(): void {
  savedSnapshot = dirtyJson();
  persistTarget();
}

/** 空画布不算脏；其余与上次落盘基线比较（忽略 UI 态与任务运行时字段）。 */
export function isCanvasDirty(): boolean {
  const { nodes, edges } = useAppStore.getState();
  if (nodes.length === 0 && edges.length === 0) return false;
  return savedSnapshot !== dirtyJson();
}

// 选中/拖拽/测量等 UI 态：点按钮、点画布都会变，不算用户改动
const VOLATILE_NODE_KEYS = ['selected', 'dragging', 'measured', 'positionAbsolute', 'width', 'height', 'resizing'];
// 任务运行时结果：保存后轮询/探测异步写入，不算用户改动（仍会进导出文件）
const RUNTIME_GEN_KEYS = ['status', 'error', 'videoUrl', 'localVideoUrl', 'lastFrameUrl', 'lastFrameAssetId', 'usage'];

function dirtyJson(): string {
  const { nodes, edges, settings } = useAppStore.getState();
  const slim = nodes.map((n) => {
    const rest: Record<string, unknown> = { ...n };
    for (const k of VOLATILE_NODE_KEYS) delete rest[k];
    const data: Record<string, unknown> = { ...n.data };
    if (n.data.kind === 'generation') for (const k of RUNTIME_GEN_KEYS) delete data[k];
    if (n.data.kind === 'videoUrl') delete data.durationSec; // blur 异步探测写入
    rest.data = data;
    return rest;
  });
  const slimEdges = edges.map((e) => {
    const rest: Record<string, unknown> = { ...e };
    delete rest.selected;
    return rest;
  });
  return JSON.stringify({ version: 1, nodes: slim, edges: slimEdges, settings });
}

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

/**
 * 刷新后句柄的写权限会回到 prompt：必须在用户手势（点保存 / Ctrl+S）内申请。
 * 老浏览器没有这两个方法时直接尝试写，失败再走选文件。
 */
async function ensureWritePermission(handle: FileSystemFileHandle): Promise<boolean> {
  if (typeof handle.queryPermission !== 'function') return true;
  const opts: FileSystemHandlePermissionDescriptor = { mode: 'readwrite' };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  if (typeof handle.requestPermission !== 'function') return false;
  return (await handle.requestPermission(opts)) === 'granted';
}

export interface SaveResult {
  name: string;
  mode: 'overwrite' | 'pick' | 'download';
}

/** 保存到记住的文件；没有记住的文件才让用户选。取消返回 null；无 API 时回退下载。 */
export async function saveCanvas(): Promise<SaveResult | null> {
  return save(false);
}

/** 另存为：总是弹选文件对话框，成功后把新文件记为保存目标。 */
export async function saveCanvasAs(): Promise<SaveResult | null> {
  return save(true);
}

async function save(forcePick: boolean): Promise<SaveResult | null> {
  // 刷新后立刻按 Ctrl+S：句柄可能还在从 IndexedDB 取回的路上。
  // 不等就会误判「没保存过」而弹选文件，点按钮时却已初始化完直接覆盖 —— 两条路必须一致。
  if (!forcePick && !fileHandle) await initFileHandle();
  const text = canvasJson();
  const baseline = dirtyJson(); // 写盘前的基线：选文件期间的新改动仍算未保存

  if (typeof window.showSaveFilePicker === 'function') {
    if (!forcePick && fileHandle) {
      let allowed = false;
      try {
        allowed = await ensureWritePermission(fileHandle);
      } catch {
        allowed = false;
      }
      if (allowed) {
        try {
          await writeTo(fileHandle, text);
          savedSnapshot = baseline;
          persistTarget();
          return { name: fileHandle.name, mode: 'overwrite' };
        } catch (err) {
          if (isAbort(err)) return null;
          setHandle(null); // 句柄失效（文件被移动/删除/权限变化）→ 本次重新选
        }
      }
      // 权限被拒：不清句柄，下面重新选文件；取消则保留原目标，下次再问权限
    }
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileHandle?.name ?? suggestedName(),
        types: PICKER_TYPES,
      });
      await writeTo(handle, text);
      savedSnapshot = baseline;
      setHandle(handle);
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
  savedSnapshot = baseline;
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
    setHandle(handle); // 打开后 Ctrl+S 直接覆盖该文件，刷新也记得
    return { kind: 'file', file };
  } catch (err) {
    if (isAbort(err)) return { kind: 'cancelled' };
    throw err;
  }
}
