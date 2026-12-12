import type {
  AssetMeta,
  GenerateRequest,
  GenerateResponse,
  Health,
  TaskPollResponse,
  TaskRecord,
} from '../../../shared/types';

export class ApiError extends Error {
  code?: string;
  status: number;
  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.code, body?.message ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/**
 * 所有请求都带超时。没有超时时，一个挂住的请求会让轮询链永远停在这一跳，
 * 节点卡在「生成中」，即使上游早已 SUCCEEDED。
 */
async function req(url: string, init: RequestInit = {}, ms = 30000): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (name === 'TimeoutError' || name === 'AbortError') {
      throw new ApiError(0, 'Timeout', `请求超时（${Math.round(ms / 1000)} 秒）：${url}`);
    }
    throw new ApiError(0, 'NetworkError', `请求失败：${(e as Error).message}`);
  }
}

export const api = {
  health: () => req('/api/health', {}, 10000).then((r) => json<Health>(r)),

  setKey: (key: string) =>
    req('/api/config/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    }, 15000).then((r) => json<Health>(r)),

  upload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return req('/api/assets', { method: 'POST', body: fd }, 180000).then((r) => json<AssetMeta>(r));
  },

  generate: (body: GenerateRequest) =>
    req('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 90000).then((r) => json<GenerateResponse>(r)),

  task: (id: string) =>
    req(`/api/tasks/${encodeURIComponent(id)}`, {}, 25000).then((r) => json<TaskPollResponse>(r)),

  /** 本机登记过的任务（不请求上游），用于恢复误删的生成节点 */
  tasks: () => req('/api/tasks', {}, 15000).then((r) => json<TaskRecord[]>(r)),
};
