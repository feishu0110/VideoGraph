/** 客户端媒体探测：图片尺寸、音视频时长。失败返回 null（不阻塞上传）。 */

export async function probeImageFile(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close();
    return dims;
  } catch {
    return null; // HEIC/TIFF 等浏览器解不了
  }
}

export function probeDuration(url: string, kind: 'audio' | 'video'): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement(kind);
    const done = (v: number | null) => {
      el.removeAttribute('src');
      el.load();
      resolve(v);
    };
    const timer = setTimeout(() => done(null), 8000);
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      done(Number.isFinite(el.duration) ? el.duration : null);
    };
    el.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    el.src = url;
  });
}

/** API 图片约束：边长 240–8000px，宽高比 ≤8:1 */
export function imageDimsProblem(w: number, h: number): string | null {
  if (w < 240 || h < 240) return `图片边长过小（${w}×${h}），API 要求 ≥240px`;
  if (w > 8000 || h > 8000) return `图片边长过大（${w}×${h}），API 要求 ≤8000px`;
  const aspect = Math.max(w / h, h / w);
  if (aspect > 8) return `图片宽高比 ${aspect.toFixed(1)}:1 超过 8:1 上限`;
  return null;
}
