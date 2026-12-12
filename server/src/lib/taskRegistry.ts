import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from '../config.js';
import type { TaskRecord } from '../../../shared/types.js';

const FILE = path.join(dataDir, 'tasks.json');
let tasks: Record<string, TaskRecord> = {};

export function initTaskRegistry(): void {
  fs.mkdirSync(dataDir, { recursive: true });
  if (fs.existsSync(FILE)) {
    try {
      tasks = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    } catch {
      tasks = {};
    }
  }
}

function persist(): void {
  fs.writeFileSync(FILE, JSON.stringify(tasks, null, 2));
}

export function createTask(record: TaskRecord): void {
  tasks[record.taskId] = record;
  persist();
}

export function getTaskRecord(taskId: string): TaskRecord | undefined {
  return tasks[taskId];
}

/** 本机登记过的全部任务，新→旧。供「恢复任务」找回被误删的生成节点 */
export function listTaskRecords(): TaskRecord[] {
  return Object.values(tasks).sort((a, b) => b.createdAt - a.createdAt);
}

export function updateTask(taskId: string, patch: Partial<TaskRecord>): TaskRecord | undefined {
  const rec = tasks[taskId];
  if (!rec) return undefined;
  Object.assign(rec, patch);
  persist();
  return rec;
}

/** 下载代理白名单：URL 必须是本服务登记过的任务结果 */
export function isKnownResultUrl(url: string): boolean {
  return Object.values(tasks).some((t) => t.videoUrl === url || t.lastFrameUrl === url);
}
