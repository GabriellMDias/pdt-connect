import assert from 'node:assert/strict';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration017CreateDeviceAuthAndOfflineUsers } from './017-device-auth-and-offline-users';

test('migration 017 cria identidade do dispositivo sem persistir segredos no SQLite', async () => {
  const executed: { sql: string; params?: unknown[] }[] = [];
  const db = {
    getAllAsync: async () => [],
    getFirstAsync: async (sql: string) =>
      sql.includes("key = 'sync.device_id'")
        ? { value: '118fcaf8-49ab-451e-9a3f-af38f35ae24e' }
        : null,
    execAsync: async (sql: string) => {
      executed.push({ sql });
    },
    runAsync: async (sql: string, params?: unknown[]) => {
      executed.push({ sql, params });
      return { changes: 1, lastInsertRowId: 0 };
    },
  } as unknown as SQLiteDatabase;

  await migration017CreateDeviceAuthAndOfflineUsers.up(db);

  const allSql = executed.map((entry) => entry.sql).join('\n');
  assert.match(allSql, /CREATE TABLE IF NOT EXISTS device_auth_state/);
  assert.match(allSql, /CREATE TABLE IF NOT EXISTS offline_login_attempts/);
  assert.match(allSql, /CREATE TABLE IF NOT EXISTS auth_audit_events/);
  assert.match(allSql, /UPDATE auth_sessions SET token = NULL/);
  assert.match(allSql, /UPDATE auth_users SET password_hash = ''/);
  assert.doesNotMatch(allSql, /deviceRefreshToken|verifierKey/);
  assert.doesNotMatch(allSql, /DELETE FROM sync_outbox_events/);
});
