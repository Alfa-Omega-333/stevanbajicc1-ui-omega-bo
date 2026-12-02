import os from 'node:os';
import path from 'node:path';
import { SCHEMA_SQL } from './schema';
import { ensureSchema } from './schema-setup';

/** The small surface the app needs from a database; both engines provide it. */
export type Db = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
};

export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir) {
    const { mkdir } = await import('node:fs/promises');
    await mkdir(dataDir, { recursive: true });
  }
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.exec(SCHEMA_SQL);
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const result = await pg.query<T>(sql, params);
      return result.rows;
    },
    close: () => pg.close(),
  };
}

/**
 * Options for the hosted database, reached through Supabase's transaction pooler (Supavisor, port 6543).
 * - prepare:false: the pooler hands each transaction a different server connection.
 * - max_pipeline:1: Supavisor before 2.10 hangs on pipelined queries in transaction mode (the answers never
 *   arrive). postgres.js pipelines queries that run at the same time (Promise.all) on one connection, so on
 *   2. 12. 2026 every chat and session request on a busy instance hung until the 60 s function limit. With 1,
 *   queries that run together each get their own connection (up to max) or wait for one.
 * - query_timeout: a pooler that stops answering rejects the query instead of holding the request.
 */
export const POSTGRES_OPTIONS = { prepare: false, max: 5, max_pipeline: 1, query_timeout: 20, idle_timeout: 20 } as const;

export async function createPostgresDb(url: string): Promise<Db> {
  const { default: postgres } = await import('postgres');
  const sql = postgres(url, { ...POSTGRES_OPTIONS, onnotice: () => {} });
  // The app sets its own tables up on first start, and leaves a current database alone.
  await ensureSchema({
    run: async (text) => (await sql.unsafe(text)) as unknown as { value: string }[],
    inTransaction: (work) =>
      sql.begin((tx) => work(async (text) => (await tx.unsafe(text)) as unknown as { value: string }[])) as Promise<never>,
  });
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const rows = await sql.unsafe(text, params as never[]);
      return rows as unknown as T[];
    },
    close: () => sql.end(),
  };
}

// Kept outside the project folder: the dev server watches the whole project,
// and a database written inside it makes the page reload on every write.
const LOCAL_DB_DIR = path.join(os.homedir(), '.omega-bot', 'pglite');

const globalCache = globalThis as unknown as { __omegaDb?: Promise<Db> };

/** The app-wide database: Postgres when DATABASE_URL is set, a local file otherwise. */
export function getDb(): Promise<Db> {
  if (!globalCache.__omegaDb) {
    // POSTGRES_URL is the name the Supabase integration on Vercel fills in by itself.
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (url) {
      globalCache.__omegaDb = createPostgresDb(url);
    } else if (process.env.VERCEL) {
      throw new Error('DATABASE_URL is not set. The hosted app needs a Postgres database.');
    } else {
      globalCache.__omegaDb = createPgliteDb(process.env.PGLITE_DIR ?? LOCAL_DB_DIR);
    }
    // A failed start must not be remembered, or every later request would fail the same way.
    globalCache.__omegaDb.catch(() => {
      globalCache.__omegaDb = undefined;
    });
  }
  return globalCache.__omegaDb;
}
