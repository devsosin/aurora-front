import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const PRODUCTION = 'https://aurora.sosin.biz';
/** The server behind `/v1`, for example `AURORA_API=http://localhost:3000` */
const api = process.env.AURORA_API || PRODUCTION;
const isLocalApi = ['localhost', '127.0.0.1', 'host.docker.internal'].includes(
  new URL(api).hostname,
);

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/v1': {
        target: api,
        changeOrigin: true,
        // Production, or another server that is not on this computer: only reads may pass.
        bypass: (req) => (isLocalApi || req.method === 'GET' ? undefined : false),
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
