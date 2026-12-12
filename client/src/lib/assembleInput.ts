import type { AppNode, AppEdge } from '../store/useAppStore';
import type { MediaRef, MediaType } from '../../../shared/types';
import { MEDIA_LABELS } from '../../../shared/validation';

export interface MediaItem {
  nodeId: string;
  type: MediaType;
  ref: MediaRef;
  label: string;
  /** 图N / 视频N / 音频N / 首帧 / 尾帧，按同类型连线顺序 */
  badge: string;
}

export interface Assembled {
  prompt: string;
  media: MediaRef[];
  items: MediaItem[];
  promptChars: number;
}

const COUNTER_PREFIX: Partial<Record<MediaType, string>> = {
  reference_image: '图',
  reference_video: '视频',
  reference_audio: '音频',
};

/** 按 material 边 order 组装某生成节点的 input。文本以 \n\n 拼接。 */
export function assembleInput(genId: string, nodes: AppNode[], edges: AppEdge[]): Assembled {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const incoming = edges
    .filter((e) => e.target === genId && e.data?.kind === 'material')
    .sort((a, b) => (a.data?.order ?? 0) - (b.data?.order ?? 0));

  const texts: string[] = [];
  const items: MediaItem[] = [];
  const counters: Partial<Record<MediaType, number>> = {};

  for (const e of incoming) {
    const n = byId.get(e.source);
    if (!n) continue;
    const d = n.data;
    if (d.kind === 'prompt') {
      if (d.text.trim()) texts.push(d.text.trim());
      continue;
    }
    let ref: MediaRef | null = null;
    let type: MediaType | null = null;
    let label = '';
    if (d.kind === 'image') {
      type = d.role;
      ref = d.source === 'asset' && d.assetId ? { type, assetId: d.assetId } : { type, url: d.url };
      label = d.name;
    } else if (d.kind === 'audio') {
      type = 'reference_audio';
      ref = { type, assetId: d.assetId };
      label = d.name;
    } else if (d.kind === 'videoUrl') {
      if (!d.url.trim()) continue;
      type = 'reference_video';
      ref = { type, url: d.url.trim() };
      label = d.sourceTaskId ? `任务 ${d.sourceTaskId.slice(0, 8)} 的结果` : d.url.slice(0, 40);
    }
    if (!ref || !type) continue;
    const prefix = COUNTER_PREFIX[type];
    let badge: string;
    if (prefix) {
      counters[type] = (counters[type] ?? 0) + 1;
      badge = `${prefix}${counters[type]}`;
    } else {
      badge = MEDIA_LABELS[type];
    }
    items.push({ nodeId: n.id, type, ref, label, badge });
  }

  const prompt = texts.join('\n\n');
  return { prompt, media: items.map((i) => i.ref), items, promptChars: [...prompt].length };
}

/** 素材节点徽标：取第一个连向的生成节点中的序号 */
export function badgeForMaterial(nodeId: string, nodes: AppNode[], edges: AppEdge[]): string | null {
  const out = edges.find((e) => e.source === nodeId && e.data?.kind === 'material');
  if (!out) return null;
  const a = assembleInput(out.target, nodes, edges);
  return a.items.find((i) => i.nodeId === nodeId)?.badge ?? null;
}
