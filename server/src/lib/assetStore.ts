import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { assetsDir, dataDir } from '../config.js';
import { IMAGE_MIMES, AUDIO_MIMES } from '../../../shared/validation.js';
import type { AssetMeta } from '../../../shared/types.js';

interface StoredAsset extends AssetMeta {
  file: string;
}

const INDEX = path.join(dataDir, 'assets.json');
let assets: Record<string, StoredAsset> = {};

export function initAssetStore(): void {
  fs.mkdirSync(assetsDir, { recursive: true });
  if (fs.existsSync(INDEX)) {
    try {
      assets = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
    } catch {
      assets = {};
    }
  }
}

function persist(): void {
  fs.writeFileSync(INDEX, JSON.stringify(assets, null, 2));
}

function extFor(mime: string): string {
  return IMAGE_MIMES[mime] ?? AUDIO_MIMES[mime] ?? '.bin';
}

/** multer 已把文件写到 assetsDir/{id}{ext}，这里登记索引 */
export function registerUploaded(id: string, mime: string, originalName: string, bytes: number): AssetMeta {
  const kind = IMAGE_MIMES[mime] ? 'image' : 'audio';
  const meta: StoredAsset = {
    id,
    file: `${id}${extFor(mime)}`,
    url: `/api/assets/${id}`,
    mime,
    bytes,
    name: originalName,
    kind,
  };
  assets[id] = meta;
  persist();
  const { file: _file, ...pub } = meta;
  return pub;
}

/** 归档尾帧等内存 buffer 落盘登记 */
export function registerFromBuffer(buf: Buffer, mime: string, name: string): AssetMeta {
  const id = randomUUID();
  const file = `${id}${extFor(mime)}`;
  fs.writeFileSync(path.join(assetsDir, file), buf);
  return registerUploaded(id, mime, name, buf.length);
}

export function getAsset(id: string): StoredAsset | undefined {
  return assets[id];
}

export function assetPath(meta: StoredAsset): string {
  return path.join(assetsDir, meta.file);
}

export function dataUri(id: string): string {
  const meta = assets[id];
  if (!meta) throw new Error(`资产不存在: ${id}`);
  const buf = fs.readFileSync(assetPath(meta));
  return `data:${meta.mime};base64,${buf.toString('base64')}`;
}

export function newAssetId(): string {
  return randomUUID();
}

export function assetExt(mime: string): string {
  return extFor(mime);
}
