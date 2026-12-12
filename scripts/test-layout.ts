// 用法: npx tsx scripts/test-layout.ts
import { nodeRect, intersects, findFreeGroupPosition, findFreePosition } from '../client/src/lib/layout';
import type { AppNode } from '../client/src/store/useAppStore';

let fail = 0;
function check(name: string, cond: boolean, detail = '') {
  if (!cond) fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
}

type Rect = { x: number; y: number; w: number; h: number };
const hit = (a: Rect, b: Rect) => intersects(a, b);

function node(id: string, kind: string, x: number, y: number, measured?: { width: number; height: number }): AppNode {
  return { id, type: kind, position: { x, y }, data: { kind }, ...(measured ? { measured } : {}) } as unknown as AppNode;
}

// 带视频结果的生成节点：实际高度远超估算 560
const parent = node('gen-1', 'generation', 0, 0, { width: 340, height: 980 });
const pr = nodeRect(parent);
check('nodeRect 用 measured 高度', pr.h === 980 && pr.w === 340, JSON.stringify(pr));
check('nodeRect 无 measured 回退估算', nodeRect(node('g', 'generation', 0, 0)).h === 560);

// 旧摆放：matPos = parent.x + 460 - 300 = 160, y = 260 → 压在父节点上
const oldMat = { x: parent.position.x + 460 - 300, y: parent.position.y + 260, w: 260, h: 200 };
check('旧摆放确实重叠（bug 复现）', hit(oldMat, pr), JSON.stringify(oldMat));

// 新摆放：素材列 = 父节点右边缘 + 60，整组避让
const GROUP = [
  { dx: 300, dy: 0, w: 340, h: 560 },
  { dx: 0, dy: 0, w: 260, h: 200 },
  { dx: 0, dy: 240, w: 260, h: 160 },
];
const matX = pr.x + pr.w + 60;
const p = findFreeGroupPosition([parent], matX, pr.y, GROUP);
const rects = GROUP.map((g) => ({ x: p.x + g.dx, y: p.y + g.dy, w: g.w, h: g.h }));
check('新摆放不压父节点', rects.every((r) => !hit(r, pr)), JSON.stringify(p));
check('新组内部互不重叠', !hit(rects[0], rects[1]) && !hit(rects[0], rects[2]) && !hit(rects[1], rects[2]));

// 右侧已有旧分支 → 整组向下顺延
const blocker = node('gen-2', 'generation', matX, 0, { width: 640, height: 700 });
const p2 = findFreeGroupPosition([parent, blocker], matX, pr.y, GROUP);
const rects2 = GROUP.map((g) => ({ x: p2.x + g.dx, y: p2.y + g.dy, w: g.w, h: g.h }));
check('整组避让旧分支', p2.y > 0 && rects2.every((r) => !hit(r, nodeRect(blocker))), JSON.stringify(p2));

// 单节点避让也按 measured：父高 980，从 y=600 起 → 600/860 仍重叠，1120 才空
const p3 = findFreePosition([parent], 0, 600, 340, 560);
check('findFreePosition 按 measured 避让', p3.y === 1120, JSON.stringify(p3));

process.exit(fail ? 1 : 0);
