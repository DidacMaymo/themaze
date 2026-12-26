import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  root: fileURLToPath(new URL('../../..', import.meta.url)),
  resolve: { alias: { trystero: fileURLToPath(new URL('./trystero-local.js', import.meta.url)) } },
  cacheDir: 'node_modules/.vite-e2e',
  server: { port: 5174, strictPort: true, hmr: false },
});
