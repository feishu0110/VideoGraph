// 共享类型：前后端单一事实来源。此文件不得依赖任何 npm 包（服务端不装前端依赖）。

export type Model = 'happywan' | 'happywan-prime';
export type MediaType =
  | 'first_frame'
  | 'last_frame'
  | 'reference_image'
  | 'reference_video'
  | 'reference_audio';
export type ImageRole = 'reference_image' | 'first_frame' | 'last_frame';
export type TaskStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'UNKNOWN';
export type RefTaskType = 'auto' | 'reference' | 'edit' | 'extend';
export type Resolution = '1080P' | '720P' | '480P';
export type Ratio = 'adaptive' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
export type OutputFormat = 'mp4' | 'mov';

/** 与 API parameters 对应；model 放顶层便于 UI，服务端组装 payload 时拆出。 */
export interface GenParams {
  model: Model;
  reference_task_type: RefTaskType;
  resolution: Resolution;
  ratio: Ratio;
  /** -1（智能）或 2–45 整数秒 */
  duration: number;
  audio: boolean;
  return_last_frame: boolean;
  output_format: OutputFormat;
  watermark: boolean;
}

export const DEFAULT_PARAMS: GenParams = {
  model: 'happywan-prime',
  reference_task_type: 'auto',
  resolution: '1080P',
  ratio: 'adaptive',
  duration: -1,
  audio: true,
  return_last_frame: false,
  output_format: 'mp4',
  watermark: false,
};

export const TERMINAL_STATUSES: TaskStatus[] = ['SUCCEEDED', 'FAILED', 'CANCELED', 'UNKNOWN'];
export const isTerminal = (s?: TaskStatus): boolean => !!s && TERMINAL_STATUSES.includes(s);

// ---------- 画布节点 data（React Flow Node<T> 要求索引签名） ----------

export interface PromptData {
  kind: 'prompt';
  text: string;
  label?: string;
  [key: string]: unknown;
}

export interface ScriptRootData {
  kind: 'scriptRoot';
  fileName: string;
  sceneCount: number;
  [key: string]: unknown;
}

export interface ImageData {
  kind: 'image';
  name: string;
  mime: string;
  /** asset = 本地上传/已归档；url = 公网 URL（如上一任务的尾帧） */
  source: 'asset' | 'url';
  assetId?: string;
  url: string;
  role: ImageRole;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export interface AudioData {
  kind: 'audio';
  assetId: string;
  url: string;
  mime: string;
  name: string;
  durationSec?: number;
  [key: string]: unknown;
}

export interface VideoUrlData {
  kind: 'videoUrl';
  url: string;
  sourceTaskId?: string;
  durationSec?: number;
  [key: string]: unknown;
}

export interface GenerationData {
  kind: 'generation';
  params: GenParams;
  taskId?: string;
  /** undefined = 从未提交 */
  status?: TaskStatus;
  /** 上游 OSS 结果 URL（24h 有效），链式参考用 */
  videoUrl?: string;
  lastFrameUrl?: string;
  /** 服务端归档后的本地 URL（永久），播放/下载用 */
  localVideoUrl?: string;
  lastFrameAssetId?: string;
  usage?: Record<string, unknown>;
  error?: { code?: string; message: string };
  submittedAt?: number;
  [key: string]: unknown;
}

export type AppNodeData =
  | PromptData
  | ScriptRootData
  | ImageData
  | AudioData
  | VideoUrlData
  | GenerationData;

export type NodeKind = AppNodeData['kind'];

export interface AppEdgeData {
  /** material = 参与 input 组装；lineage = 仅视觉（剧本→分镜、gen→gen） */
  kind: 'material' | 'lineage';
  order: number;
  [key: string]: unknown;
}

// ---------- 前后端 wire DTO ----------

export type MediaRef = { type: MediaType; assetId: string } | { type: MediaType; url: string };

export interface GenerateRequest {
  prompt?: string;
  media: MediaRef[];
  parameters: GenParams;
  /** 可选覆盖，服务端 host 白名单校验 */
  baseUrl?: string;
}

export interface GenerateResponse {
  task_id: string;
  request_id?: string;
}

export interface AssetMeta {
  id: string;
  url: string;
  mime: string;
  bytes: number;
  name: string;
  kind: 'image' | 'audio';
}

export interface TaskRecord {
  taskId: string;
  createdAt: number;
  status: TaskStatus;
  videoUrl?: string;
  lastFrameUrl?: string;
  localVideoUrl?: string;
  lastFrameAssetId?: string;
  archiveState?: 'pending' | 'done' | 'failed';
  params: GenParams;
  baseUrl?: string;
}

/** GET /api/tasks/:id 响应 = 上游原始响应 + 归档信息 */
export interface TaskPollResponse {
  request_id?: string;
  output?: {
    task_id?: string;
    task_status?: TaskStatus;
    video_url?: string;
    last_frame_url?: string;
    code?: string;
    message?: string;
    submit_time?: string;
    scheduled_time?: string;
    end_time?: string;
    orig_prompt?: string;
    [key: string]: unknown;
  };
  code?: string;
  message?: string;
  usage?: Record<string, unknown>;
  localVideoUrl?: string;
  lastFrameAssetId?: string;
}

export interface Health {
  keyConfigured: boolean;
  baseUrl: string;
}

export interface Settings {
  defaultParams: GenParams;
  baseUrlOverride?: string;
}

export interface CanvasExport {
  version: 1;
  nodes: unknown[];
  edges: unknown[];
  settings: Settings;
}
