import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { AudioData } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { badgeForMaterial } from '../../lib/assembleInput';
import { NodeDeleteButton } from './NodeDeleteButton';

export function AudioNode({ id, data }: NodeProps<Node<AudioData>>) {
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const badge = badgeForMaterial(id, nodes, edges);

  return (
    <div className="node-card node-audio">
      <div className="node-head">
        <span className="node-title">音频</span>
        {badge && <span className="media-badge">{badge}</span>}
        <NodeDeleteButton id={id} />
      </div>
      <div className="node-name" title={data.name}>{data.name}</div>
      <audio className="nodrag nowheel audio-player" controls preload="metadata" src={data.url} />
      <div className="node-foot">
        {data.durationSec != null ? `${data.durationSec.toFixed(1)}s` : '时长未知'}
        <span className="source-tag">本地</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
