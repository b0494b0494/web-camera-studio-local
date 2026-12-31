import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    port: 3000,
    host: process.env.DEV_HOST ?? 'localhost',
    proxy: { '/api': process.env.AGENT_URL ?? 'http://127.0.0.1:8787' },
    strictPort: true,
    watch: {
      usePolling: true,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 10000, // 10 seconds for async tests
  },
});
