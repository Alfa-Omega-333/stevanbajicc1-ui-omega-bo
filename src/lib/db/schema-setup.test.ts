import { describe, expect, it } from 'vitest';
import { ensureSchema, SCHEMA_VERSION } from './schema-setup';

/** A stand-in connection that remembers what it was asked to run. */
function recorder(storedVersion: string | null, metaTableExists = true) {
  const ran: string[] = [];
  let version = storedVersion;
  return {
    ran,
    run: async (sql: string): Promise<{ value: string }[]> => {
      ran.push(sql);
      if (sql.includes('select value from omega_meta')) {
        if (!metaTableExists) throw Object.assign(new Error('relation "omega_meta" does not exist'), { code: '42P01' });
        return version === null ? [] : [{ value: version }];
      }
      if (sql.includes('insert into omega_meta')) version = SCHEMA_VERSION;
      return [];
    },
    inTransaction: async <T,>(work: (run: (sql: string) => Promise<{ value: string }[]>) => Promise<T>) => {
      ran.push('BEGIN');
      const result = await work(async (sql) => {
        ran.push(sql);
        if (sql.includes('select value from omega_meta')) return version === null ? [] : [{ value: version }];
        if (sql.includes('insert into omega_meta')) version = SCHEMA_VERSION;
        return [];
      });
      ran.push('COMMIT');
      return result;
    },
  };
}

describe('ensureSchema', () => {
  it('creates the tables on an empty database and records the version', async () => {
    const db = recorder(null, false);
    await ensureSchema(db);
    expect(db.ran.some((sql) => sql.includes('create table if not exists bots'))).toBe(true);
    expect(db.ran.some((sql) => sql.includes('insert into omega_meta'))).toBe(true);
  });

  it('changes nothing on a database that is already up to date', async () => {
    const db = recorder(SCHEMA_VERSION);
    await ensureSchema(db);
    expect(db.ran).toHaveLength(1);
    expect(db.ran[0]).toContain('select value from omega_meta');
  });

  it('upgrades a database that was set up by an older version', async () => {
    const db = recorder('0');
    await ensureSchema(db);
    expect(db.ran.some((sql) => sql.includes('alter table bots add column if not exists theme'))).toBe(true);
  });

  it('takes a lock before changing tables, so two starting instances take turns', async () => {
    const db = recorder(null, false);
    await ensureSchema(db);
    const lock = db.ran.findIndex((sql) => sql.includes('pg_advisory_xact_lock'));
    const create = db.ran.findIndex((sql) => sql.includes('create table if not exists bots'));
    expect(lock).toBeGreaterThan(-1);
    expect(lock).toBeLessThan(create);
  });

  it('does not repeat the change when another instance finished it while this one waited', async () => {
    const db = recorder(null, false);
    // The first look finds nothing; by the time the lock is held the version is there.
    const original = db.inTransaction;
    db.inTransaction = async (work) =>
      original(async (run) => work(async (sql) => (sql.includes('select value from omega_meta') ? [{ value: SCHEMA_VERSION }] : run(sql))));
    await ensureSchema(db);
    expect(db.ran.some((sql) => sql.includes('create table if not exists bots'))).toBe(false);
  });
});
