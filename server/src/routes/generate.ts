import { Router } from 'express';
import { apiKey, assertAllowedBaseUrl, baseUrl } from '../config.js';
import { dataUri, getAsset } from '../lib/assetStore.js';
import { createTask } from '../lib/dashscope.js';
import { createTask as registerTask } from '../lib/taskRegistry.js';
import { validateGeneration } from '../../../shared/validation.js';
import { DEFAULT_PARAMS } from '../../../shared/types.js';
import type { GenerateRequest, MediaRef, MediaType } from '../../../shared/types.js';

const router = Router();

router.post('/', async (req, res) => {
  if (!apiKey) {
    return res.status(503).json({ code: 'NoApiKey', message: '服务端未配置 DASHSCOPE_API_KEY' });
  }
  const body = (req.body ?? {}) as GenerateRequest;
  const params = { ...DEFAULT_PARAMS, ...(body.parameters ?? {}) };

  let base = baseUrl;
  if (body.baseUrl) {
    try {
      base = assertAllowedBaseUrl(body.baseUrl);
    } catch (e) {
      return res.status(400).json({ code: 'BadBaseUrl', message: (e as Error).message });
    }
  }

  // 先校验原始引用（assetId 形式），再解析 Base64——data: URI 不参与 URL 协议检查
  const errors = validateGeneration({ prompt: body.prompt ?? '', media: body.media ?? [] }, params);
  if (errors.length > 0) {
    return res.status(400).json({ code: 'ValidationError', message: errors.join('；') });
  }

  // assetId → Base64 data URI（仅图片/音频）；url 原样放行（http/https/oss）
  let media: { type: MediaType; url: string }[];
  try {
    media = (body.media ?? []).map((ref: MediaRef) => {
      if ('assetId' in ref) {
        const meta = getAsset(ref.assetId);
        if (!meta) throw new Error(`资产不存在: ${ref.assetId}`);
        if (ref.type === 'reference_video') throw new Error('参考视频不支持本地资产，请用公网 URL');
        if (meta.kind === 'audio' && ref.type !== 'reference_audio') throw new Error(`音频资产不能用作 ${ref.type}`);
        if (meta.kind === 'image' && ref.type === 'reference_audio') throw new Error('图片资产不能用作 reference_audio');
        return { type: ref.type, url: dataUri(ref.assetId) };
      }
      if (!/^(https?:|oss:)/i.test(ref.url)) throw new Error(`素材 URL 协议非法: ${ref.url.slice(0, 60)}`);
      return { type: ref.type, url: ref.url };
    });
  } catch (e) {
    return res.status(400).json({ code: 'BadMedia', message: (e as Error).message });
  }

  const { model, ...parameters } = params;
  const input: Record<string, unknown> = {};
  if (body.prompt?.trim()) input.prompt = body.prompt;
  if (media.length > 0) input.media = media;

  let up;
  try {
    up = await createTask({ model, input, parameters }, base);
  } catch (e) {
    return res.status(502).json({ code: 'NetworkError', message: `上游请求失败: ${(e as Error).message}` });
  }
  if (up.status < 200 || up.status >= 300 || !up.body) {
    return res.status(up.status || 502).json(up.body ?? {
      code: 'BadUpstream',
      message: `上游无 JSON 响应体（HTTP ${up.status}）${up.raw ? `: ${up.raw}` : '（空）'}`,
    });
  }
  const taskId = up.body?.output?.task_id;
  if (!taskId) {
    return res.status(502).json(up.body);
  }

  registerTask({
    taskId,
    createdAt: Date.now(),
    status: up.body.output.task_status ?? 'PENDING',
    params,
    baseUrl: base,
  });
  res.json({ task_id: taskId, request_id: up.body.request_id });
});

export default router;
