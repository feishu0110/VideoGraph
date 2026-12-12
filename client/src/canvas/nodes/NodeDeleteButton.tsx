import { useAppStore } from '../../store/useAppStore';

export function NodeDeleteButton({ id, disabled }: { id: string; disabled?: boolean }) {
  const onNodesChange = useAppStore((s) => s.onNodesChange);
  return (
    <button
      className="nodrag node-delete"
      title={disabled ? '任务进行中，锁定：出结果或失败后才能删除' : '删除节点'}
      disabled={disabled}
      onClick={() => onNodesChange([{ id, type: 'remove' }])}
    >
      ×
    </button>
  );
}
