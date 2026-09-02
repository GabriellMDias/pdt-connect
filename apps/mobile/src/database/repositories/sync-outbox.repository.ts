import type {
  ClaimSyncOutboxBatchInput,
  DatabaseExecutor,
  SyncFailureClass,
  SyncOutboxEventFailureInput,
  SyncOutboxEventInsertInput,
  SyncOutboxEventRow,
  SyncOutboxEventSuccessInput,
  SyncOutboxEventStatus,
} from '@/src/database/types';
import {
  runInTransaction,
  runSerializedDatabaseWrite,
} from '@/src/database/client';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import {
  claimSyncOutboxBatchInTransaction,
  getNextDeferredSyncOutboxRetryAtInExecutor,
  getOldestRetransmittableSyncOutboxEventInExecutor,
  insertSyncOutboxEventInExecutor,
  markSyncOutboxEventFailureInExecutor,
  markSyncOutboxEventSuccessInExecutor,
  recoverAbandonedSyncOutboxEventsInExecutor,
} from '@/src/database/repositories/sync-outbox-operations';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

export async function insertSyncOutboxEvent(
  input: SyncOutboxEventInsertInput,
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);
  await runSerializedDatabaseWrite(executor, (target) =>
    insertSyncOutboxEventInExecutor(target, input),
  );
}

export async function getSyncOutboxEventById(
  eventId: string,
  db?: DatabaseExecutor,
): Promise<SyncOutboxEventRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<SyncOutboxEventRow>(
    `
      SELECT *
      FROM sync_outbox_events
      WHERE event_id = ?
      LIMIT 1
    `,
    [eventId],
  );
}

export async function countSyncOutboxEventsByStatus(
  status: SyncOutboxEventStatus,
  failureClass?: SyncFailureClass,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);

  const row = await executor.getFirstAsync<{ total: number }>(
    failureClass
      ? `
          SELECT COUNT(*) AS total
          FROM sync_outbox_events
          WHERE status = ? AND failure_class = ?
        `
      : `
          SELECT COUNT(*) AS total
          FROM sync_outbox_events
          WHERE status = ?
        `,
    failureClass ? [status, failureClass] : [status],
  );

  return Number(row?.total ?? 0);
}

export async function countPendingSyncOutboxEvents(
  input: {
    userId?: number | null;
    storeId?: number | null;
    eventTypePrefix?: string | null;
    aggregateKeyPrefix?: string | null;
  },
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE (? IS NULL OR user_id = ?)
        AND (? IS NULL OR store_id = ?)
        AND (? IS NULL OR event_type LIKE ?)
        AND (? IS NULL OR aggregate_key LIKE ?)
        AND (
          status = 'pending'
          OR status = 'failed'
          OR status = 'sending'
        )
    `,
    [
      input.userId ?? null,
      input.userId ?? null,
      input.storeId ?? null,
      input.storeId ?? null,
      input.eventTypePrefix ?? null,
      input.eventTypePrefix ? `${input.eventTypePrefix}%` : null,
      input.aggregateKeyPrefix ?? null,
      input.aggregateKeyPrefix ? `${input.aggregateKeyPrefix}%` : null,
    ],
  );
  return Number(row?.total ?? 0);
}

export async function countPermanentSyncOutboxFailures(
  input: {
    userId?: number | null;
    storeId?: number | null;
    eventTypePrefix?: string | null;
    aggregateKeyPrefix?: string | null;
  },
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE (? IS NULL OR user_id = ?)
        AND (? IS NULL OR store_id = ?)
        AND (? IS NULL OR event_type LIKE ?)
        AND (? IS NULL OR aggregate_key LIKE ?)
        AND status = 'failed'
        AND failure_class = 'permanent'
    `,
    [
      input.userId ?? null,
      input.userId ?? null,
      input.storeId ?? null,
      input.storeId ?? null,
      input.eventTypePrefix ?? null,
      input.eventTypePrefix ? `${input.eventTypePrefix}%` : null,
      input.aggregateKeyPrefix ?? null,
      input.aggregateKeyPrefix ? `${input.aggregateKeyPrefix}%` : null,
    ],
  );
  return Number(row?.total ?? 0);
}

export async function claimSyncOutboxBatch(
  input: ClaimSyncOutboxBatchInput,
  db?: DatabaseExecutor,
): Promise<SyncOutboxEventRow[]> {
  const executor = await resolveExecutor(db);

  if (db) {
    return claimSyncOutboxBatchInTransaction(executor, input);
  }

  return runInTransaction(executor, (transaction) =>
    claimSyncOutboxBatchInTransaction(transaction, input),
  );
}

export async function getOldestRetransmittableSyncOutboxEvent(
  nowIso: string,
  db?: DatabaseExecutor,
): Promise<SyncOutboxEventRow | null> {
  const executor = await resolveExecutor(db);
  return getOldestRetransmittableSyncOutboxEventInExecutor(executor, nowIso);
}

export async function getNextDeferredSyncOutboxRetryAt(
  db?: DatabaseExecutor,
): Promise<string | null> {
  const executor = await resolveExecutor(db);
  return getNextDeferredSyncOutboxRetryAtInExecutor(executor);
}

export async function markSyncOutboxEventSuccess(
  input: SyncOutboxEventSuccessInput,
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);

  await runSerializedDatabaseWrite(executor, (target) =>
    markSyncOutboxEventSuccessInExecutor(target, input),
  );
}

export async function markSyncOutboxEventFailure(
  input: SyncOutboxEventFailureInput,
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);

  await runSerializedDatabaseWrite(executor, (target) =>
    markSyncOutboxEventFailureInExecutor(target, input),
  );
}

export async function releaseSyncOutboxBatchForCancellation(
  batchId: string,
  updatedAt: string,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const result = await runSerializedDatabaseWrite(executor, (target) => target.runAsync(
    `
      UPDATE sync_outbox_events
      SET
        status = 'pending',
        batch_id = NULL,
        locked_at = NULL,
        locked_by = NULL,
        lease_expires_at = NULL,
        next_attempt_at = NULL,
        last_error_code = 'sync_cancelled_before_upload',
        last_error_message = 'O envio foi cancelado antes da confirmação do lote.',
        updated_at = ?
      WHERE batch_id = ? AND status = 'sending'
    `,
    [updatedAt, batchId],
  ));
  return result.changes;
}

export async function recoverAbandonedSyncOutboxEvents(
  nowIso: string,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  return runSerializedDatabaseWrite(executor, (target) =>
    recoverAbandonedSyncOutboxEventsInExecutor(target, nowIso),
  );
}

export async function deleteSyncOutboxEventById(
  eventId: string,
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);

  await runSerializedDatabaseWrite(executor, (target) => target.runAsync(
    `
      DELETE FROM sync_outbox_events
      WHERE event_id = ?
    `,
    [eventId],
  ));
}
