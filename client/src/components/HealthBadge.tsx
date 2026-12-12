import { useAppStore } from '../store/useAppStore';

export function HealthBadge() {
  const health = useAppStore((s) => s.health);
  if (!health) return <span className="health-badge health-unknown" title="正在检查服务端…">连接中…</span>;
  return (
    <span
      className={`health-badge ${health.keyConfigured ? 'health-ok' : 'health-bad'}`}
      title={health.baseUrl}
    >
      {health.keyConfigured ? '密钥就绪' : '未配置 API Key'}
    </span>
  );
}
