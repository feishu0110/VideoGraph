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

/** 节点实际占位：渲染后优先用 measured（带视频的生成节点远高于估算值），未渲染回退估算 */
export function nodeRect(n: AppNode): { x: number; y: number; w: number; h: number } {
  const s = nodeSize(n.data.kind);
  return {
    x: n.position.x,
    y: n.position.y,
    w: n.measured?.width ?? s.w,
    h: n.measured?.height ?? s.h,
  };
}

export function intersects(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** 一组相对偏移的矩形整体避让：从 (x,y) 起向下顺延，直到组内每个矩形都不与现有节点重叠 */
export function findFreeGroupPosition(
  nodes: AppNode[],
  x: number,
  y: number,
  group: { dx: number; dy: number; w: number; h: number }[],
): { x: number; y: number } {
  let pos = { x, y };
  for (let guard = 0; guard < 200; guard++) {
    const hit = nodes.some((n) => {
      const r = nodeRect(n);
      return group.some((g) => intersects({ x: pos.x + g.dx, y: pos.y + g.dy, w: g.w, h: g.h }, r));
    });
    if (!hit) return pos;
    pos = { x: pos.x, y: pos.y + 260 };
  }
  return pos;
}

/** 从 (x,y) 起向下顺延，找到不与现有节点重叠的位置 */
export function findFreePosition(
  nodes: AppNode[],
  x: number,
  y: number,
  w: number,
  h: number,
): { x: number; y: number } {
  return findFreeGroupPosition(nodes, x, y, [{ dx: 0, dy: 0, w, h }]);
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
