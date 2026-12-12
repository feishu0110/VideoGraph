import { useAppStore } from '../../store/useAppStore';

export function NodeDeleteButton({ id }: { id: string }) {
  const onNodesChange = useAppStore((s) => s.onNodesChange);
  return (
    <button
      className="nodrag node-delete"
      title="删除节点"
      onClick={() => onNodesChange([{ id, type: 'remove' }])}
    >
      ×
    </button>
  );
}
