import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 根目录 .env；已存在的环境变量优先（dotenv 不覆盖）
dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

export let apiKey = process.env.DASHSCOPE_API_KEY ?? '';
export const baseUrl = (process.env.DASHSCOPE_BASE_URL ?? 'https://cn-beijing.maas.qianwenaiapi.com/api/v1').replace(/\/+$/, '');
export const port = Number(process.env.PORT ?? 8787);

export const dataDir = path.resolve(__dirname, '../data');
export const assetsDir = path.join(dataDir, 'assets');
export const resultsDir = path.join(dataDir, 'results');

// UI 保存的密钥优先于环境变量；明文落盘，服务仅绑 127.0.0.1
const keyFile = path.join(dataDir, 'config.json');
try {
  const saved = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as { apiKey?: string };
  if (saved.apiKey) apiKey = saved.apiKey;
} catch {
  /* 无已保存配置 */
}

/** 保存密钥；空串 = 清除已保存值，回退环境变量。永不回传密钥本体。 */
export function setApiKey(key: string): void {
  const trimmed = key.trim();
  apiKey = trimmed || (process.env.DASHSCOPE_API_KEY ?? '');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(keyFile, JSON.stringify({ apiKey: trimmed || undefined }, null, 2));
}

/** baseUrl 覆盖白名单（防密钥外泄到任意主机）：精确或子域匹配 */
const ALLOWED_API_HOSTS = ['maas.qianwenaiapi.com', 'maas.aliyuncs.com', 'dashscope.aliyuncs.com'];
/** 下载代理白名单后缀（结果 OSS 主机） */
const ALLOWED_DOWNLOAD_SUFFIXES = ['.aliyuncs.com', '.qianwenaiapi.com'];

function hostMatches(hostname: string, allowed: string): boolean {
  return hostname === allowed || hostname.endsWith('.' + allowed);
}

/** 校验 baseUrl（必须 https 且 host 在白名单）。返回规范化 URL 或抛错。 */
export function assertAllowedBaseUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error(`baseUrl 不是合法 URL: ${raw}`);
  }
  if (u.protocol !== 'https:') throw new Error('baseUrl 必须为 https');
  // 本服务走 DashScope 原生协议；/apps/anthropic 等协议入口拼上视频路由只会 404
  if (!/\/api\/v1$/.test(u.pathname)) throw new Error(`baseUrl 路径必须以 /api/v1 结尾（DashScope 原生协议）: ${u.pathname}`);
  if (!ALLOWED_API_HOSTS.some((h) => hostMatches(u.hostname, h))) {
    throw new Error(`baseUrl 主机不在白名单: ${u.hostname}`);
  }
  return raw.replace(/\/+$/, '');
}

export function isAllowedDownloadUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return ALLOWED_DOWNLOAD_SUFFIXES.some((s) => u.hostname.endsWith(s));
  } catch {
    return false;
  }
}
