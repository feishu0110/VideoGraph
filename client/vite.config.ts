import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8787' },
    // shared/ 在 client 根之外（仓库根），放行工作区上级目录
    fs: { allow: ['..'] },
  },
});
