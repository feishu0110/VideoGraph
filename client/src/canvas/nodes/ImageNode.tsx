import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { ImageData, ImageRole } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { badgeForMaterial } from '../../lib/assembleInput';
import { NodeDeleteButton } from './NodeDeleteButton';

const ROLES: { value: ImageRole; label: string }[] = [
  { value: 'reference_image', label: '参考图' },
  { value: 'first_frame', label: '首帧' },
  { value: 'last_frame', label: '尾帧' },
];

export function ImageNode({ id, data }: NodeProps<Node<ImageData>>) {
  const updateNodeData = useAppStore((s) => s.updateNodeData);
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const badge = badgeForMaterial(id, nodes, edges);

  return (
    <div className="node-card node-image">
      <div className="node-head">
        <span className="node-title">图片</span>
        {badge && <span className="media-badge">{badge}</span>}
        <NodeDeleteButton id={id} />
      </div>
      <div className="image-thumb-wrap">
        <img className="image-thumb" src={data.url} alt={data.name} draggable={false} />
      </div>
      <div className="node-name" title={data.name}>{data.name}</div>
      <div className="node-foot">
        {data.width && data.height ? `${data.width}×${data.height}` : ''}
        <span className="source-tag">{data.source === 'asset' ? '本地' : 'URL·24h'}</span>
      </div>
      <select
        className="nodrag role-select"
        value={data.role}
        onChange={(e) => updateNodeData(id, { role: e.target.value as ImageRole })}
      >
        {ROLES.map((r) => (
          <option key={r.value} value={r.value}>{r.label}</option>
        ))}
      </select>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
