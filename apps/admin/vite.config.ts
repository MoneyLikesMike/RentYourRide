import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const articleMarkdown = path.join(
  root,
  'apps/web/src/components/articleMarkdown.ts',
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@ryr/article-markdown': articleMarkdown,
    },
  },
  server: {
    port: 5173,
    fs: { allow: [root] },
    proxy: {
      // Optional: set VITE_API_ORIGIN="" and use /api → same-origin during dev
      '/api': {
        target: process.env.VITE_DEV_PROXY_TARGET || 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
});
