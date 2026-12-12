import { splitScript, capScenes, type Scene } from './splitScript';

// 分镜表列名别名（大小写/空格/下划线不敏感）
const SHOT_KEYS = ['镜头号', '镜头', '镜号', '分镜号', '分镜', '编号', '序号', 'shot', 'no', 'index'];
const CONTENT_KEYS = ['内容', '画面', '画面内容', '画面描述', '描述', '场景', '场景描述', '动作', 'content', 'description', 'visual'];
const DIALOGUE_KEYS = ['对白', '台词', '对话', '旁白', '配音', 'dialogue', 'lines', 'speech'];

const normalize = (s: string) => s.trim().toLowerCase().replace(/[\s_\-]/g, '');

/** 首行里出现次数最多的分隔符（, ; tab）。 */
function detectDelim(firstLine: string): string {
  let best = ',';
  let bestCount = 0;
  for (const d of [',', ';', '\t']) {
    const n = firstLine.split(d).length - 1;
    if (n > bestCount) {
      best = d;
      bestCount = n;
    }
  }
  return best;
}

/** RFC4180 风格解析：引号包裹、"" 转义、字段内换行、CRLF。 */
function parseRows(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
      continue;
    }
    if (ch === delim) {
      row.push(cell);
      cell = '';
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const colOf = (cells: string[], keys: string[]) => cells.findIndex((c) => keys.includes(normalize(c)));

/**
 * 分镜表（CSV/TSV）→ 分镜数组。
 * 表头识别 镜头号 / 内容 / 对白（含别名），其余列按「列名：值」附在正文后。
 * 无表头时按列序 镜头号, 内容, 对白 处理；不像表格则返回 null。
 */
function parseStoryboardTable(raw: string): { scenes: Scene[]; hasHeader: boolean } | null {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const firstLine = text.split('\n').find((l) => l.trim()) ?? '';
  const rows = parseRows(text, detectDelim(firstLine));
  if (rows.length === 0) return null;

  const head = rows[0].map((c) => c.trim());
  let shotCol = colOf(head, SHOT_KEYS);
  let contentCol = colOf(head, CONTENT_KEYS);
  let dialogueCol = colOf(head, DIALOGUE_KEYS);
  const hasHeader = shotCol >= 0 || contentCol >= 0 || dialogueCol >= 0;

  let body = rows;
  let extraCols: { i: number; name: string }[] = [];
  if (hasHeader) {
    body = rows.slice(1);
    extraCols = head
      .map((name, i) => ({ name, i }))
      .filter((c) => c.name && c.i !== shotCol && c.i !== contentCol && c.i !== dialogueCol);
  } else {
    if (head.length < 2) return null; // 单列不是分镜表
    shotCol = 0;
    contentCol = 1;
    dialogueCol = head.length > 2 ? 2 : -1;
  }
  if (contentCol < 0 && dialogueCol < 0) return null;

  const scenes: Scene[] = [];
  for (const r of body) {
    const cell = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const shot = cell(shotCol);
    const content = cell(contentCol);
    const dialogue = cell(dialogueCol);
    const parts: string[] = [];
    if (content) parts.push(content);
    if (dialogue) parts.push(`对白：${dialogue}`);
    for (const c of extraCols) {
      const v = (r[c.i] ?? '').trim();
      if (v) parts.push(`${c.name}：${v}`);
    }
    const bodyText = parts.join('\n');
    if (!bodyText) continue;
    const label = shot
      ? /^(镜头|分镜|镜号|第)/.test(shot)
        ? shot
        : `镜头 ${shot}`
      : `分镜 ${scenes.length + 1}`;
    scenes.push({ label, text: bodyText });
  }
  if (scenes.length === 0) return null;
  return { scenes: capScenes(scenes), hasHeader };
}

/**
 * 剧本导入入口：.csv 优先按分镜表解析；其它文件只有识别出表头才走表格，
 * 否则按纯文本分段（场景标记 / 递增编号 / 空行）。
 */
export function splitStoryboard(raw: string, fileName: string): Scene[] {
  const table = parseStoryboardTable(raw);
  if (table && (/\.csv$/i.test(fileName) || table.hasHeader)) return table.scenes;
  return splitScript(raw);
}
