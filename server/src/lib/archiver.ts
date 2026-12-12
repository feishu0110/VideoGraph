import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { resultsDir } from '../config.js';
import { getTaskRecord, updateTask } from './taskRegistry.js';
import { registerFromBuffer } from './assetStore.js';
import type { TaskRecord } from '../../../shared/types.js';

/**
 * SUCCEEDED 后自动归档：结果视频 + 尾帧落本地盘。
 * 上游 URL 仅 24h 有效；归档后画布永久可播放，尾帧可作 asset 续写。
 * 异步执行，不阻塞轮询响应；失败仅标记 archiveState。
 */
export function archiveResult(taskId: string): void {
  const rec = getTaskRecord(taskId);
  if (!rec || !rec.videoUrl) return;
  if (rec.archiveState === 'pending' || rec.archiveState === 'done') return;
  updateTask(taskId, { archiveState: 'pending' });

  void (async () => {
    try {
      fs.mkdirSync(resultsDir, { recursive: true });
      const ext = rec.params.output_format === 'mov' ? 'mov' : 'mp4';
      const file = `${taskId}.${ext}`;
      const res = await fetch(rec.videoUrl!);
      if (!res.ok || !res.body) throw new Error(`视频下载 HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body as any), fs.createWriteStream(path.join(resultsDir, file)));

      const patch: Partial<TaskRecord> = { localVideoUrl: `/api/results/${file}` };
      if (rec.lastFrameUrl) {
        try {
          const fr = await fetch(rec.lastFrameUrl);
          if (fr.ok) {
            const buf = Buffer.from(await fr.arrayBuffer());
            const meta = registerFromBuffer(buf, 'image/jpeg', `${taskId}-lastframe.jpg`);
            patch.lastFrameAssetId = meta.id;
          }
        } catch {
          // 尾帧归档失败不阻塞视频归档
        }
      }
      updateTask(taskId, { ...patch, archiveState: 'done' });
      console.log(`[archive] ${taskId} 已落盘 ${file}`);
    } catch (e) {
      updateTask(taskId, { archiveState: 'failed' });
      console.error(`[archive] ${taskId} 失败:`, (e as Error).message);
    }
  })();
}
