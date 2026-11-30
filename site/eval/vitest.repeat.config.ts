import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['eval/repeatability.eval.ts'],
    testTimeout: 0,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
