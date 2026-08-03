import assert from 'node:assert/strict';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration019AddSyncOperationProgress } from './019-sync-operation-progress';

test('migration 019 adiciona origem manual e progresso persistente por operacao', async () => {
  const executed: string[] = [];
  const db = {
    getFirstAsync: async () => ({ name: 'sync_jobs' }),
    getAllAsync: async () => [],
    execAsync: async (sql: string) => {
      executed.push(sql);
    },
  } as unknown as SQLiteDatabase;

  await migration019AddSyncOperationProgress.up(db);

  const sql = executed.join('\n');
  assert.match(sql, /trigger_source TEXT NOT NULL DEFAULT 'user'/);
  assert.match(sql, /CHECK \(trigger_source = 'user'\)/);
  assert.match(sql, /operation_progress_json TEXT NOT NULL DEFAULT '\[\]'/);
});

test('migration 019 recompõe todas as versões quando sync_jobs está ausente', async () => {
  const executed: string[] = [];
  const db = {
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    execAsync: async (sql: string) => {
      executed.push(sql);
    },
    runAsync: async () => ({ changes: 0, lastInsertRowId: 0 }),
  } as unknown as SQLiteDatabase;

  await migration019AddSyncOperationProgress.up(db);

  const sql = executed.join('\n');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS sync_jobs/);
  assert.match(sql, /cancel_requested_at TEXT/);
  assert.match(sql, /trigger_source TEXT NOT NULL DEFAULT 'user'/);
  assert.match(sql, /operation_progress_json TEXT NOT NULL DEFAULT '\[\]'/);
});
