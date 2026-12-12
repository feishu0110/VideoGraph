import { Graph, layout } from '@dagrejs/dagre';
import type { AppNode, AppEdge } from '../store/useAppStore';
import { nodeSize } from './layout';

/** dagre 分层布局（左→右）。返回每个节点新的左上角坐标。 */
export function tidyPositions(
  nodes: AppNode[],
  edges: AppEdge[],
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {};

  const g = new Graph();
  g.setGraph({ rankdir: 'LR', nodesep: 60, ranksep: 140, marginx: 40, marginy: 40 });

  const sizes = new Map<string, { w: number; h: number }>();
  for (const n of nodes) {
    const fallback = nodeSize(n.data.kind);
    const w = n.measured?.width ?? fallback.w;
    const h = n.measured?.height ?? fallback.h;
    sizes.set(n.id, { w, h });
    g.setNode(n.id, { width: w, height: h });
  }

  const ids = new Set(nodes.map((n) => n.id));
  for (const e of edges) {
    if (e.source !== e.target && ids.has(e.source) && ids.has(e.target)) {
      g.setEdge(e.source, e.target, {});
    }
  }

  layout(g);

  const out: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    const p = g.node(n.id) as { x: number; y: number };
    const s = sizes.get(n.id)!;
    // dagre 给的是中心点，React Flow 要左上角
    out[n.id] = { x: p.x - s.w / 2, y: p.y - s.h / 2 };
  }
  return out;
}
