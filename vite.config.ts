import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3000,
    host: true,
    strictPort: true,
    watch: {
      usePolling: true,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
  optimizeDeps: {
    exclude: ['wasm-video-processor'],
  },
  resolve: {
    alias: {
      // Allow WASM module to be optional
    },
  },
  worker: {
    format: 'es',
  },
});
