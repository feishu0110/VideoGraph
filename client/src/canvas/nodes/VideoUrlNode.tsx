import { useState } from 'react';
import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { VideoUrlData } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { badgeForMaterial } from '../../lib/assembleInput';
import { probeDuration } from '../../lib/mediaProbe';
import { NodeDeleteButton } from './NodeDeleteButton';

export function VideoUrlNode({ id, data }: NodeProps<Node<VideoUrlData>>) {
  const updateNodeData = useAppStore((s) => s.updateNodeData);
  const pushToast = useAppStore((s) => s.pushToast);
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const badge = badgeForMaterial(id, nodes, edges);
  const [preview, setPreview] = useState(false);

  const onBlur = async () => {
    const url = data.url.trim();
    if (!url) return;
    const dur = await probeDuration(url, 'video');
    if (dur != null) {
      updateNodeData(id, { durationSec: dur });
      if (dur > 45) pushToast(`视频时长 ${dur.toFixed(1)}s 超过 45s 上限`, 'error');
    }
  };

  return (
    <div className="node-card node-video-url">
      <div className="node-head">
        <span className="node-title">视频 URL</span>
        {badge && <span className="media-badge">{badge}</span>}
        <NodeDeleteButton id={id} />
      </div>
      <input
        className="nodrag url-input"
        value={data.url}
        placeholder="https://…（API 不支持本地视频上传）"
        onChange={(e) => updateNodeData(id, { url: e.target.value })}
        onBlur={onBlur}
      />
      {data.sourceTaskId && (
        <div className="node-foot">来源任务 {data.sourceTaskId.slice(0, 8)}…（24h 有效）</div>
      )}
      {data.url.trim() && (
        <>
          <button className="nodrag link-btn" onClick={() => setPreview((p) => !p)}>
            {preview ? '收起预览' : '预览'}
          </button>
          {preview && (
            <video className="nodrag nowheel video-preview" controls preload="metadata" src={data.url.trim()} />
          )}
        </>
      )}
      <div className="node-foot">
        {data.durationSec != null ? `${data.durationSec.toFixed(1)}s` : ''}
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
