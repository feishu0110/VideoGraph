import { useAppStore, nextOrder, type AppNode, type AppEdge } from '../store/useAppStore';
import { findFreeGroupPosition, nodeRect } from './layout';
import type { GenerationData, GenParams } from '../../../shared/types';

const uid = () => crypto.randomUUID();

function materialEdge(source: string, target: string, order: number): AppEdge {
  return {
    id: `e-${source}-${target}-${uid().slice(0, 8)}`,
    source,
    target,
    type: 'smoothstep',
    data: { kind: 'material', order },
    style: { stroke: '#58a6ff', strokeWidth: 1.6 },
  };
}

function lineageEdge(source: string, target: string, order: number): AppEdge {
  return {
    id: `e-${source}-${target}-${uid().slice(0, 8)}`,
    source,
    target,
    type: 'smoothstep',
    data: { kind: 'lineage', order },
    style: { stroke: '#8b949e', strokeDasharray: '6 4', strokeWidth: 1.2 },
  };
}

function getGenParent(parentId: string): { parent: AppNode; d: GenerationData } | null {
  const parent = useAppStore.getState().nodes.find((n) => n.id === parentId);
  if (!parent || parent.data.kind !== 'generation') return null;
  return { parent, d: parent.data };
}

/** 新节点组摆放：素材列在父节点右侧 60，gen 再右 300；整组一起避让，避免压住父节点或旧分支 */
function place(parent: AppNode, genW = 340, genH = 560) {
  const nodes = useAppStore.getState().nodes;
  const pr = nodeRect(parent);
  const matX = pr.x + pr.w + 60;
  const group = [
    { dx: 300, dy: 0, w: genW, h: genH }, // 生成节点
    { dx: 0, dy: 0, w: 260, h: 200 }, // 素材（图片 / 视频URL）
    { dx: 0, dy: 240, w: 260, h: 160 }, // 提示词
  ];
  const p = findFreeGroupPosition(nodes, matX, pr.y, group);
  return {
    genPos: { x: p.x + 300, y: p.y },
    matPos: { x: p.x, y: p.y },
    promptPos: { x: p.x, y: p.y + 240 },
  };
}

/** 续写下一段：上一段尾帧 → 新任务首帧 */
export function branchContinue(parentId: string): void {
  const got = getGenParent(parentId);
  const { pushToast, addNodes, addEdges, edges } = useAppStore.getState();
  if (!got) return;
  const { parent, d } = got;
  if (!d.lastFrameAssetId && !d.lastFrameUrl) {
    pushToast('无尾帧可用：生成时需勾选「返回尾帧」', 'error');
    return;
  }
  const { genPos, matPos, promptPos } = place(parent);
  const imgId = `img-${uid()}`;
  const promptId = `prompt-${uid()}`;
  const genId = `gen-${uid()}`;
  let order = nextOrder(edges);

  const imgNode: AppNode = {
    id: imgId,
    type: 'image',
    position: matPos,
    data: d.lastFrameAssetId
      ? {
          kind: 'image',
          name: '上一段尾帧（已归档）',
          mime: 'image/jpeg',
          source: 'asset',
          assetId: d.lastFrameAssetId,
          url: `/api/assets/${d.lastFrameAssetId}`,
          role: 'first_frame',
        }
      : {
          kind: 'image',
          name: '上一段尾帧（24h 有效）',
          mime: 'image/jpeg',
          source: 'url',
          url: d.lastFrameUrl!,
          role: 'first_frame',
        },
  };
  const promptNode: AppNode = {
    id: promptId,
    type: 'prompt',
    position: promptPos,
    data: { kind: 'prompt', text: '', label: '续写提示词' },
  };
  const genNode: AppNode = {
    id: genId,
    type: 'generation',
    position: genPos,
    data: {
      kind: 'generation',
      params: { ...d.params, reference_task_type: 'auto', return_last_frame: true } as GenParams,
    },
  };
  addNodes([imgNode, promptNode, genNode]);
  addEdges([
    materialEdge(imgId, genId, order++),
    materialEdge(promptId, genId, order++),
    lineageEdge(parentId, genId, order++),
  ]);
  pushToast('已创建续写节点：尾帧接为首帧', 'success');
}

/** 编辑 / 扩展此视频：结果 OSS URL → reference_video */
export function branchEditExtend(parentId: string, mode: 'edit' | 'extend'): void {
  const got = getGenParent(parentId);
  const { pushToast, addNodes, addEdges, edges } = useAppStore.getState();
  if (!got) return;
  const { parent, d } = got;
  if (!d.videoUrl) {
    pushToast('无上游视频 URL（24h 内有效）', 'error');
    return;
  }
  const { genPos, matPos, promptPos } = place(parent);
  const vidId = `vid-${uid()}`;
  const promptId = `prompt-${uid()}`;
  const genId = `gen-${uid()}`;
  let order = nextOrder(edges);

  const vidNode: AppNode = {
    id: vidId,
    type: 'videoUrl',
    position: matPos,
    data: { kind: 'videoUrl', url: d.videoUrl, sourceTaskId: d.taskId },
  };
  const promptNode: AppNode = {
    id: promptId,
    type: 'prompt',
    position: promptPos,
    data: { kind: 'prompt', text: '', label: mode === 'edit' ? '描述要做的编辑' : '扩展提示词（可选）' },
  };
  const genNode: AppNode = {
    id: genId,
    type: 'generation',
    position: genPos,
    data: {
      kind: 'generation',
      params: { ...d.params, reference_task_type: mode, ratio: 'adaptive', duration: -1 } as GenParams,
    },
  };
  addNodes([vidNode, promptNode, genNode]);
  addEdges([
    materialEdge(vidId, genId, order++),
    materialEdge(promptId, genId, order++),
    lineageEdge(parentId, genId, order++),
  ]);
  pushToast(mode === 'edit' ? '已创建编辑节点' : '已创建扩展节点', 'success');
}
