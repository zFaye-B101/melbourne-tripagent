import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Cloud-parse report is separate from unit tests: it needs a running BFF and
// records failures as data. Without BFF_PARSE_URL the eval skips itself.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['eval/cloud-parse.eval.ts'],
    testTimeout: 0,
    fileParallelism: false,
  },
});
