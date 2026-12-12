import type { TaskStatus } from '../../../shared/types';

/** 任务状态中文标签。单独成文件：从组件文件导出常量会让 Vite Fast Refresh 失效 */
export const STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING: '排队中',
  RUNNING: '生成中',
  SUCCEEDED: '已完成',
  FAILED: '失败',
  CANCELED: '已取消',
  UNKNOWN: '未知',
};
