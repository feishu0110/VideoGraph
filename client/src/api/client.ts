import type {
  AssetMeta,
  GenerateRequest,
  GenerateResponse,
  Health,
  TaskPollResponse,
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

export const api = {
  health: () => fetch('/api/health').then((r) => json<Health>(r)),

  setKey: (key: string) =>
    fetch('/api/config/key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    }).then((r) => json<Health>(r)),

  upload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch('/api/assets', { method: 'POST', body: fd }).then((r) => json<AssetMeta>(r));
  },

  generate: (req: GenerateRequest) =>
    fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    }).then((r) => json<GenerateResponse>(r)),

  task: (id: string) => fetch(`/api/tasks/${encodeURIComponent(id)}`).then((r) => json<TaskPollResponse>(r)),
};
