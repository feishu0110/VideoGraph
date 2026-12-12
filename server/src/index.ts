import fs from 'node:fs';
import express from 'express';
import { port, resultsDir } from './config.js';
import { initAssetStore } from './lib/assetStore.js';
import { initTaskRegistry } from './lib/taskRegistry.js';
import health from './routes/health.js';
import configRoute from './routes/config.js';
import assets from './routes/assets.js';
import generate from './routes/generate.js';
import tasks from './routes/tasks.js';
import download from './routes/download.js';

initTaskRegistry();
initAssetStore();
fs.mkdirSync(resultsDir, { recursive: true });

const app = express();
app.use(express.json({ limit: '2mb' }));

app.use('/api/health', health);
app.use('/api/config', configRoute);
app.use('/api/assets', assets);
app.use('/api/generate', generate);
app.use('/api/tasks', tasks);
app.use('/api/download', download);
app.use('/api/results', express.static(resultsDir));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[server]', err);
  res.status(500).json({ code: 'InternalError', message: err?.message ?? '未知错误' });
});

// 仅绑本机回环：服务端持有 API Key，不暴露局域网
app.listen(port, '127.0.0.1', () => {
  console.log(`[server] http://127.0.0.1:${port}`);
});
