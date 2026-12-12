import { Router } from 'express';
import { apiKey, baseUrl } from '../config.js';

const router = Router();

// 永不回传密钥本体
router.get('/', (_req, res) => {
  res.json({ keyConfigured: !!apiKey, baseUrl });
});

export default router;
