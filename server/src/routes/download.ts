import { Router } from 'express';
import { Readable } from 'node:stream';
import { isAllowedDownloadUrl } from '../config.js';
import { isKnownResultUrl } from '../lib/taskRegistry.js';

const router = Router();

// 仅放行本服务登记过的结果 URL 或白名单 OSS 后缀，防 SSRF
router.get('/', async (req, res) => {
  const url = String(req.query.url ?? '');
  if (!url) return res.status(400).json({ code: 'BadRequest', message: '缺少 url 参数' });
  if (!isKnownResultUrl(url) && !isAllowedDownloadUrl(url)) {
    return res.status(403).json({ code: 'ForbiddenUrl', message: 'URL 不在下载白名单' });
  }
  let up;
  try {
    up = await fetch(url);
  } catch (e) {
    return res.status(502).json({ code: 'NetworkError', message: (e as Error).message });
  }
  if (!up.ok || !up.body) {
    return res.status(502).json({ code: 'DownloadFailed', message: `上游 HTTP ${up.status}（链接可能已过期，24 小时有效）` });
  }
  const name = new URL(url).pathname.split('/').pop() || 'video.mp4';
  res.setHeader('Content-Type', up.headers.get('content-type') ?? 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(name)}"`);
  Readable.fromWeb(up.body as any).pipe(res);
});

export default router;
