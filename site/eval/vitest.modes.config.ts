import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Three-mode eval is separate from unit tests and from the rules baseline:
// it may call a local Ollama model and records failures as data.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['eval/three-mode.eval.ts'],
    testTimeout: 0,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
