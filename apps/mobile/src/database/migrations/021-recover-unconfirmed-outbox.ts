import type { Migration } from '@/src/database/types';

export const migration021RecoverUnconfirmedOutbox: Migration = {
  version: 21,
  name: 'recover_unconfirmed_outbox_events',
  up: async (db) => {
    await db.execAsync(`
      UPDATE sync_outbox_events
      SET status = CASE WHEN status = 'sending' THEN 'pending' ELSE 'failed' END,
          failure_class = CASE
            WHEN status = 'sending' THEN 'none'
            ELSE 'temporary'
          END,
          batch_id = NULL,
          locked_at = NULL,
          locked_by = NULL,
          lease_expires_at = NULL,
          next_attempt_at = NULL,
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status = 'sending'
         OR (status = 'failed' AND failure_class = 'permanent');

      UPDATE transmission_job_items
      SET status = 'cancelled',
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status IN ('pending', 'transmitting', 'retry')
        AND EXISTS (
          SELECT 1
          FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status <> 'success'
        )
        AND EXISTS (
          SELECT 1
          FROM transmission_jobs job
          WHERE job.job_id = transmission_job_items.job_id
            AND job.status IN ('success', 'partial_success', 'failed', 'cancelled')
        );

      UPDATE transmission_job_items
      SET status = 'retry',
          last_error_class = CASE
            WHEN last_error_class = 'none' THEN 'unknown'
            ELSE last_error_class
          END,
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status IN ('failed', 'transmitting')
        AND EXISTS (
          SELECT 1
          FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status <> 'success'
        )
        AND EXISTS (
          SELECT 1
          FROM transmission_jobs job
          WHERE job.job_id = transmission_job_items.job_id
            AND job.status IN (
              'pending', 'running', 'waiting_network', 'retry', 'cancelling'
            )
        );

      UPDATE transmission_jobs
      SET status = CASE WHEN status = 'cancelling' THEN status ELSE 'retry' END,
          failed_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status = 'failed'
          ),
          pending_items = (
            SELECT COUNT(*) FROM transmission_job_items item
            WHERE item.job_id = transmission_jobs.job_id
              AND item.status IN ('pending', 'transmitting', 'retry')
          ),
          next_attempt_at = NULL,
          execution_id = NULL,
          lock_owner = NULL,
          lock_expires_at = NULL,
          updated_at = MAX(updated_at, STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling');

      CREATE INDEX IF NOT EXISTS idx_sync_outbox_retry_eligible
        ON sync_outbox_events (
          status,
          next_attempt_at,
          store_id,
          event_type,
          created_at,
          event_id
        );
    `);
  },
};
