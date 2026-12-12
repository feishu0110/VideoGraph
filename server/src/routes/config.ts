import { Router } from 'express';
import { apiKey, baseUrl, setApiKey } from '../config.js';

const router = Router();

// 设置/清除 API key；响应只含状态，永不回传密钥本体
router.post('/key', (req, res) => {
  const key = (req.body ?? {}).key;
  if (typeof key !== 'string') {
    return res.status(400).json({ code: 'BadKey', message: 'key 必须为字符串' });
  }
  if (key.trim().length > 512) {
    return res.status(400).json({ code: 'BadKey', message: 'key 过长' });
  }
  setApiKey(key);
  res.json({ keyConfigured: !!apiKey, baseUrl });
});

export default router;
