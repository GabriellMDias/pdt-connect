import assert from 'node:assert/strict';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration018AddSyncJobCancellation } from './018-sync-job-cancellation';

function fakeDatabase(syncJobsExists: boolean) {
  const executed: { sql: string; params?: unknown[] }[] = [];
  const db = {
    getAllAsync: async () => [],
    getFirstAsync: async (sql: string) =>
      sql.includes("name = 'sync_jobs'") && syncJobsExists
        ? { name: 'sync_jobs' }
        : null,
    execAsync: async (sql: string) => {
      executed.push({ sql });
    },
    runAsync: async (sql: string, params?: unknown[]) => {
      executed.push({ sql, params });
      return { changes: 1, lastInsertRowId: 0 };
    },
  } as unknown as SQLiteDatabase;
  return { db, executed };
}

test('migration 018 adiciona cancelamento persistente e lock global', async () => {
  const { db, executed } = fakeDatabase(true);

  await migration018AddSyncJobCancellation.up(db);

  const sql = executed.map((entry) => entry.sql).join('\n');
  assert.match(sql, /'cancelling'/);
  assert.match(sql, /cancel_requested_at TEXT/);
  assert.match(sql, /result_acknowledged_at TEXT/);
  assert.match(sql, /CREATE UNIQUE INDEX uq_sync_jobs_active_installation/);
  assert.match(sql, /ON sync_jobs \(\(1\)\)/);
  assert.match(sql, /Job consolidado durante a atualizacao/);
  assert.doesNotMatch(sql, /DELETE FROM sync_outbox_events/);
});

test('migration 018 repara instalacao antiga sem sync_jobs antes de atualizar', async () => {
  const { db, executed } = fakeDatabase(false);

  await migration018AddSyncJobCancellation.up(db);

  const sql = executed.map((entry) => entry.sql).join('\n');
  const legacyCreate = sql.indexOf('CREATE TABLE IF NOT EXISTS sync_jobs');
  const cancellationRename = sql.indexOf(
    'ALTER TABLE sync_jobs RENAME TO sync_jobs_before_cancellation',
  );
  assert.ok(legacyCreate >= 0);
  assert.ok(cancellationRename > legacyCreate);
  assert.match(sql, /cancel_requested_at TEXT/);
});
