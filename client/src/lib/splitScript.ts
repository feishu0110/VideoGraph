export interface Scene {
  label: string;
  text: string;
}

const MAX_SCENES = 100;

const MARKER_RE = /^\s*(?:【\s*场景[^】]*】|场景\s*\d+|第\s*[0-9一二三四五六七八九十百]+\s*[场幕镜段])/;
const NUMBERED_RE = /^\s*(\d+)\s*[.、)．]\s+/;

/**
 * txt 剧本 → 分镜数组。
 * 优先级：场景标记（【场景】/场景N/第N场幕镜段）→ 严格递增编号 1. 2. 3. → 空行分段 → 整篇兜底。
 */
export function splitScript(raw: string): Scene[] {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  let scenes: Scene[];

  const markerIdx: number[] = [];
  lines.forEach((l, i) => {
    if (MARKER_RE.test(l)) markerIdx.push(i);
  });

  if (markerIdx.length >= 1) {
    scenes = [];
    if (markerIdx[0] > 0) {
      const lead = lines.slice(0, markerIdx[0]).join('\n').trim();
      if (lead) scenes.push({ label: '概述', text: lead });
    }
    markerIdx.forEach((start, k) => {
      const end = k + 1 < markerIdx.length ? markerIdx[k + 1] : lines.length;
      const label = lines[start].trim().replace(/^【|】$/g, '');
      const body = lines.slice(start + 1, end).join('\n').trim();
      scenes.push({ label, text: body || label });
    });
  } else {
    const numbered: { i: number; n: number }[] = [];
    lines.forEach((l, i) => {
      const m = NUMBERED_RE.exec(l);
      if (m) numbered.push({ i, n: Number(m[1]) });
    });
    const sequential =
      numbered.length >= 2 &&
      numbered[0].n === 1 &&
      numbered.every((x, k) => k === 0 || x.n === numbered[k - 1].n + 1);
    if (sequential) {
      scenes = numbered.map((x, k) => {
        const end = k + 1 < numbered.length ? numbered[k + 1].i : lines.length;
        return { label: `分镜 ${x.n}`, text: lines.slice(x.i, end).join('\n').trim() };
      });
    } else {
      const blocks = text
        .split(/\n[ \t]*\n/)
        .map((b) => b.trim())
        .filter(Boolean);
      scenes =
        blocks.length >= 2
          ? blocks.map((b, i) => ({ label: `分镜 ${i + 1}`, text: b }))
          : [{ label: '分镜 1', text: text.trim() }];
    }
  }

  return capScenes(scenes);
}

/** 去空段、兜底一段、超过 MAX_SCENES 时把溢出合并进最后一段。 */
export function capScenes(scenes: Scene[]): Scene[] {
  let out = scenes.filter((s) => s.text.trim());
  if (out.length === 0) out = [{ label: '分镜 1', text: '' }];
  if (out.length > MAX_SCENES) {
    const head = out.slice(0, MAX_SCENES - 1);
    const tail = out.slice(MAX_SCENES - 1);
    head.push({ label: `分镜 ${MAX_SCENES}（含溢出）`, text: tail.map((s) => s.text).join('\n\n') });
    out = head;
  }
  return out;
}
