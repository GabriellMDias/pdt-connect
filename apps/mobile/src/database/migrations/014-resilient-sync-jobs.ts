import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

type TableInfoRow = {
  name: string;
};

async function hasColumn(
  db: SQLiteDatabase,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const rows = await db.getAllAsync<TableInfoRow>(`PRAGMA table_info(${tableName})`);
  return rows.some((row) => row.name === columnName);
}

export const migration014CreateResilientSyncJobs: Migration = {
  version: 14,
  name: 'create_resilient_sync_jobs',
  up: async (db) => {
    if (!(await hasColumn(db, 'sync_outbox_events', 'lease_expires_at'))) {
      await db.execAsync(
        'ALTER TABLE sync_outbox_events ADD COLUMN lease_expires_at TEXT;',
      );
    }

    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS sync_jobs (
        job_id TEXT PRIMARY KEY NOT NULL,
        job_type TEXT NOT NULL CHECK (job_type IN ('full', 'push')),
        reason TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        store_id INTEGER,
        status TEXT NOT NULL CHECK (
          status IN (
            'pending',
            'running',
            'waiting_network',
            'waiting_auth',
            'retry',
            'success',
            'failed',
            'cancelled'
          )
        ),
        phase TEXT NOT NULL,
        total_operations INTEGER NOT NULL DEFAULT 0,
        completed_operations INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        started_at TEXT,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT,
        last_error_message TEXT,
        error_class TEXT NOT NULL DEFAULT 'none' CHECK (
          error_class IN (
            'none',
            'network',
            'timeout',
            'http_transient',
            'http_permanent',
            'auth',
            'conflict',
            'validation',
            'sqlite',
            'unknown'
          )
        ),
        checkpoint_json TEXT,
        execution_id TEXT,
        lease_expires_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_sync_jobs_runnable
        ON sync_jobs (status, next_attempt_at, created_at);

      CREATE INDEX IF NOT EXISTS idx_sync_jobs_user_history
        ON sync_jobs (user_id, created_at DESC);

      CREATE UNIQUE INDEX IF NOT EXISTS uq_sync_jobs_active_user
        ON sync_jobs (user_id)
        WHERE status IN (
          'pending',
          'running',
          'waiting_network',
          'waiting_auth',
          'retry'
        );

      CREATE INDEX IF NOT EXISTS idx_sync_outbox_events_lease
        ON sync_outbox_events (status, lease_expires_at);
    `);

    const recoveredAt = new Date().toISOString();
    await db.runAsync(
      `
        UPDATE sync_outbox_events
        SET
          status = 'failed',
          failure_class = 'temporary',
          next_attempt_at = ?,
          locked_at = NULL,
          locked_by = NULL,
          lease_expires_at = NULL,
          last_error_code = 'legacy_lock_recovered',
          last_error_message = 'Envio interrompido antes da atualizacao do aplicativo.',
          updated_at = ?
        WHERE status = 'sending'
      `,
      [recoveredAt, recoveredAt],
    );
  },
};
