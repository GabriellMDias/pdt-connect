import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

type TableInfoRow = { name: string };

async function ensureColumn(
  db: SQLiteDatabase,
  table: string,
  name: string,
  definition: string,
): Promise<void> {
  const columns = await db.getAllAsync<TableInfoRow>(`PRAGMA table_info(${table})`);
  if (!columns.some((column) => column.name === name)) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition};`);
  }
}

export const migration017CreateDeviceAuthAndOfflineUsers: Migration = {
  version: 17,
  name: 'create_device_auth_and_offline_users',
  up: async (db) => {
    await ensureColumn(db, 'auth_users', 'active', 'INTEGER NOT NULL DEFAULT 1');
    await ensureColumn(db, 'auth_users', 'mobile_enabled', 'INTEGER NOT NULL DEFAULT 1');
    await ensureColumn(db, 'auth_users', 'credential_version', 'TEXT');
    await ensureColumn(db, 'auth_users', 'credential_algorithm', 'TEXT');
    await ensureColumn(db, 'auth_users', 'credential_parameters', 'TEXT');
    await ensureColumn(db, 'auth_users', 'credential_salt', 'TEXT');
    await ensureColumn(db, 'auth_users', 'credential_verifier', 'TEXT');
    await ensureColumn(db, 'auth_users', 'credential_updated_at', 'TEXT');
    await ensureColumn(db, 'auth_users', 'deleted_at', 'TEXT');
    await ensureColumn(
      db,
      'sync_outbox_events',
      'authorization_revision',
      'INTEGER NOT NULL DEFAULT 0',
    );

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS device_auth_state (
        id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
        device_id TEXT,
        installation_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (
          status IN ('NOT_PROVISIONED', 'ACTIVE', 'REAUTH_REQUIRED', 'REVOKED')
        ),
        provisioned_at TEXT,
        authorization_revision INTEGER NOT NULL DEFAULT 0,
        last_bootstrap_cursor TEXT,
        last_sync_at TEXT,
        last_operator_user_id INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS offline_login_attempts (
        normalized_username TEXT PRIMARY KEY NOT NULL,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        last_failed_at TEXT,
        blocked_until TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_audit_events (
        id TEXT PRIMARY KEY NOT NULL,
        event_type TEXT NOT NULL,
        user_id INTEGER,
        details_json TEXT,
        created_at TEXT NOT NULL,
        synced_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_auth_users_offline_login
        ON auth_users (login_normalized, active, mobile_enabled, deleted_at);
      CREATE INDEX IF NOT EXISTS idx_auth_audit_events_pending
        ON auth_audit_events (synced_at, created_at);
    `);

    const installation = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_meta WHERE key = 'sync.device_id' LIMIT 1",
    );
    const now = new Date().toISOString();
    await db.runAsync(
      `
        INSERT INTO device_auth_state (
          id, installation_id, status, authorization_revision, updated_at
        ) VALUES (1, ?, 'NOT_PROVISIONED', 0, ?)
        ON CONFLICT(id) DO NOTHING
      `,
      [installation?.value ?? '', now],
    );

    // Tokens de usuario deixam de ser persistidos no SQLite. O token atual sera
    // restaurado no SecureStore em logins online posteriores.
    await db.runAsync('UPDATE auth_sessions SET token = NULL, token_expires_at = NULL');
    // O hash bcrypt original nao deve continuar disponivel para login local.
    await db.runAsync("UPDATE auth_users SET password_hash = ''");
  },
};
