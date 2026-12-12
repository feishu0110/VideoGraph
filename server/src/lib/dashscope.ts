import { apiKey } from '../config.js';

export interface UpstreamResult {
  status: number;
  body: any;
  /** 非 JSON 响应时的原文片段（网关错误页等），便于定位 */
  raw?: string;
}

async function call(url: string, init: RequestInit): Promise<UpstreamResult> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* 非 JSON：保留原文片段 */
  }
  return { status: res.status, body, raw: body ? undefined : text.slice(0, 200) };
}

/** 创建异步视频生成任务 */
export function createTask(payload: unknown, base: string): Promise<UpstreamResult> {
  return call(`${base}/services/aigc/video-generation/video-synthesis`, {
    method: 'POST',
    headers: {
      'X-DashScope-Async': 'enable',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
}

/** 查询任务结果 */
export function getTask(taskId: string, base: string): Promise<UpstreamResult> {
  return call(`${base}/tasks/${encodeURIComponent(taskId)}`, { method: 'GET' });
}
