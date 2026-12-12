import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useAppStore, type AppNode, type AppEdge } from '../store/useAppStore';
import { uploadFileToNode } from '../lib/uploads';
import { buildScriptTree } from '../lib/importScript';
import type { Scene } from '../lib/splitScript';
import { splitStoryboard } from '../lib/storyboard';
import { findFreePosition, nodeSize } from '../lib/layout';
import { tidyPositions } from '../lib/tidy';
import {
  saveCanvas,
  saveCanvasAs,
  openCanvasFile,
  initFileHandle,
  resetFileHandle,
  markCanvasSaved,
  isCanvasDirty,
} from '../lib/fileSave';
import { resumePolling } from '../poll/taskPoller';
import { HealthBadge } from './HealthBadge';
import type { CanvasExport, NodeKind } from '../../../shared/types';

const uid = () => crypto.randomUUID();

interface TxtDialog {
  fileName: string;
  text: string;
  scenes: Scene[];
}

export function Toolbar() {
  const { screenToFlowPosition, fitView, setCenter, getZoom } = useReactFlow();
  const pushToast = useAppStore((s) => s.pushToast);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const saveTargetName = useAppStore((s) => s.saveTargetName);
  const imageInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const txtInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);
  const [txtDialog, setTxtDialog] = useState<TxtDialog | null>(null);
  const [withGen, setWithGen] = useState(true);
  const [saveMenu, setSaveMenu] = useState(false);

  // 取回上次保存的文件句柄（IndexedDB）：刷新后点保存直接覆盖，不再选路径
  useEffect(() => {
    void initFileHandle();
  }, []);

  // 保存下拉菜单：点外面或 Esc 关闭
  useEffect(() => {
    if (!saveMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement | null)?.closest('.save-group')) setSaveMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSaveMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [saveMenu]);

  const center = () =>
    screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });

  // 新节点可能因避让落到视口外：平移把它摆到画面中心，缩放不变
  const centerOn = (pos: { x: number; y: number }, size: { w: number; h: number }) => {
    setTimeout(() => setCenter(pos.x + size.w / 2, pos.y + size.h / 2, { zoom: getZoom(), duration: 300 }), 60);
  };

  const addNode = (kind: NodeKind) => {
    const { nodes, addNodes, settings } = useAppStore.getState();
    const size = nodeSize(kind);
    const c = center();
    const pos = findFreePosition(nodes, c.x - size.w / 2, c.y - size.h / 2, size.w, size.h);
    let node: AppNode;
    if (kind === 'prompt') {
      node = { id: `prompt-${uid()}`, type: 'prompt', position: pos, data: { kind: 'prompt', text: '' } };
    } else if (kind === 'videoUrl') {
      node = { id: `vid-${uid()}`, type: 'videoUrl', position: pos, data: { kind: 'videoUrl', url: '' } };
    } else if (kind === 'generation') {
      node = {
        id: `gen-${uid()}`,
        type: 'generation',
        position: pos,
        data: { kind: 'generation', params: { ...settings.defaultParams } },
      };
    } else {
      return;
    }
    addNodes([node]);
    centerOn(pos, size);
  };

  const onMediaFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const c = center();
    let offset = 0;
    let first: AppNode | null = null;
    for (const f of files) {
      const n = await uploadFileToNode(f, { x: c.x + offset, y: c.y + offset });
      if (!first && n) first = n;
      offset += 28;
    }
    if (first) centerOn(first.position, nodeSize(first.data.kind));
  };

  const onTxtFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    setTxtDialog({ fileName: f.name, text, scenes: splitStoryboard(text, f.name) });
    setWithGen(true);
  };

  const confirmTxt = () => {
    if (!txtDialog) return;
    const { addNodes, addEdges } = useAppStore.getState();
    const tree = buildScriptTree(txtDialog.text, txtDialog.fileName, withGen, center());
    addNodes(tree.nodes);
    addEdges(tree.edges);
    pushToast(`已导入「${txtDialog.fileName}」：${tree.sceneCount} 个分镜`, 'success');
    setTxtDialog(null);
    setTimeout(() => fitView({ duration: 400, padding: 0.15 }), 80);
  };

  const loadCanvasFile = useCallback(async (f: File) => {
    try {
      const data = JSON.parse(await f.text()) as CanvasExport;
      if (data.version !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
        throw new Error('格式不符（需 version:1 + nodes/edges 数组）');
      }
      const nodes = data.nodes as AppNode[];
      const edges = data.edges as AppEdge[];
      if (nodes.some((n) => !n?.id || !n?.type || !n?.data?.kind)) throw new Error('存在无效节点');
      if (edges.some((ed) => !ed?.id || !ed?.source || !ed?.target)) throw new Error('存在无效连线');
      useAppStore.getState().replaceCanvas(nodes, edges, data.settings);
      markCanvasSaved(); // 文件内容即基线：打开后未改动则新建不弹确认
      resumePolling(nodes);
      pushToast(`已打开画布：${nodes.length} 节点 / ${edges.length} 连线`, 'success');
      setTimeout(() => fitView({ duration: 400, padding: 0.15 }), 80);
    } catch (err) {
      pushToast(`打开失败: ${(err as Error).message}`, 'error');
    }
  }, [fitView, pushToast]);

  const onJsonFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void loadCanvasFile(f);
  };

  const runSave = useCallback(async (as: boolean) => {
    try {
      const res = as ? await saveCanvasAs() : await saveCanvas();
      if (!res) return; // 用户取消
      // 覆盖 / 新选文件 / 下载 分开报，便于看出两次保存是否走了同一条路
      const label =
        res.mode === 'download' ? '已下载'
        : res.mode === 'pick' ? (as ? '已另存为' : '已保存到')
        : '已保存';
      pushToast(`${label} ${res.name}`, 'success');
    } catch (err) {
      pushToast(`保存失败: ${(err as Error).message}`, 'error');
    }
  }, [pushToast]);

  const handleSave = useCallback(() => runSave(false), [runSave]);
  const handleSaveAs = useCallback(() => runSave(true), [runSave]);

  const handleOpen = useCallback(async () => {
    try {
      const res = await openCanvasFile();
      if (res.kind === 'cancelled') return;
      if (res.kind === 'unsupported') {
        jsonInput.current?.click();
        return;
      }
      await loadCanvasFile(res.file);
    } catch (err) {
      pushToast(`打开失败: ${(err as Error).message}`, 'error');
    }
  }, [loadCanvasFile, pushToast]);

  const tidy = () => {
    const { nodes, edges, applyTidy } = useAppStore.getState();
    if (nodes.length === 0) return;
    applyTidy(tidyPositions(nodes, edges));
    pushToast('已整理画布，Ctrl+Z 撤销', 'success');
    setTimeout(() => fitView({ duration: 400, padding: 0.15 }), 80);
  };

  // 新建：清空画布 + 忘掉保存目标，下次 Ctrl+S 选新文件而不是覆盖旧画布
  const newCanvas = () => {
    const { clearCanvas } = useAppStore.getState();
    if (isCanvasDirty()) {
      if (!window.confirm('当前画布有未保存的改动，新建后会丢失。建议先按 Ctrl+S 保存。确定新建？')) return;
    }
    clearCanvas();
    resetFileHandle();
    pushToast('已新建画布', 'success');
  };

  // Ctrl/Cmd+S 保存、+Shift+S 另存为、+O 打开、+Z 撤销整理（文本框内保留原生撤销）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      // 中文输入法组词时 e.key 是 'Process' 而不是 's'：同时认物理键码，
      // 否则 Ctrl+S 漏给浏览器，弹出「保存网页」对话框，看着就像和按钮功能不一致
      const key = e.key.toLowerCase();
      const isS = key === 's' || e.code === 'KeyS';
      const isO = key === 'o' || e.code === 'KeyO';
      const isZ = key === 'z' || e.code === 'KeyZ';
      const t = e.target as HTMLElement | null;
      const editable = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (isS) {
        e.preventDefault();
        void (e.shiftKey ? handleSaveAs() : handleSave());
      } else if (isO && !e.shiftKey) {
        e.preventDefault();
        void handleOpen();
      } else if (isZ && !e.shiftKey && !editable && useAppStore.getState().tidySnapshot) {
        e.preventDefault();
        useAppStore.getState().undoTidy();
        pushToast('已撤销整理', 'info');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleSaveAs, handleOpen, pushToast]);

  return (
    <>
      <div className="toolbar">
        <span className="brand">VideoGraph <span className="brand-sub">视频分镜工作台</span></span>
        <button onClick={() => addNode('prompt')}>+ 文本</button>
        <button onClick={() => imageInput.current?.click()}>+ 图片</button>
        <button onClick={() => audioInput.current?.click()}>+ 音频</button>
        <button onClick={() => addNode('videoUrl')}>+ 视频URL</button>
        <button onClick={() => addNode('generation')}>+ 生成节点</button>
        <button onClick={() => txtInput.current?.click()}>导入剧本</button>
        <span className="toolbar-sep" />
        <button onClick={newCanvas}>新建</button>
        <button onClick={() => void handleOpen()}>打开</button>
        <span className="save-group">
          <button
            className="save-main"
            onClick={() => void handleSave()}
            title={saveTargetName ? `覆盖保存到 ${saveTargetName}（Ctrl+S）` : '保存（Ctrl+S，首次需选文件）'}
          >
            保存
          </button>
          <button
            className="save-caret"
            aria-haspopup="menu"
            aria-expanded={saveMenu}
            title="另存为…"
            onClick={() => setSaveMenu((v) => !v)}
          >
            ▾
          </button>
          {saveMenu && (
            <div className="save-menu" role="menu">
              <div className="save-menu-info">
                {saveTargetName ? `当前文件：${saveTargetName}` : '尚未指定保存文件'}
              </div>
              <button
                role="menuitem"
                onClick={() => {
                  setSaveMenu(false);
                  void handleSaveAs();
                }}
              >
                另存为…（Ctrl+Shift+S）
              </button>
            </div>
          )}
        </span>
        <button onClick={tidy}>整理</button>
        <button onClick={() => useAppStore.getState().setHelpOpen(true)}>帮助</button>
        <button onClick={() => setSettingsOpen(true)}>设置</button>
        <span className="toolbar-spacer" />
        <HealthBadge />
      </div>

      <input ref={imageInput} type="file" hidden multiple
        accept="image/jpeg,image/png,image/bmp,image/webp,image/heic,image/heif,image/tiff,image/gif"
        onChange={onMediaFiles} />
      <input ref={audioInput} type="file" hidden multiple accept="audio/wav,audio/x-wav,audio/mpeg,audio/mp3,.wav,.mp3"
        onChange={onMediaFiles} />
      <input ref={txtInput} type="file" hidden accept=".txt,.csv,text/plain,text/csv" onChange={onTxtFile} />
      <input ref={jsonInput} type="file" hidden accept=".videograph,.cinegraph,.json,application/json" onChange={onJsonFile} />

      {txtDialog && (
        <div className="modal-overlay" onClick={() => setTxtDialog(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span>导入剧本：{txtDialog.fileName}</span>
              <button className="node-delete" onClick={() => setTxtDialog(null)}>×</button>
            </div>
            <div className="modal-body">
              <div>识别到 <b>{txtDialog.scenes.length}</b> 个分镜：</div>
              <ul className="scene-list">
                {txtDialog.scenes.slice(0, 6).map((s, i) => (
                  <li key={i}>{s.label || s.text.slice(0, 40)}</li>
                ))}
                {txtDialog.scenes.length > 6 && <li className="muted">…共 {txtDialog.scenes.length} 段</li>}
              </ul>
              <label className="pf-check">
                <input type="checkbox" checked={withGen} onChange={(e) => setWithGen(e.target.checked)} />
                为每个分镜创建生成节点
              </label>
            </div>
            <div className="modal-foot">
              <button className="link-btn" onClick={() => setTxtDialog(null)}>取消</button>
              <button className="generate-btn" onClick={confirmTxt}>导入</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
