import { describe, expect, it } from 'vitest';
import { POSTGRES_OPTIONS } from './client';

describe('POSTGRES_OPTIONS', () => {
  it('never pipelines queries: Supabase transaction pooler (Supavisor) hangs on pipelined queries', () => {
    // 2. 12. 2026: queries run together with Promise.all were pipelined on one connection and every
    // chat and session request on a busy instance hung until the 60 s function limit.
    expect(POSTGRES_OPTIONS.max_pipeline).toBe(1);
    expect(POSTGRES_OPTIONS.prepare).toBe(false);
  });

  it('gives up on a query the pooler never answers, well inside the function limit', () => {
    expect(POSTGRES_OPTIONS.query_timeout).toBeGreaterThan(0);
    expect(POSTGRES_OPTIONS.query_timeout).toBeLessThan(60);
  });
});
