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

/** 生成节点锁定态：提交在途，或上游未出终态。锁定期间不可删除、不可断线 */
function genLocked(n: AppNode, busyGenIds: string[]): boolean {
  if (n.data.kind !== 'generation') return false;
  if (busyGenIds.includes(n.id)) return true;
  return n.data.status === 'PENDING' || n.data.status === 'RUNNING';
}

/** 撤销/重做的一步：整张画布的节点 + 连线 */
interface Snapshot {
  nodes: AppNode[];
  edges: AppEdge[];
}

const HISTORY_MAX = 50;
/** 同一标签在此时间内的连续改动合并成一步：打字、拖动不至于拆成几十步 */
const COALESCE_MS = 600;

/**
 * 撤销/重做不得动锁定中的生成节点：上游任务已受理，
 * 回退到提交前的 data 会抹掉 taskId，轮询和结果入口就丢了。
 * 锁定节点及其连线一律沿用当前状态。
 */
function keepLocked(target: Snapshot, cur: Snapshot, busyGenIds: string[]): Snapshot {
  const locked = cur.nodes.filter((n) => genLocked(n, busyGenIds));
  if (locked.length === 0) return target;
  const lockedById = new Map(locked.map((n) => [n.id, n]));
  const nodes = target.nodes.map((n) => lockedById.get(n.id) ?? n);
  const present = new Set(nodes.map((n) => n.id));
  for (const n of locked) {
    if (!present.has(n.id)) {
      nodes.push(n);
      present.add(n.id);
    }
  }
  const edges = [
    ...target.edges.filter((e) => !lockedById.has(e.target)),
    ...cur.edges.filter((e) => lockedById.has(e.target)),
  ];
  // 保留下来的连线可能指向被撤销掉的素材节点：补回端点，补不回就丢线，不留悬空连线
  const curById = new Map(cur.nodes.map((n) => [n.id, n]));
  for (const e of edges) {
    for (const id of [e.source, e.target]) {
      if (present.has(id)) continue;
      const n = curById.get(id);
      if (n) {
        nodes.push(n);
        present.add(id);
      }
    }
  }
  return { nodes, edges: edges.filter((e) => present.has(e.source) && present.has(e.target)) };
}

/**
 * 改动前记一步撤销。同一 tag 在 COALESCE_MS 内的连续改动只保留最早那份快照，
 * 于是「打一段字」「拖一次节点」各算一步，而不是几十步。
 */
function commit(tag: string): void {
  const { nodes, edges, past, histTag, histAt } = useAppStore.getState();
  const now = Date.now();
  if (histTag === tag && now - histAt < COALESCE_MS) {
    useAppStore.setState({ histAt: now, future: [] });
    return;
  }
  useAppStore.setState({
    past: [...past, { nodes, edges }].slice(-HISTORY_MAX),
    future: [],
    histTag: tag,
    histAt: now,
  });
}

interface AppState {
  nodes: AppNode[];
  edges: AppEdge[];
  settings: Settings;
  health: Health | null;
  settingsOpen: boolean;
  helpOpen: boolean;
  toasts: Toast[];
  /** 撤销 / 重做栈（整画布快照）；不持久化，刷新即清空 */
  past: Snapshot[];
  future: Snapshot[];
  /** 最近一步的合并标签与时间，仅供 coalesce 判断 */
  histTag: string | null;
  histAt: number;
  undo: () => void;
  redo: () => void;
  /** 当前保存目标文件名（句柄存 IndexedDB，这里只给工具栏显示）；不持久化 */
  saveTargetName: string | null;
  /** 正在提交（POST 在途）的生成节点 id；不持久化。与 PENDING/RUNNING 一起构成删除锁 */
  busyGenIds: string[];
  setGenBusy: (id: string, busy: boolean) => void;
  applyTidy: (positions: Record<string, XYPosition>) => void;
  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void;
  onConnect: (conn: Connection) => void;
  /** 拖动连线端点改接：按新两端重算规则与线型，非法则不动 */
  reconnectEdge: (id: string, conn: Connection) => void;
  /** recordHistory=false 用于轮询回写：状态刷新不该占用撤销步 */
  updateNodeData: (id: string, patch: Record<string, unknown>, recordHistory?: boolean) => void;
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
      past: [],
      future: [],
      histTag: null,
      histAt: 0,
      saveTargetName: null,
      busyGenIds: [],

      setGenBusy: (id, busy) =>
        set({
          busyGenIds: busy
            ? [...new Set([...get().busyGenIds, id])]
            : get().busyGenIds.filter((x) => x !== id),
        }),

      undo: () => {
        const { past, future, nodes, edges, busyGenIds } = get();
        const prev = past[past.length - 1];
        if (!prev) return;
        const merged = keepLocked(prev, { nodes, edges }, busyGenIds);
        set({
          past: past.slice(0, -1),
          future: [...future, { nodes, edges }].slice(-HISTORY_MAX),
          nodes: merged.nodes,
          edges: merged.edges,
          histTag: null,
          histAt: 0,
        });
      },
      redo: () => {
        const { past, future, nodes, edges, busyGenIds } = get();
        const next = future[future.length - 1];
        if (!next) return;
        const merged = keepLocked(next, { nodes, edges }, busyGenIds);
        set({
          past: [...past, { nodes, edges }].slice(-HISTORY_MAX),
          future: future.slice(0, -1),
          nodes: merged.nodes,
          edges: merged.edges,
          histTag: null,
          histAt: 0,
        });
      },

      applyTidy: (positions) => {
        commit('tidy');
        set({
          nodes: get().nodes.map((n) => (positions[n.id] ? { ...n, position: positions[n.id] } : n)),
        });
      },

      // 提交中 / 排队中 / 生成中的生成节点禁止删除：上游任务已受理，删了也停不掉，只会丢掉结果入口
      onNodesChange: (changes) => {
        const { nodes, busyGenIds, pushToast } = get();
        let blocked = 0;
        const kept = changes.filter((c) => {
          if (c.type !== 'remove') return true;
          const n = nodes.find((x) => x.id === c.id);
          if (!n || !genLocked(n, busyGenIds)) return true;
          blocked++;
          return false;
        });
        if (blocked > 0) pushToast('任务进行中，生成节点已锁定：出结果或失败后才能删除', 'error');
        if (kept.some((c) => c.type === 'remove')) commit('remove');
        // 拖动开始记一步；拖动过程中的连续 position 变化由 coalesce 合并
        const drag = kept.find((c) => c.type === 'position' && c.dragging);
        if (drag && drag.type === 'position') commit(`move:${drag.id}`);
        set({ nodes: applyNodeChanges(kept, nodes) });
      },
      // 删节点时 React Flow 会连带删掉它的连线，这里一并挡住，避免锁住的节点被断线
      onEdgesChange: (changes) => {
        const { nodes, edges, busyGenIds, pushToast } = get();
        let blocked = 0;
        const kept = changes.filter((c) => {
          if (c.type !== 'remove') return true;
          const e = edges.find((x) => x.id === c.id);
          const target = e && nodes.find((n) => n.id === e.target);
          if (!target || !genLocked(target, busyGenIds)) return true;
          blocked++;
          return false;
        });
        if (blocked > 0) pushToast('任务进行中，该生成节点的连线已锁定', 'error');
        if (kept.some((c) => c.type === 'remove')) commit('remove');
        set({ edges: applyEdgeChanges(kept, get().edges) });
      },

      onConnect: (conn) => {
        const { nodes, edges } = get();
        const source = nodes.find((n) => n.id === conn.source);
        const target = nodes.find((n) => n.id === conn.target);
        if (!source || !target) return;
        const kind = edgeKindFor(source.data.kind, target.data.kind);
        if (!kind) return;
        if (edges.some((e) => e.source === conn.source && e.target === conn.target)) return;
        commit('connect');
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
        commit('reconnect');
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

      updateNodeData: (id, patch, recordHistory = true) => {
        if (recordHistory) commit(`data:${id}`);
        set({
          nodes: get().nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, ...patch } as AppNodeData } : n,
          ),
        });
      },

      addNodes: (nodes) => {
        commit('add');
        set({ nodes: [...get().nodes, ...nodes] });
      },
      addEdges: (edges) => {
        commit('add');
        set({ edges: [...get().edges, ...edges] });
      },
      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      setHealth: (health) => set({ health }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setHelpOpen: (helpOpen) => set({ helpOpen }),
      // 打开 / 新建是换画布，不是可撤销的编辑：历史清空，避免撤销把上一份作品拉回来
      replaceCanvas: (nodes, edges, settings) =>
        set({ nodes, edges, past: [], future: [], histTag: null, histAt: 0, ...(settings ? { settings } : {}) }),
      clearCanvas: () => set({ nodes: [], edges: [], past: [], future: [], histTag: null, histAt: 0 }),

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
