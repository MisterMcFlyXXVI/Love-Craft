import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // three.js is large; keep it in its own cacheable chunk
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
