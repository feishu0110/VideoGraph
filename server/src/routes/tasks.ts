import { Router } from 'express';
import { baseUrl } from '../config.js';
import { getTask } from '../lib/dashscope.js';
import { getTaskRecord, listTaskRecords, updateTask } from '../lib/taskRegistry.js';
import { archiveResult } from '../lib/archiver.js';
import type { TaskRecord, TaskStatus } from '../../../shared/types.js';

const router = Router();

// 只读本机登记簿，不请求上游：画布上误删的生成节点靠这份列表找回
router.get('/', (_req, res) => {
  res.json(listTaskRecords());
});

router.get('/:id', async (req, res) => {
  const id = req.params.id;
  const rec = getTaskRecord(id);
  const base = rec?.baseUrl ?? baseUrl;

  let up;
  try {
    up = await getTask(id, base);
  } catch (e) {
    return res.status(502).json({ code: 'NetworkError', message: `上游请求失败: ${(e as Error).message}` });
  }
  if (up.status < 200 || up.status >= 300 || !up.body) {
    return res.status(up.status || 502).json(up.body ?? {
      code: 'BadUpstream',
      message: `上游无 JSON 响应体（HTTP ${up.status}）${up.raw ? `: ${up.raw}` : '（空）'}`,
    });
  }

  const out = up.body.output ?? {};
  const status = out.task_status as TaskStatus | undefined;
  if (rec && status) {
    const patch: Partial<TaskRecord> = { status };
    if (status === 'SUCCEEDED') {
      if (out.video_url) patch.videoUrl = out.video_url;
      if (out.last_frame_url) patch.lastFrameUrl = out.last_frame_url;
    }
    updateTask(id, patch);
    if (status === 'SUCCEEDED') archiveResult(id);
  }

  const cur = getTaskRecord(id);
  res.json({
    ...up.body,
    localVideoUrl: cur?.localVideoUrl,
    lastFrameAssetId: cur?.lastFrameAssetId,
  });
});

export default router;
