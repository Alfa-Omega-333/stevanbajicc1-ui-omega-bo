// Test utility: the database the tests run against. In-memory by default;
// set TEST_DATABASE_URL to run the same tests against a real Postgres.
import { createPgliteDb, createPostgresDb, type Db } from './client';

export function createTestDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  return url ? createPostgresDb(url) : createPgliteDb();
}
