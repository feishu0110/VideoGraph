import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { useAppStore, type AppEdge } from '../../store/useAppStore';

/** 画布连线：加宽点击热区，选中后中点出现 × 删除按钮（键盘 Delete 同样可删） */
export function FlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  selected,
  markerEnd,
}: EdgeProps<AppEdge>) {
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 8,
  });

  const remove = () => useAppStore.getState().onEdgesChange([{ id, type: 'remove' }]);

  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} interactionWidth={26} />
      {selected && (
        <EdgeLabelRenderer>
          <button
            className="edge-delete nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            title="删除这条连线（也可按 Delete / Backspace）"
            onClick={(e) => {
              e.stopPropagation();
              remove();
            }}
          >
            ×
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
