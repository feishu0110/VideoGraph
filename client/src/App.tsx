import { useEffect } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useAppStore } from './store/useAppStore';
import { api } from './api/client';
import { resumePolling, startPollWatchdog } from './poll/taskPoller';
import { Toolbar } from './components/Toolbar';
import { SettingsDialog } from './components/SettingsDialog';
import { HelpDialog } from './components/HelpDialog';
import { Toasts } from './components/Toasts';
import { Canvas } from './canvas/Canvas';

export default function App() {
  useEffect(() => {
    api.health()
      .then((h) => useAppStore.getState().setHealth(h))
      .catch(() => useAppStore.getState().pushToast('无法连接本地服务端（/api/health），请确认 npm run dev 已启动', 'error'));
    resumePolling(useAppStore.getState().nodes);
    startPollWatchdog();
    if (!localStorage.getItem('happywan-help-seen')) {
      useAppStore.getState().setHelpOpen(true);
    }
  }, []);

  return (
    <ReactFlowProvider>
      <div className="app">
        <Toolbar />
        <Canvas />
        <SettingsDialog />
        <HelpDialog />
        <Toasts />
      </div>
    </ReactFlowProvider>
  );
}
