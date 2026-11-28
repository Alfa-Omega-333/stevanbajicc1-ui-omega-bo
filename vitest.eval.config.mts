import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Live checks against the real model. See src/evals/live.eval.ts.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['src/evals/**/*.eval.ts'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
