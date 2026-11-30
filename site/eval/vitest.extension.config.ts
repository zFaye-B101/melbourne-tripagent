import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['eval/extension.eval.ts'],
    testTimeout: 60_000,
  },
});
