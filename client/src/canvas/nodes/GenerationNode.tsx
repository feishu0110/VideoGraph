import { useEffect, useMemo, useState } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { GenerationData, GenParams } from '../../../../shared/types';
import { STATUS_LABEL } from '../../lib/taskStatus';
import { validateGeneration } from '../../../../shared/validation';
import { useAppStore } from '../../store/useAppStore';
import { assembleInput } from '../../lib/assembleInput';
import { api, ApiError } from '../../api/client';
import { startPolling } from '../../poll/taskPoller';
import { branchContinue, branchEditExtend } from '../../lib/branch';
import { ParamsForm } from '../../components/ParamsForm';
import { NodeDeleteButton } from './NodeDeleteButton';


function useElapsed(submittedAt: number | undefined, running: boolean): string {
  const [, force] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (!submittedAt || !running) return '';
  const sec = Math.max(0, Math.floor((Date.now() - submittedAt) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function GenerationNode({ id, data }: NodeProps<Node<GenerationData>>) {
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const health = useAppStore((s) => s.health);
  const updateNodeData = useAppStore((s) => s.updateNodeData);
  const pushToast = useAppStore((s) => s.pushToast);
  const setGenBusy = useAppStore((s) => s.setGenBusy);
  const [videoExpired, setVideoExpired] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const assembled = useMemo(() => assembleInput(id, nodes, edges), [id, nodes, edges]);
  const errors = useMemo(
    () => validateGeneration({ prompt: assembled.prompt, media: assembled.media }, data.params),
    [assembled, data.params],
  );

  const running = data.status === 'PENDING' || data.status === 'RUNNING';
  const elapsed = useElapsed(data.submittedAt, running);
  const playUrl = data.localVideoUrl ?? data.videoUrl;
  const downloadUrl = data.localVideoUrl ?? (data.videoUrl ? `/api/download?url=${encodeURIComponent(data.videoUrl)}` : null);

  const onGenerate = async () => {
    if (errors.length || running || submitting) return;
    const { settings } = useAppStore.getState();
    setSubmitting(true);
    setGenBusy(id, true);
    setVideoExpired(false);
    updateNodeData(id, {
      taskId: undefined,
      status: undefined,
      error: undefined,
      videoUrl: undefined,
      lastFrameUrl: undefined,
      localVideoUrl: undefined,
      lastFrameAssetId: undefined,
      usage: undefined,
    }, false); // 任务生命周期不进撤销栈：撤销不该抹掉 taskId
    try {
      const res = await api.generate({
        prompt: assembled.prompt || undefined,
        media: assembled.media,
        parameters: data.params,
        baseUrl: settings.baseUrlOverride || undefined,
      });
      updateNodeData(id, { taskId: res.task_id, status: 'PENDING', submittedAt: Date.now() }, false);
      startPolling(res.task_id);
      pushToast(`任务已提交：${res.task_id.slice(0, 8)}…`, 'success');
    } catch (e) {
      const err = e as ApiError;
      updateNodeData(id, { error: { code: err.code, message: err.message } }, false);
    } finally {
      setSubmitting(false);
      setGenBusy(id, false);
    }
  };

  const setParams = (patch: Partial<GenParams>) =>
    updateNodeData(id, { params: { ...data.params, ...patch } });

  return (
    <div className="node-card node-generation">
      <Handle type="target" position={Position.Left} />
      <div className="node-head">
        <span className="node-title">视频生成</span>
        {data.status && (
          <span className={`status-badge status-${data.status.toLowerCase()}`}>
            {STATUS_LABEL[data.status]}
            {running && elapsed ? ` ${elapsed}` : ''}
          </span>
        )}
        <NodeDeleteButton id={id} disabled={running || submitting} />
      </div>

      <div className="assembled-preview nodrag nowheel">
        {assembled.items.length === 0 && !assembled.prompt ? (
          <div className="muted">连线素材 / 文本节点到此处</div>
        ) : (
          <>
            {assembled.items.map((it) => (
              <div key={it.nodeId} className="assembled-item">
                <span className="media-badge">{it.badge}</span>
                <span className="assembled-label" title={it.label}>{it.label}</span>
              </div>
            ))}
            {assembled.prompt && (
              <div className="assembled-prompt" title={assembled.prompt}>
                {assembled.prompt.slice(0, 80)}{assembled.prompt.length > 80 ? '…' : ''}
                <span className="char-count">{assembled.promptChars} 字</span>
              </div>
            )}
          </>
        )}
      </div>

      <ParamsForm params={data.params} onChange={setParams} disabled={running || submitting} />

      {errors.length > 0 && (
        <ul className="validation-errors">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}

      <button
        className="nodrag generate-btn"
        disabled={errors.length > 0 || running || submitting || !health?.keyConfigured}
        title={!health?.keyConfigured ? '服务端未配置 DASHSCOPE_API_KEY' : undefined}
        onClick={onGenerate}
      >
        {submitting ? '提交中…' : running ? '生成中…' : data.taskId ? '重新生成' : '生成视频'}
      </button>

      {data.error && (
        <div className="error-banner">
          {data.error.code && <span className="error-code">{data.error.code}</span>}
          {data.error.message}
        </div>
      )}

      {playUrl && (
        <div className="result-area">
          <video
            className="nodrag nowheel result-video"
            controls
            preload="metadata"
            src={playUrl}
            onError={() => { if (!data.localVideoUrl) setVideoExpired(true); }}
          />
          {videoExpired && (
            <div className="error-banner">结果 URL 已过期（24 小时）且本地归档未完成</div>
          )}
          <div className="result-actions nodrag">
            {downloadUrl && (
              <a className="link-btn" href={downloadUrl} download>下载视频</a>
            )}
            <button className="link-btn" onClick={() => branchContinue(id)}>续写下一段</button>
            <button className="link-btn" onClick={() => branchEditExtend(id, 'edit')}>编辑</button>
            <button className="link-btn" onClick={() => branchEditExtend(id, 'extend')}>扩展</button>
          </div>
          {data.lastFrameAssetId && <div className="muted small">尾帧已归档，可续写</div>}
        </div>
      )}

      {data.taskId && <div className="task-id muted small" title={data.taskId}>任务 {data.taskId.slice(0, 12)}…</div>}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
