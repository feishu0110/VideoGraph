import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type XYPosition,
} from '@xyflow/react';
import type { AppNodeData, AppEdgeData, Settings, Health } from '../../../shared/types';
import { DEFAULT_PARAMS } from '../../../shared/types';

export type AppNode = Node<AppNodeData>;
export type AppEdge = Edge<AppEdgeData>;

export interface Toast {
  id: number;
  msg: string;
  type: 'info' | 'error' | 'success';
}

/** 连线规则：素材→生成 = material；剧本→分镜、生成→生成 = lineage；其余拒绝 */
export function edgeKindFor(sourceKind: string, targetKind: string): 'material' | 'lineage' | null {
  const material = ['prompt', 'image', 'audio', 'videoUrl'];
  if (targetKind === 'generation' && material.includes(sourceKind)) return 'material';
  if (sourceKind === 'scriptRoot' && targetKind === 'prompt') return 'lineage';
  if (sourceKind === 'generation' && targetKind === 'generation') return 'lineage';
  return null;
}

export function nextOrder(edges: AppEdge[]): number {
  return edges.reduce((m, e) => Math.max(m, e.data?.order ?? 0), 0) + 1;
}

/** 素材线蓝色实线，谱系线灰色虚线 */
export function edgeStyle(kind: 'material' | 'lineage'): AppEdge['style'] {
  return kind === 'material'
    ? { stroke: '#58a6ff', strokeWidth: 1.6 }
    : { stroke: '#8b949e', strokeDasharray: '6 4', strokeWidth: 1.2 };
}

interface AppState {
  nodes: AppNode[];
  edges: AppEdge[];
  settings: Settings;
  health: Health | null;
  settingsOpen: boolean;
  helpOpen: boolean;
  toasts: Toast[];
  /** 整理前的位置快照，供 Ctrl+Z 撤销一次；不持久化 */
  tidySnapshot: Record<string, XYPosition> | null;
  /** 当前保存目标文件名（句柄存 IndexedDB，这里只给工具栏显示）；不持久化 */
  saveTargetName: string | null;
  applyTidy: (positions: Record<string, XYPosition>) => void;
  undoTidy: () => void;
  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void;
  onConnect: (conn: Connection) => void;
  /** 拖动连线端点改接：按新两端重算规则与线型，非法则不动 */
  reconnectEdge: (id: string, conn: Connection) => void;
  updateNodeData: (id: string, patch: Record<string, unknown>) => void;
  addNodes: (nodes: AppNode[]) => void;
  addEdges: (edges: AppEdge[]) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setHealth: (h: Health) => void;
  setSettingsOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  replaceCanvas: (nodes: AppNode[], edges: AppEdge[], settings?: Settings) => void;
  clearCanvas: () => void;
  pushToast: (msg: string, type?: Toast['type']) => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 1;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      nodes: [],
      edges: [],
      settings: { defaultParams: { ...DEFAULT_PARAMS } },
      health: null,
      settingsOpen: false,
      helpOpen: false,
      toasts: [],
      tidySnapshot: null,
      saveTargetName: null,

      applyTidy: (positions) => {
        const nodes = get().nodes;
        const snapshot: Record<string, XYPosition> = {};
        for (const n of nodes) if (positions[n.id]) snapshot[n.id] = { ...n.position };
        set({
          tidySnapshot: snapshot,
          nodes: nodes.map((n) => (positions[n.id] ? { ...n, position: positions[n.id] } : n)),
        });
      },
      undoTidy: () => {
        const snap = get().tidySnapshot;
        if (!snap) return;
        set({
          nodes: get().nodes.map((n) => (snap[n.id] ? { ...n, position: snap[n.id] } : n)),
          tidySnapshot: null,
        });
      },

      // 手动拖动后快照失效：避免 Ctrl+Z 把用户刚摆好的节点瞬移回去
      onNodesChange: (changes) => {
        const dragged = changes.some((c) => c.type === 'position' && c.dragging);
        set({
          nodes: applyNodeChanges(changes, get().nodes),
          ...(dragged ? { tidySnapshot: null } : {}),
        });
      },
      onEdgesChange: (changes) => set({ edges: applyEdgeChanges(changes, get().edges) }),

      onConnect: (conn) => {
        const { nodes, edges } = get();
        const source = nodes.find((n) => n.id === conn.source);
        const target = nodes.find((n) => n.id === conn.target);
        if (!source || !target) return;
        const kind = edgeKindFor(source.data.kind, target.data.kind);
        if (!kind) return;
        if (edges.some((e) => e.source === conn.source && e.target === conn.target)) return;
        const edge: AppEdge = {
          id: `e-${conn.source}-${conn.target}-${Date.now()}`,
          source: conn.source,
          target: conn.target,
          sourceHandle: conn.sourceHandle ?? undefined,
          targetHandle: conn.targetHandle ?? undefined,
          type: 'smoothstep',
          data: { kind, order: nextOrder(edges) },
          style: edgeStyle(kind),
        };
        set({ edges: [...edges, edge] });
      },

      reconnectEdge: (id, conn) => {
        const { nodes, edges, pushToast } = get();
        const source = nodes.find((n) => n.id === conn.source);
        const target = nodes.find((n) => n.id === conn.target);
        if (!source || !target || source.id === target.id) return;
        const kind = edgeKindFor(source.data.kind, target.data.kind);
        if (!kind) {
          pushToast('改接不允许：素材（文本/图片/音频/视频URL）只能连到生成节点', 'error');
          return;
        }
        if (edges.some((e) => e.id !== id && e.source === conn.source && e.target === conn.target)) {
          pushToast('这两个节点已经连过了', 'error');
          return;
        }
        set({
          edges: edges.map((e) =>
            e.id === id
              ? {
                  ...e,
                  source: conn.source,
                  target: conn.target,
                  sourceHandle: conn.sourceHandle ?? undefined,
                  targetHandle: conn.targetHandle ?? undefined,
                  data: { ...e.data, kind, order: e.data?.order ?? 0 },
                  style: edgeStyle(kind),
                }
              : e,
          ),
        });
      },

      updateNodeData: (id, patch) =>
        set({
          nodes: get().nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, ...patch } as AppNodeData } : n,
          ),
        }),

      addNodes: (nodes) => set({ nodes: [...get().nodes, ...nodes] }),
      addEdges: (edges) => set({ edges: [...get().edges, ...edges] }),
      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      setHealth: (health) => set({ health }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setHelpOpen: (helpOpen) => set({ helpOpen }),
      replaceCanvas: (nodes, edges, settings) =>
        set({ nodes, edges, tidySnapshot: null, ...(settings ? { settings } : {}) }),
      clearCanvas: () => set({ nodes: [], edges: [], tidySnapshot: null }),

      pushToast: (msg, type = 'info') => {
        const id = toastSeq++;
        set({ toasts: [...get().toasts, { id, msg, type }] });
        setTimeout(() => get().dismissToast(id), type === 'error' ? 8000 : 4000);
      },
      dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    }),
    {
      name: 'happywan-canvas-v1',
      version: 1,
      partialize: (s) => ({ nodes: s.nodes, edges: s.edges, settings: s.settings }),
    },
  ),
);
