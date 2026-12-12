// 共享校验：客户端提交前内联报错，服务端 /api/generate 复跑。纯函数，无依赖。
import type { GenParams, MediaRef, MediaType } from './types';

export const PROMPT_MAX = 25000;

export const MEDIA_LIMITS: Record<MediaType, number> = {
  first_frame: 1,
  last_frame: 1,
  reference_image: 50,
  reference_video: 10,
  reference_audio: 10,
};

export const MEDIA_LABELS: Record<MediaType, string> = {
  first_frame: '首帧',
  last_frame: '尾帧',
  reference_image: '参考图',
  reference_video: '参考视频',
  reference_audio: '参考音频',
};

// 上游硬约束：InvalidParameter "First/last frames cannot be combined with reference media"
const REF_TYPES: MediaType[] = ['reference_image', 'reference_video', 'reference_audio'];
const FRAME_TYPES: MediaType[] = ['first_frame', 'last_frame'];

export interface AssembledInput {
  prompt: string;
  media: MediaRef[];
}

/** 返回错误消息数组；空数组 = 通过。 */
export function validateGeneration(input: AssembledInput, params: GenParams): string[] {
  const errors: string[] = [];
  const promptLen = [...(input.prompt ?? '')].length;
  if (promptLen > PROMPT_MAX) {
    errors.push(`提示词超长：${promptLen}/${PROMPT_MAX} 字符`);
  }
  if (!input.prompt?.trim() && input.media.length === 0) {
    errors.push('至少连接一个文本节点或素材节点');
  }

  const counts = {} as Record<MediaType, number>;
  for (const m of input.media) counts[m.type] = (counts[m.type] ?? 0) + 1;
  for (const [type, limit] of Object.entries(MEDIA_LIMITS) as [MediaType, number][]) {
    if ((counts[type] ?? 0) > limit) {
      errors.push(`${MEDIA_LABELS[type]}数量超限：${counts[type]}/${limit}`);
    }
  }

  const hasFrame = FRAME_TYPES.some((t) => (counts[t] ?? 0) > 0);
  const hasRef = REF_TYPES.some((t) => (counts[t] ?? 0) > 0);
  if (hasFrame && hasRef) {
    errors.push('首帧/尾帧与参考素材（图/视频/音频）互斥，不能同时连接');
  }

  for (const m of input.media) {
    if (m.type === 'reference_video' && 'assetId' in m) {
      errors.push('参考视频不支持本地上传，请使用公网 URL（或上游生成结果）');
    }
    if ('url' in m && !/^(https?:|oss:)/i.test(m.url)) {
      errors.push(`素材 URL 协议非法：${m.url.slice(0, 60)}`);
    }
  }

  if (params.duration !== -1 && (!Number.isInteger(params.duration) || params.duration < 2 || params.duration > 45)) {
    errors.push('时长必须为 -1（智能）或 2–45 的整数秒');
  }

  if (params.reference_task_type === 'edit') {
    if (params.ratio !== 'adaptive') errors.push('edit 模式比例必须为 adaptive');
    if (params.duration !== -1) errors.push('edit 模式时长必须为 -1（智能）');
    if ((counts.reference_video ?? 0) < 1) errors.push('edit 模式需要至少 1 个参考视频');
  }
  if (params.reference_task_type === 'extend') {
    if (params.ratio !== 'adaptive') errors.push('extend 模式比例必须为 adaptive');
    const nonVideo = input.media.filter((m) => m.type !== 'reference_video');
    if (nonVideo.length > 0) errors.push('extend 模式只能连接参考视频');
    if ((counts.reference_video ?? 0) < 1) errors.push('extend 模式需要至少 1 个参考视频');
  }

  return errors;
}

// ---------- 上传白名单（服务端 multer 用，客户端提示用） ----------

export const IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/bmp': '.bmp',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/tiff': '.tiff',
  'image/gif': '.gif',
};

export const AUDIO_MIMES: Record<string, string> = {
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
};

export const IMAGE_MAX_BYTES = 30 * 1024 * 1024;
export const AUDIO_MAX_BYTES = 15 * 1024 * 1024;
/** base64 膨胀后接近上游网关未知上限，超过即提示 */
export const IMAGE_WARN_BYTES = 10 * 1024 * 1024;

export function uploadKind(mime: string): 'image' | 'audio' | null {
  if (IMAGE_MIMES[mime]) return 'image';
  if (AUDIO_MIMES[mime]) return 'audio';
  return null;
}

export function uploadLimit(mime: string): number {
  return uploadKind(mime) === 'audio' ? AUDIO_MAX_BYTES : IMAGE_MAX_BYTES;
}
