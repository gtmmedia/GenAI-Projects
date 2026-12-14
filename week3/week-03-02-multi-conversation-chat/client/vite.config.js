import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'PORT');
  const port = process.env.PORT || env.PORT || '4002';
  return {
    root, plugins: [react()],
    server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': `http://127.0.0.1:${port}` } },
    preview: { host: '127.0.0.1', proxy: { '/api': `http://127.0.0.1:${port}` } }
  };
});
