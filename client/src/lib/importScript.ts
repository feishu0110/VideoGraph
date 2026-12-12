import { useAppStore, nextOrder, type AppNode, type AppEdge } from '../store/useAppStore';
import { splitStoryboard } from './storyboard';
import { scriptTreePositions, COL_GEN_X } from './layout';

const uid = () => crypto.randomUUID();

/** txt / csv 剧本 → 思维导图树：剧本根 → 分镜文本 →（可选）生成节点 */
export function buildScriptTree(
  text: string,
  fileName: string,
  withGen: boolean,
  origin: { x: number; y: number },
): { nodes: AppNode[]; edges: AppEdge[]; sceneCount: number } {
  const scenes = splitStoryboard(text, fileName);
  const pos = scriptTreePositions(scenes.length, origin);
  const { settings, edges: existing } = useAppStore.getState();
  let order = nextOrder(existing);

  const nodes: AppNode[] = [];
  const edges: AppEdge[] = [];

  const rootId = `script-${uid()}`;
  nodes.push({
    id: rootId,
    type: 'scriptRoot',
    position: pos.root,
    data: { kind: 'scriptRoot', fileName, sceneCount: scenes.length },
  });

  scenes.forEach((s, i) => {
    const promptId = `prompt-${uid()}`;
    nodes.push({
      id: promptId,
      type: 'prompt',
      position: pos.scenes[i],
      data: { kind: 'prompt', text: s.text, label: s.label },
    });
    edges.push({
      id: `e-${rootId}-${promptId}`,
      source: rootId,
      target: promptId,
      type: 'smoothstep',
      data: { kind: 'lineage', order: order++ },
      style: { stroke: '#8b949e', strokeDasharray: '6 4', strokeWidth: 1.2 },
    });
    if (withGen) {
      const genId = `gen-${uid()}`;
      nodes.push({
        id: genId,
        type: 'generation',
        position: { x: origin.x + COL_GEN_X, y: pos.scenes[i].y },
        data: { kind: 'generation', params: { ...settings.defaultParams } },
      });
      edges.push({
        id: `e-${promptId}-${genId}`,
        source: promptId,
        target: genId,
        type: 'smoothstep',
        data: { kind: 'material', order: order++ },
        style: { stroke: '#58a6ff', strokeWidth: 1.6 },
      });
    }
  });

  return { nodes, edges, sceneCount: scenes.length };
}
