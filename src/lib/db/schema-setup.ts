import { SCHEMA_SQL } from './schema';

/** Raise this whenever SCHEMA_SQL changes, so running databases pick the change up. */
export const SCHEMA_VERSION = '2';

type Run = (sql: string) => Promise<{ value: string }[]>;

export type SchemaConnection = {
  run: Run;
  inTransaction: <T>(work: (run: Run) => Promise<T>) => Promise<T>;
};

const READ_VERSION = "select value from omega_meta where key = 'schema_version'";

async function currentVersion(run: Run): Promise<string | null> {
  try {
    const rows = await run(READ_VERSION);
    return rows[0]?.value ?? null;
  } catch (error) {
    // 42P01: the table does not exist yet, which simply means a fresh database.
    if ((error as { code?: string }).code === '42P01') return null;
    throw error;
  }
}

/**
 * Brings a Postgres database to the current schema. A database that is already
 * current is only read, never altered: changing tables takes locks that would
 * stall the visitors being served by other instances at that moment.
 */
export async function ensureSchema(db: SchemaConnection): Promise<void> {
  if ((await currentVersion(db.run)) === SCHEMA_VERSION) return;

  await db.inTransaction(async (run) => {
    await run('select pg_advisory_xact_lock(7270017)');
    await run('create table if not exists omega_meta (key text primary key, value text not null)');
    // Another instance may have done the work while this one waited for the lock.
    const rows = await run(READ_VERSION);
    if (rows[0]?.value === SCHEMA_VERSION) return;
    await run(SCHEMA_SQL);
    await run(
      `insert into omega_meta (key, value) values ('schema_version', '${SCHEMA_VERSION}')
       on conflict (key) do update set value = excluded.value`,
    );
  });
}
