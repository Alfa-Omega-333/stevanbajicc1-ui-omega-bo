import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Timing of one chat turn without a real model or network. See src/lib/bot/latency.bench.ts.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['src/**/*.bench.ts'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
