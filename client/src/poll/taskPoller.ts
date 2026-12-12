import { api, ApiError } from '../api/client';
import { useAppStore, type AppNode } from '../store/useAppStore';
import { isTerminal } from '../../../shared/types';

const POLL_MS = 15000; // 官方建议 15s
const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** 中央轮询器：每任务一条 setTimeout 链，终态即停。刷新后由 resumePolling 恢复。 */
export function startPolling(taskId: string): void {
  if (timers.has(taskId)) return;

  const tick = async () => {
    timers.delete(taskId);
    try {
      const r = await api.task(taskId);
      const out = r.output ?? {};
      const status = out.task_status;
      const { nodes, updateNodeData } = useAppStore.getState();
      for (const n of nodes) {
        if (n.data.kind !== 'generation' || n.data.taskId !== taskId) continue;
        const patch: Record<string, unknown> = { status };
        if (out.video_url) patch.videoUrl = out.video_url;
        if (out.last_frame_url) patch.lastFrameUrl = out.last_frame_url;
        if (r.localVideoUrl) patch.localVideoUrl = r.localVideoUrl;
        if (r.lastFrameAssetId) patch.lastFrameAssetId = r.lastFrameAssetId;
        if (r.usage) patch.usage = r.usage;
        if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN' || out.code || r.code) {
          patch.error = {
            code: out.code ?? r.code,
            message: out.message ?? r.message ?? `任务状态：${status ?? '未知'}`,
          };
        } else {
          patch.error = undefined;
        }
        updateNodeData(n.id, patch);
      }
      if (!isTerminal(status)) {
        timers.set(taskId, setTimeout(tick, POLL_MS));
      }
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 404) {
        const { nodes, updateNodeData } = useAppStore.getState();
        for (const n of nodes) {
          if (n.data.kind === 'generation' && n.data.taskId === taskId) {
            updateNodeData(n.id, {
              status: 'UNKNOWN',
              error: { code: 'TaskNotFound', message: '任务不存在或已过期（24 小时）' },
            });
          }
        }
        return;
      }
      // 网络抖动：继续轮询
      timers.set(taskId, setTimeout(tick, POLL_MS));
    }
  };

  timers.set(taskId, setTimeout(tick, 0));
}

export function stopPolling(taskId: string): void {
  const t = timers.get(taskId);
  if (t) clearTimeout(t);
  timers.delete(taskId);
}

/** App 挂载 / 打开画布后：恢复所有非终态任务的轮询 */
export function resumePolling(nodes: AppNode[]): void {
  const seen = new Set<string>();
  for (const n of nodes) {
    if (n.data.kind === 'generation' && n.data.taskId && !isTerminal(n.data.status) && !seen.has(n.data.taskId)) {
      seen.add(n.data.taskId);
      startPolling(n.data.taskId);
    }
  }
}
