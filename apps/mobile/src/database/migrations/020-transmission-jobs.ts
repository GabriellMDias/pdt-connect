import type { Migration } from '@/src/database/types';

export const migration020CreateTransmissionJobs: Migration = {
  version: 20,
  name: 'create_persisted_transmission_jobs',
  up: async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS transmission_jobs (
        job_id TEXT PRIMARY KEY NOT NULL,
        routine_code TEXT NOT NULL,
        routine_label TEXT NOT NULL,
        event_type_prefix TEXT NOT NULL,
        aggregate_key_prefix TEXT,
        status TEXT NOT NULL CHECK (
          status IN (
            'pending',
            'running',
            'waiting_network',
            'retry',
            'cancelling',
            'success',
            'partial_success',
            'failed',
            'cancelled'
          )
        ),
        triggered_by_user_id INTEGER,
        store_id INTEGER NOT NULL,
        total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
        transmitted_items INTEGER NOT NULL DEFAULT 0 CHECK (transmitted_items >= 0),
        failed_items INTEGER NOT NULL DEFAULT 0 CHECK (failed_items >= 0),
        pending_items INTEGER NOT NULL DEFAULT 0 CHECK (pending_items >= 0),
        progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (
          progress_percent >= 0 AND progress_percent <= 100
        ),
        created_at TEXT NOT NULL,
        started_at TEXT,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        cancel_requested_at TEXT,
        cancelled_at TEXT,
        last_error TEXT,
        last_error_class TEXT NOT NULL DEFAULT 'none' CHECK (
          last_error_class IN (
            'none',
            'network',
            'timeout',
            'http_transient',
            'device_auth',
            'device_revoked',
            'validation',
            'permission',
            'conflict',
            'business',
            'sqlite',
            'unknown'
          )
        ),
        attempt_count INTEGER NOT NULL DEFAULT 0,
        next_attempt_at TEXT,
        execution_id TEXT,
        lock_owner TEXT,
        lock_expires_at TEXT,
        result_acknowledged_at TEXT,
        trigger_source TEXT NOT NULL DEFAULT 'user' CHECK (
          trigger_source IN ('user', 'auto_after_save')
        )
      );

      CREATE TABLE IF NOT EXISTS transmission_job_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL,
        local_item_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        routine_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (
          status IN (
            'pending',
            'transmitting',
            'transmitted',
            'retry',
            'failed',
            'cancelled'
          )
        ),
        attempt_count INTEGER NOT NULL DEFAULT 0,
        last_attempt_at TEXT,
        transmitted_at TEXT,
        remote_id TEXT,
        last_error TEXT,
        last_error_class TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (job_id) REFERENCES transmission_jobs(job_id) ON DELETE CASCADE,
        FOREIGN KEY (event_id) REFERENCES sync_outbox_events(event_id) ON DELETE CASCADE,
        UNIQUE (job_id, event_id)
      );

      CREATE INDEX IF NOT EXISTS idx_transmission_jobs_runnable
        ON transmission_jobs (status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS idx_transmission_jobs_history
        ON transmission_jobs (triggered_by_user_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_transmission_jobs_active_installation
        ON transmission_jobs ((1))
        WHERE status IN (
          'pending', 'running', 'waiting_network', 'retry', 'cancelling'
        );
      CREATE INDEX IF NOT EXISTS idx_transmission_job_items_job_status
        ON transmission_job_items (job_id, status, id);
      CREATE INDEX IF NOT EXISTS idx_transmission_job_items_event
        ON transmission_job_items (event_id, status);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_transmission_active_event
        ON transmission_job_items (event_id)
        WHERE status IN ('pending', 'transmitting', 'retry');
    `);
  },
};
