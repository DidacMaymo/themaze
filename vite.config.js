import { defineConfig } from 'vite';
// base relativa: vale para GitHub Pages (/themaze/), itch.io y Electron/Tauri sin cambios
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
