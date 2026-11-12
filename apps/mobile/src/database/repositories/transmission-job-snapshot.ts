import type {
  DatabaseExecutor,
  SyncOutboxEventRow,
  TransmissionJobRow,
  TransmissionSnapshotInput,
} from '@/src/database/types';
import {
  calculateTransmissionPendingItems,
  calculateTransmissionProgress,
  isActiveTransmissionStatus,
} from '@/src/features/transmission/engine/transmission-policy';
import { recoverTransmissionStateInExecutor } from '@/src/database/repositories/transmission-recovery';
import { OUTBOX_AUTOMATIC_ALLOWED_SQL, OUTBOX_RETRY_ALLOWED_SQL, WRITE_OFF_EVENT_TYPES_SQL } from '@/src/database/repositories/sync-outbox-operations';

export async function updateTransmissionJobCounters(
  transaction: DatabaseExecutor,
  jobId: string,
  updatedAt: string,
): Promise<TransmissionJobRow> {
  const counters = await transaction.getFirstAsync<{
    total_items: number;
    transmitted_items: number;
    failed_items: number;
  }>(
    `
      SELECT
        COUNT(*) AS total_items,
        SUM(CASE WHEN status = 'transmitted' THEN 1 ELSE 0 END) AS transmitted_items,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_items
      FROM transmission_job_items
      WHERE job_id = ?
    `,
    [jobId],
  );
  const total = Number(counters?.total_items ?? 0);
  const transmitted = Number(counters?.transmitted_items ?? 0);
  const failed = Number(counters?.failed_items ?? 0);
  const pending = calculateTransmissionPendingItems(total, transmitted, failed);

  await transaction.runAsync(
    `
      UPDATE transmission_jobs
      SET total_items = ?, transmitted_items = ?, failed_items = ?,
          pending_items = ?, progress_percent = ?, updated_at = ?
      WHERE job_id = ?
    `,
    [
      total,
      transmitted,
      failed,
      pending,
      calculateTransmissionProgress(transmitted, total),
      updatedAt,
      jobId,
    ],
  );

  const job = await transaction.getFirstAsync<TransmissionJobRow>(
    'SELECT * FROM transmission_jobs WHERE job_id = ? LIMIT 1',
    [jobId],
  );
  if (!job) throw new Error('O job de transmissão não foi encontrado.');
  return job;
}

export async function createTransmissionJobSnapshotInTransaction(
  transaction: DatabaseExecutor,
  input: TransmissionSnapshotInput,
): Promise<{
  job: TransmissionJobRow | null;
  created: boolean;
  queuedBehindSync: boolean;
}> {
  await recoverTransmissionStateInExecutor(transaction, input.createdAt);

  await transaction.runAsync(
    `
      UPDATE transmission_job_items
      SET status = 'cancelled', updated_at = ?
      WHERE status IN ('pending', 'transmitting', 'retry')
        AND EXISTS (
          SELECT 1 FROM transmission_jobs terminal_job
          WHERE terminal_job.job_id = transmission_job_items.job_id
            AND terminal_job.status IN ('success', 'partial_success', 'failed', 'cancelled')
        )
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status <> 'success'
        )
    `,
    [input.createdAt],
  );

  const existing = await transaction.getFirstAsync<TransmissionJobRow>(
    `
      SELECT * FROM transmission_jobs
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
      ORDER BY created_at ASC
      LIMIT 1
    `,
  );
  if (existing && isActiveTransmissionStatus(existing.status)) {
    const sameScope =
      existing.store_id === input.storeId &&
      existing.event_type_prefix === input.eventTypePrefix &&
      existing.aggregate_key_prefix === (input.aggregateKeyPrefix ?? null);
    if (!sameScope) {
      return { job: existing, created: false, queuedBehindSync: false };
    }
  }

  const activeSync = await transaction.getFirstAsync<{ job_id: string }>(
    `
      SELECT job_id FROM sync_jobs
      WHERE status IN ('pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling')
      ORDER BY created_at ASC
      LIMIT 1
    `,
  );

  const events = await transaction.getAllAsync<SyncOutboxEventRow>(
    `
      SELECT o.*
      FROM sync_outbox_events o
      WHERE o.store_id = ?
        AND o.event_type LIKE ?
        AND (? IS NULL OR o.aggregate_key LIKE ?)
        AND o.status IN ('pending', 'sending', 'failed')
        AND ${OUTBOX_RETRY_ALLOWED_SQL}
        AND (
          o.event_type NOT IN ${WRITE_OFF_EVENT_TYPES_SQL}
          OR (? = 'user' AND o.user_id = ?)
          OR (? = 'auto_after_save' AND ${OUTBOX_AUTOMATIC_ALLOWED_SQL})
        )
        AND (
          o.status <> 'failed'
          OR o.next_attempt_at IS NULL
          OR o.next_attempt_at <= ?
        )
        AND NOT EXISTS (
          SELECT 1
          FROM transmission_job_items item
          JOIN transmission_jobs job ON job.job_id = item.job_id
          WHERE item.event_id = o.event_id
            AND job.status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
        )
      ORDER BY o.created_at ASC, o.event_id ASC
    `,
    [
      input.storeId,
      `${input.eventTypePrefix}%`,
      input.aggregateKeyPrefix ?? null,
      input.aggregateKeyPrefix ? `${input.aggregateKeyPrefix}%` : null,
      input.triggerSource,
      input.triggeredByUserId ?? null,
      input.triggerSource,
      input.createdAt,
    ],
  );
  if (events.length === 0) {
    return {
      job: existing ?? null,
      created: false,
      queuedBehindSync: Boolean(activeSync),
    };
  }

  const jobId = existing?.job_id ?? input.jobId;
  if (!existing) {
    await transaction.runAsync(
      `
        INSERT INTO transmission_jobs (
          job_id, routine_code, routine_label, event_type_prefix,
          aggregate_key_prefix, status, triggered_by_user_id, store_id,
          total_items, transmitted_items, failed_items, pending_items,
          progress_percent, created_at, updated_at, last_error_class,
          trigger_source
        ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, 0, ?, 0, ?, ?, 'none', ?)
      `,
      [
        jobId,
        input.routineCode,
        input.routineLabel,
        input.eventTypePrefix,
        input.aggregateKeyPrefix ?? null,
        input.triggeredByUserId ?? null,
        input.storeId,
        events.length,
        events.length,
        input.createdAt,
        input.createdAt,
        input.triggerSource,
      ],
    );
  }

  for (const event of events) {
    await transaction.runAsync(
      `
        INSERT INTO transmission_job_items (
          job_id, local_item_id, event_id, routine_code, status,
          attempt_count, last_error_class, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'pending', 0, 'none', ?, ?)
      `,
      [
        jobId,
        event.aggregate_key,
        event.event_id,
        input.routineCode,
        input.createdAt,
        input.createdAt,
      ],
    );
  }

  const job = existing
    ? await updateTransmissionJobCounters(transaction, jobId, input.createdAt)
    : await transaction.getFirstAsync<TransmissionJobRow>(
        'SELECT * FROM transmission_jobs WHERE job_id = ? LIMIT 1',
        [jobId],
      );
  if (!job) throw new Error('O snapshot da transmissão não foi persistido.');
  return { job, created: !existing, queuedBehindSync: Boolean(activeSync) };
}
