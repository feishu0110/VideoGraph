import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { ScriptRootData } from '../../../../shared/types';
import { NodeDeleteButton } from './NodeDeleteButton';

export function ScriptRootNode({ id, data }: NodeProps<Node<ScriptRootData>>) {
  return (
    <div className="node-card node-script-root">
      <div className="node-head">
        <span className="node-title">剧本</span>
        <NodeDeleteButton id={id} />
      </div>
      <div className="script-file-name" title={data.fileName}>{data.fileName}</div>
      <div className="node-foot">{data.sceneCount} 个分镜</div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
