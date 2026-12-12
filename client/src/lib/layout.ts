import type { AppNode } from '../store/useAppStore';

export const SCENE_GAP_Y = 220;
export const COL_PROMPT_X = 360;
export const COL_GEN_X = 760;

/** 节点近似尺寸（用于避让） */
export function nodeSize(kind: string): { w: number; h: number } {
  switch (kind) {
    case 'generation':
      return { w: 340, h: 560 };
    case 'prompt':
      return { w: 260, h: 160 };
    case 'scriptRoot':
      return { w: 220, h: 90 };
    case 'audio':
    case 'videoUrl':
      return { w: 240, h: 200 };
    default:
      return { w: 220, h: 200 };
  }
}

function intersects(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** 从 (x,y) 起向下顺延，找到不与现有节点重叠的位置 */
export function findFreePosition(
  nodes: AppNode[],
  x: number,
  y: number,
  w: number,
  h: number,
): { x: number; y: number } {
  let pos = { x, y };
  for (let guard = 0; guard < 200; guard++) {
    const hit = nodes.some((n) => {
      const s = nodeSize(n.data.kind);
      return intersects({ ...pos, w, h }, { x: n.position.x, y: n.position.y, w: s.w, h: s.h });
    });
    if (!hit) return pos;
    pos = { x: pos.x, y: pos.y + 260 };
  }
  return pos;
}

/** 剧本树：root(0, 垂直居中) → 分镜(COL_PROMPT_X, i*GAP) → 生成(COL_GEN_X, i*GAP)，整体平移到 origin */
export function scriptTreePositions(
  sceneCount: number,
  origin: { x: number; y: number },
): { root: { x: number; y: number }; scenes: { x: number; y: number }[] } {
  const height = (sceneCount - 1) * SCENE_GAP_Y;
  return {
    root: { x: origin.x, y: origin.y + height / 2 },
    scenes: Array.from({ length: sceneCount }, (_, i) => ({
      x: origin.x + COL_PROMPT_X,
      y: origin.y + i * SCENE_GAP_Y,
    })),
  };
}
