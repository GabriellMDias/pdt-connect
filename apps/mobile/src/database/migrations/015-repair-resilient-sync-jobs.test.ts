import assert from 'node:assert/strict';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration015RepairResilientSyncJobs } from '@/src/database/migrations/015-repair-resilient-sync-jobs';

test('migration 015 recria sync_jobs quando user_version e schema divergem', async () => {
  const executedSql: string[] = [];
  const db = {
    getAllAsync: async () => [{ name: 'event_id' }],
    execAsync: async (sql: string) => {
      executedSql.push(sql);
    },
    runAsync: async () => ({ changes: 0, lastInsertRowId: 0 }),
  } as unknown as SQLiteDatabase;

  await migration015RepairResilientSyncJobs.up(db);

  assert.equal(
    executedSql.some((sql) => sql.includes('ALTER TABLE sync_outbox_events')),
    true,
  );
  assert.equal(
    executedSql.some((sql) => sql.includes('CREATE TABLE IF NOT EXISTS sync_jobs')),
    true,
  );
});
