import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/v1': {
        target: 'https://aurora.sosin.biz',
        changeOrigin: true,
        // The target is production: only reads may pass.
        bypass: (req) => (req.method === 'GET' ? undefined : false),
      },
    },
  },
  worker: { format: 'es' },
  // The map library alone is larger than the default limit; it loads after the list.
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    // Not the tests of other branches in `.worktrees/`.
    dir: 'src',
    environment: 'jsdom',
    setupFiles: 'src/test/setup.ts',
    maxWorkers: 4,
    restoreMocks: true,
    env: { DEBUG_PRINT_LIMIT: '1500' },
  },
});
