import { useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { api } from '../api/client';
import { ParamsForm } from './ParamsForm';

export function SettingsDialog() {
  const open = useAppStore((s) => s.settingsOpen);
  const setOpen = useAppStore((s) => s.setSettingsOpen);
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const health = useAppStore((s) => s.health);
  const setHealth = useAppStore((s) => s.setHealth);
  const pushToast = useAppStore((s) => s.pushToast);
  const [keyInput, setKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  if (!open) return null;

  const saveKey = async () => {
    setSavingKey(true);
    try {
      const h = await api.setKey(keyInput);
      setHealth(h);
      pushToast(keyInput.trim() ? 'API Key 已保存到服务端' : '已清除保存的 Key，回退环境变量', 'success');
      setKeyInput('');
    } catch (e) {
      pushToast(`保存失败: ${(e as Error).message}`, 'error');
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setOpen(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span>设置</span>
          <button className="node-delete" onClick={() => setOpen(false)}>×</button>
        </div>
        <div className="modal-body">
          <div className="section-title">
            API Key{' '}
            {health?.keyConfigured
              ? <span className="key-status ok">已配置</span>
              : <span className="key-status bad">未配置</span>}
          </div>
          <div className="key-row">
            <input
              className="url-input"
              type="password"
              value={keyInput}
              placeholder={health?.keyConfigured ? '输入新 Key 覆盖；留空保存 = 清除' : '粘贴 API Key（sk-…）'}
              onChange={(e) => setKeyInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void saveKey(); }}
            />
            <button className="link-btn" disabled={savingKey} onClick={() => void saveKey()}>
              {savingKey ? '保存中…' : '保存'}
            </button>
          </div>
          <div className="muted small">Key 只保存在本机服务端（环境变量 DASHSCOPE_API_KEY 或 server/data/config.json），不会回传浏览器。</div>

          <div className="section-title">默认生成参数（只影响新建的生成节点）</div>
          <ParamsForm
            params={settings.defaultParams}
            onChange={(patch) => setSettings({ defaultParams: { ...settings.defaultParams, ...patch } })}
          />
          <div className="section-title">API Base URL 覆盖</div>
          <input
            className="url-input"
            value={settings.baseUrlOverride ?? ''}
            placeholder={health?.baseUrl ?? 'https://cn-beijing.maas.qianwenaiapi.com/api/v1'}
            onChange={(e) => setSettings({ baseUrlOverride: e.target.value.trim() || undefined })}
          />
          <div className="muted small">留空使用服务端配置。仅允许官方白名单域名。</div>
        </div>
        <div className="modal-foot">
          <button className="generate-btn" onClick={() => setOpen(false)}>完成</button>
        </div>
      </div>
    </div>
  );
}
