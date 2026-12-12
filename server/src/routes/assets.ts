import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { assetsDir } from '../config.js';
import {
  assetExt,
  assetPath,
  getAsset,
  newAssetId,
  registerUploaded,
} from '../lib/assetStore.js';
import { IMAGE_MAX_BYTES, uploadKind, uploadLimit } from '../../../shared/validation.js';

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, assetsDir),
  filename: (req, file, cb) => {
    const id = newAssetId();
    (req as any).assetId = id;
    // 扩展名取自校验后的 mime，绝不用用户文件名
    cb(null, `${id}${assetExt(file.mimetype)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: IMAGE_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (uploadKind(file.mimetype)) cb(null, true);
    else cb(new Error(`不支持的文件类型 ${file.mimetype}：仅接受图片(JPEG/PNG/BMP/WEBP/HEIC/HEIF/TIFF/GIF)与音频(WAV/MP3)`));
  },
});

router.post('/', (req, res) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      return res.status(400).json({ code: 'UploadRejected', message: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ code: 'UploadRejected', message: '缺少 file 字段' });
    }
    const mime = req.file.mimetype;
    if (req.file.size > uploadLimit(mime)) {
      fs.unlinkSync(req.file.path);
      const mb = Math.round(uploadLimit(mime) / 1024 / 1024);
      return res.status(400).json({ code: 'FileTooLarge', message: `文件超过 ${mb}MB 上限` });
    }
    const id = (req as any).assetId as string;
    // multer 以 latin1 存 originalname，转回 utf8 保中文文件名
    const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const meta = registerUploaded(id, mime, name, req.file.size);
    res.json(meta);
  });
});

router.get('/:id', (req, res) => {
  const meta = getAsset(req.params.id);
  if (!meta) return res.status(404).json({ code: 'AssetNotFound', message: '资产不存在' });
  const file = assetPath(meta);
  if (!fs.existsSync(file)) return res.status(404).json({ code: 'AssetNotFound', message: '资产文件丢失' });
  res.setHeader('Content-Type', meta.mime);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(meta.name)}`);
  fs.createReadStream(file).pipe(res);
});

export default router;
