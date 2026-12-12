// 手动回归：dagre 整理布局（LR 分层、无重叠、孤立节点也落位）
// 运行：npx tsx scripts/test-tidy.ts
import { tidyPositions } from '../client/src/lib/tidy';
import { nodeSize } from '../client/src/lib/layout';
import type { AppNode, AppEdge } from '../client/src/store/useAppStore';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures++;
}

const node = (id: string, kind: string, x = 0, y = 0): AppNode =>
  ({ id, type: kind, position: { x, y }, data: { kind } }) as unknown as AppNode;

const edge = (source: string, target: string): AppEdge =>
  ({ id: `e-${source}-${target}`, source, target }) as AppEdge;

// 故意拖乱：全部堆在原点附近
const nodes: AppNode[] = [
  node('s1', 'scriptRoot', 10, 10),
  node('p1', 'prompt', 20, 15),
  node('p2', 'prompt', 5, 30),
  node('g1', 'generation', 30, 5),
  node('g2', 'generation', 15, 40),
  node('img', 'image', 25, 25), // 孤立节点
];
const edges: AppEdge[] = [
  edge('s1', 'p1'),
  edge('s1', 'p2'),
  edge('p1', 'g1'),
  edge('p2', 'g2'),
  edge('g1', 'g2'),
];

const pos = tidyPositions(nodes, edges);

check('每个节点都有新坐标', nodes.every((n) => pos[n.id] && Number.isFinite(pos[n.id].x) && Number.isFinite(pos[n.id].y)));
check('LR 分层：剧本根 < 分镜 < 生成', pos.s1.x < pos.p1.x && pos.p1.x < pos.g1.x);
check('同层分镜垂直分开', Math.abs(pos.p1.y - pos.p2.y) >= 160);
check('谱系 g1→g2 仍向右', pos.g1.x < pos.g2.x);

const boxes = nodes.map((n) => {
  const s = nodeSize(n.data.kind);
  return { id: n.id, x: pos[n.id].x, y: pos[n.id].y, w: s.w, h: s.h };
});
let overlaps: string[] = [];
for (let i = 0; i < boxes.length; i++) {
  for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i];
    const b = boxes[j];
    if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) overlaps.push(`${a.id}/${b.id}`);
  }
}
check(`无节点重叠${overlaps.length ? `（${overlaps.join(', ')}）` : ''}`, overlaps.length === 0);
check('空画布返回空对象', Object.keys(tidyPositions([], [])).length === 0);

// measured 尺寸优先于 nodeSize 近似值
const measured: AppNode[] = [
  { ...node('g3', 'generation'), measured: { width: 340, height: 900 } },
  node('p3', 'prompt'),
] as AppNode[];
const mpos = tidyPositions(measured, [edge('p3', 'g3')]);
check('measured 高度参与布局', mpos.g3.y < mpos.p3.y && mpos.p3.x < mpos.g3.x);

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
