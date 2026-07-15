import type { Migration } from '@/src/database/types';
import { migration014CreateResilientSyncJobs } from '@/src/database/migrations/014-resilient-sync-jobs';

export const migration018AddSyncJobCancellation: Migration = {
  version: 18,
  name: 'add_sync_job_cooperative_cancellation',
  up: async (db) => {
    const existingTable = await db.getFirstAsync<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sync_jobs' LIMIT 1`,
    );
    if (!existingTable) {
      // Repara instalacoes antigas cujo PRAGMA user_version avancou sem que a
      // tabela da migration 014 tivesse sido efetivamente criada.
      await migration014CreateResilientSyncJobs.up(db);
    }

    await db.execAsync(`
      DROP INDEX IF EXISTS idx_sync_jobs_runnable;
      DROP INDEX IF EXISTS idx_sync_jobs_user_history;
      DROP INDEX IF EXISTS uq_sync_jobs_active_user;
      DROP INDEX IF EXISTS uq_sync_jobs_active_installation;

      ALTER TABLE sync_jobs RENAME TO sync_jobs_before_cancellation;

      CREATE TABLE sync_jobs (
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
            'cancelling',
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
        lease_expires_at TEXT,
        cancel_requested_at TEXT,
        result_acknowledged_at TEXT
      );

      INSERT INTO sync_jobs (
        job_id, job_type, reason, user_id, store_id, status, phase,
        total_operations, completed_operations, created_at, started_at,
        updated_at, completed_at, attempt_count, next_attempt_at,
        last_error_message, error_class, checkpoint_json, execution_id,
        lease_expires_at, cancel_requested_at, result_acknowledged_at
      )
      SELECT
        job_id, job_type, reason, user_id, store_id, status, phase,
        total_operations, completed_operations, created_at, started_at,
        updated_at, completed_at, attempt_count, next_attempt_at,
        last_error_message, error_class, checkpoint_json, execution_id,
        lease_expires_at, NULL,
        CASE
          WHEN status IN ('success', 'failed', 'cancelled')
          THEN COALESCE(completed_at, updated_at)
          ELSE NULL
        END
      FROM sync_jobs_before_cancellation;

      DROP TABLE sync_jobs_before_cancellation;

      CREATE INDEX idx_sync_jobs_runnable
        ON sync_jobs (status, next_attempt_at, created_at);
      CREATE INDEX idx_sync_jobs_user_history
        ON sync_jobs (user_id, created_at DESC);
    `);

    const consolidatedAt = new Date().toISOString();
    await db.runAsync(
      `
        UPDATE sync_jobs
        SET
          status = 'cancelled',
          completed_at = ?,
          updated_at = ?,
          execution_id = NULL,
          lease_expires_at = NULL,
          next_attempt_at = NULL,
          last_error_message = 'Job consolidado durante a atualizacao; a outbox permanece pendente.',
          result_acknowledged_at = ?
        WHERE status IN (
            'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
          )
          AND job_id <> COALESCE(
            (
              SELECT job_id
              FROM sync_jobs
              WHERE status IN (
                'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
              )
              ORDER BY created_at ASC, job_id ASC
              LIMIT 1
            ),
            ''
          )
      `,
      [consolidatedAt, consolidatedAt, consolidatedAt],
    );

    await db.execAsync(`
      CREATE UNIQUE INDEX uq_sync_jobs_active_installation
        ON sync_jobs ((1))
        WHERE status IN (
          'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
        );
    `);
  },
};
