import { useCallback, useMemo, type DragEvent } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
  type Connection,
  type IsValidConnection,
  type FinalConnectionState,
} from '@xyflow/react';
import { useAppStore, edgeKindFor, type AppNode, type AppEdge } from '../store/useAppStore';
import { uploadFileToNode } from '../lib/uploads';
import { buildScriptTree } from '../lib/importScript';
import { PromptNode } from './nodes/PromptNode';
import { ScriptRootNode } from './nodes/ScriptRootNode';
import { ImageNode } from './nodes/ImageNode';
import { AudioNode } from './nodes/AudioNode';
import { VideoUrlNode } from './nodes/VideoUrlNode';
import { GenerationNode } from './nodes/GenerationNode';
import { FlowEdge } from './edges/FlowEdge';

const nodeTypes = {
  prompt: PromptNode,
  scriptRoot: ScriptRootNode,
  image: ImageNode,
  audio: AudioNode,
  videoUrl: VideoUrlNode,
  generation: GenerationNode,
} as unknown as NodeTypes;

const edgeTypes = { flow: FlowEdge } as unknown as EdgeTypes;

export function Canvas() {
  const nodes = useAppStore((s) => s.nodes);
  const edges = useAppStore((s) => s.edges);
  const onNodesChange = useAppStore((s) => s.onNodesChange);
  const onEdgesChange = useAppStore((s) => s.onEdgesChange);
  const onConnect = useAppStore((s) => s.onConnect);
  const addNodes = useAppStore((s) => s.addNodes);
  const addEdges = useAppStore((s) => s.addEdges);
  const pushToast = useAppStore((s) => s.pushToast);
  const { screenToFlowPosition } = useReactFlow();

  // 旧画布 / 旧 localStorage 里的 smoothstep 统一走带删除按钮的自定义连线
  const renderEdges = useMemo(() => edges.map((e) => ({ ...e, type: 'flow' })), [edges]);

  const isValidConnection: IsValidConnection = useCallback(
    (conn: Connection | { source: string; target: string }) => {
      const { nodes: ns, edges: es } = useAppStore.getState();
      const s = ns.find((n) => n.id === conn.source);
      const t = ns.find((n) => n.id === conn.target);
      if (!s || !t || s.id === t.id) return false;
      if (!edgeKindFor(s.data.kind, t.data.kind)) return false;
      return !es.some((e) => e.source === conn.source && e.target === conn.target);
    },
    [],
  );

  // 非法连线不再静默：落在节点上但被规则拒绝时给提示
  const onConnectEnd = useCallback(
    (_e: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (state.isValid === false && state.toNode) {
        pushToast('该连线不允许：素材（文本/图片/音频/视频URL）只能连到生成节点。点工具栏「帮助」查看规则', 'error');
      }
    },
    [pushToast],
  );

  // 连错了：拖动连线端点改接到别的圆点，规则同新建连线
  const onReconnect = useCallback((oldEdge: AppEdge, conn: Connection) => {
    useAppStore.getState().reconnectEdge(oldEdge.id, conn);
  }, []);

  const onReconnectEnd = useCallback(
    (_e: MouseEvent | TouchEvent, _edge: AppEdge, _handleType: unknown, state: FinalConnectionState) => {
      if (state.isValid === false && state.toNode) {
        pushToast('改接不允许：素材（文本/图片/音频/视频URL）只能连到生成节点。点工具栏「帮助」查看规则', 'error');
      }
    },
    [pushToast],
  );

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback(
    async (e: DragEvent) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files);
      if (!files.length) return;
      const base = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      let offset = 0;
      for (const f of files) {
        const pos = { x: base.x + offset, y: base.y + offset };
        offset += 28;
        if (/\.(txt|csv)$/i.test(f.name) || f.type === 'text/plain' || f.type === 'text/csv') {
          const text = await f.text();
          const tree = buildScriptTree(text, f.name, true, pos);
          addNodes(tree.nodes);
          addEdges(tree.edges);
          pushToast(`已导入「${f.name}」：${tree.sceneCount} 个分镜`, 'success');
        } else if (f.type.startsWith('video/')) {
          pushToast('API 不支持本地视频上传（视频仅接受公网 URL），请用「视频 URL」节点', 'error');
        } else {
          await uploadFileToNode(f, pos);
        }
      }
    },
    [screenToFlowPosition, addNodes, addEdges, pushToast],
  );

  return (
    <div className="canvas-wrap">
      <ReactFlow<AppNode, AppEdge>
        nodes={nodes}
        edges={renderEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onConnectEnd={onConnectEnd}
        edgesReconnectable
        elevateEdgesOnSelect
        onReconnect={onReconnect}
        onReconnectEnd={onReconnectEnd}
        onEdgeClick={() => pushToast('已选中连线：按 Delete 删除，或点连线中点的 ×；拖动端点可改接', 'info')}
        onDrop={onDrop}
        onDragOver={onDragOver}
        fitView
        minZoom={0.1}
        maxZoom={2}
        deleteKeyCode={['Delete', 'Backspace']}
        // 保留 React Flow 署名（去署名需 Pro 订阅）；放右上，避开右下的 MiniMap
        attributionPosition="top-right"
        connectionLineStyle={{ stroke: '#58a6ff', strokeWidth: 1.6 }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#21262d" />
        <Controls position="bottom-left" />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          bgColor="#161b22"
          maskColor="rgba(13,17,23,0.7)"
          nodeColor={(n) => (n.type === 'generation' ? '#58a6ff' : '#30363d')}
        />
      </ReactFlow>
      {nodes.length === 0 && (
        <div className="empty-hint">
          <div className="empty-hint-title">VideoGraph 视频分镜工作台</div>
          <div>拖入图片 / 音频 / txt·csv 剧本，或用顶部工具栏添加节点</div>
          <div className="empty-hint-sub">素材连到「生成」节点 → 点生成；txt / csv 自动拆分成分镜思维导图</div>
          <div className="empty-hint-sub">连线方法：按住素材右侧蓝色圆点，拖到生成节点左侧圆点（拖节点本体只是移动）</div>
        </div>
      )}
    </div>
  );
}
