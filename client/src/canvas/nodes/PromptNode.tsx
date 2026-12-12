import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { PromptData } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { NodeDeleteButton } from './NodeDeleteButton';

export function PromptNode({ id, data }: NodeProps<Node<PromptData>>) {
  const updateNodeData = useAppStore((s) => s.updateNodeData);
  const chars = [...data.text].length;

  return (
    <div className="node-card node-prompt">
      <Handle type="target" position={Position.Left} />
      <div className="node-head">
        <span className="node-title">文本</span>
        <NodeDeleteButton id={id} />
      </div>
      <input
        className="nodrag node-label-input"
        value={data.label ?? ''}
        placeholder="标签（可选）"
        onChange={(e) => updateNodeData(id, { label: e.target.value || undefined })}
      />
      <textarea
        className="nodrag nowheel prompt-textarea"
        value={data.text}
        placeholder="提示词 / 分镜描述…"
        rows={5}
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
      />
      <div className="node-foot">
        <span className={chars > 25000 ? 'char-count over' : 'char-count'}>{chars} 字</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
