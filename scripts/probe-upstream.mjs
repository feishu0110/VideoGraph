// 诊断：直接打上游 createTask，打印原始 status/content-type/body 片段（不打印密钥）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

let apiKey = process.env.DASHSCOPE_API_KEY ?? '';
try {
  const saved = JSON.parse(fs.readFileSync(path.join(root, 'server/data/config.json'), 'utf8'));
  if (saved.apiKey) apiKey = saved.apiKey;
} catch {}
if (!apiKey) { console.log('NO KEY'); process.exit(1); }

const base = (process.argv[2] ?? process.env.DASHSCOPE_BASE_URL ?? 'https://cn-beijing.maas.qianwenaiapi.com/api/v1').replace(/\/+$/, '');
const payload = {
  model: 'happywan-prime',
  input: { prompt: '霓虹闪烁的未来城市雨夜，一个穿黑风衣的侦探走过。A cyberpunk detective, male, 40s, cybernetic eye.' },
  parameters: {
    reference_task_type: 'auto',
    resolution: '1080P',
    ratio: 'adaptive',
    duration: -1,
    audio: true,
    return_last_frame: false,
    output_format: 'mp4',
    watermark: false,
  },
};

const url = `${base}/services/aigc/video-generation/video-synthesis`;
console.log('URL:', url);
const res = await fetch(url, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${apiKey}`,
    'X-DashScope-Async': 'enable',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payload),
});
const text = await res.text();
console.log('STATUS:', res.status);
console.log('CONTENT-TYPE:', res.headers.get('content-type'));
console.log('BODY (first 800 chars):');
console.log(text.slice(0, 800));
