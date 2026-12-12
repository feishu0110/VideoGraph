import { api } from '../api/client';
import { useAppStore, type AppNode } from '../store/useAppStore';
import { uploadKind, uploadLimit, IMAGE_WARN_BYTES } from '../../../shared/validation';
import { probeImageFile, probeDuration, imageDimsProblem } from './mediaProbe';

/** 上传文件 → 校验 → 建素材节点。返回节点或 null（失败已 toast）。 */
export async function uploadFileToNode(file: File, position: { x: number; y: number }): Promise<AppNode | null> {
  const { pushToast, addNodes } = useAppStore.getState();
  const kind = uploadKind(file.type);
  if (!kind) {
    pushToast(`不支持的类型 ${file.type || file.name}：仅图片(JPEG/PNG/BMP/WEBP/HEIC/HEIF/TIFF/GIF)与音频(WAV/MP3)`, 'error');
    return null;
  }
  if (file.size > uploadLimit(file.type)) {
    pushToast(`文件超过 ${Math.round(uploadLimit(file.type) / 1024 / 1024)}MB 上限`, 'error');
    return null;
  }

  let dims: { width: number; height: number } | null = null;
  if (kind === 'image') {
    dims = await probeImageFile(file);
    if (dims) {
      const problem = imageDimsProblem(dims.width, dims.height);
      if (problem) {
        pushToast(problem, 'error');
        return null;
      }
    } else {
      pushToast('浏览器无法预览该格式（HEIC/TIFF 等），已跳过尺寸检查', 'info');
    }
    if (file.size > IMAGE_WARN_BYTES) {
      pushToast('图片超过 10MB：Base64 后载荷较大，上游可能拒绝', 'info');
    }
  }

  try {
    const meta = await api.upload(file);
    let node: AppNode;
    if (kind === 'image') {
      node = {
        id: meta.id,
        type: 'image',
        position,
        data: {
          kind: 'image',
          name: meta.name,
          mime: meta.mime,
          source: 'asset',
          assetId: meta.id,
          url: meta.url,
          role: 'reference_image',
          width: dims?.width,
          height: dims?.height,
        },
      };
    } else {
      const dur = await probeDuration(meta.url, 'audio');
      if (dur != null && (dur < 2 || dur > 45)) {
        pushToast(`音频时长 ${dur.toFixed(1)}s 不在 2–45s 范围，API 可能拒绝`, 'error');
      }
      node = {
        id: meta.id,
        type: 'audio',
        position,
        data: {
          kind: 'audio',
          assetId: meta.id,
          url: meta.url,
          mime: meta.mime,
          name: meta.name,
          durationSec: dur ?? undefined,
        },
      };
    }
    addNodes([node]);
    return node;
  } catch (e) {
    pushToast(`上传失败: ${(e as Error).message}`, 'error');
    return null;
  }
}
