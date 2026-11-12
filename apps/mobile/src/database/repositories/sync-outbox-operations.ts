import type {
  ClaimSyncOutboxBatchInput,
  DatabaseExecutor,
  SyncOutboxEventFailureInput,
  SyncOutboxEventInsertInput,
  SyncOutboxEventRow,
  SyncOutboxEventSuccessInput,
} from '@/src/database/types';
import { normalizeTransmissionBatchSize } from '@/src/features/transmission/engine/transmission-policy';
import { STOCK_WRITE_OFFS } from '@/src/features/shared/stock-write-off/constants';

export const WRITE_OFF_EVENT_TYPES_SQL =
  `('${STOCK_WRITE_OFFS.breakage.eventType}', '${STOCK_WRITE_OFFS.loss.eventType}')`;

export const OUTBOX_RETRY_ALLOWED_SQL =
  `NOT (event_type IN ${WRITE_OFF_EVENT_TYPES_SQL} AND failure_class = 'permanent')`;

export const OUTBOX_AUTOMATIC_ALLOWED_SQL = `CASE
  WHEN event_type IN ${WRITE_OFF_EVENT_TYPES_SQL} AND attempt_count = 0
    THEN json_extract(payload_json, '$.manualTransmission') IS NOT 1
  ELSE 1
END`;

export async function insertSyncOutboxEventInExecutor(
  target: DatabaseExecutor,
  input: SyncOutboxEventInsertInput,
): Promise<void> {
  const revisionRow =
    input.authorizationRevision == null
      ? await target.getFirstAsync<{ authorization_revision: number }>(
          'SELECT authorization_revision FROM device_auth_state WHERE id = 1 LIMIT 1',
        )
      : null;

  await target.runAsync(
    `
      INSERT INTO sync_outbox_events (
        event_id,
        batch_id,
        event_type,
        aggregate_type,
        aggregate_key,
        store_id,
        user_id,
        device_id,
        authorization_revision,
        schema_version,
        payload_json,
        payload_hash,
        status,
        failure_class,
        attempt_count,
        last_attempt_at,
        next_attempt_at,
        locked_at,
        locked_by,
        lease_expires_at,
        last_http_status,
        last_error_code,
        last_error_message,
        server_ack_status,
        server_receipt_id,
        server_processed_at,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      input.eventId,
      input.batchId ?? null,
      input.eventType,
      input.aggregateType,
      input.aggregateKey,
      input.storeId,
      input.userId,
      input.deviceId,
      input.authorizationRevision ?? revisionRow?.authorization_revision ?? 0,
      input.schemaVersion,
      input.payloadJson,
      input.payloadHash,
      input.status ?? 'pending',
      input.failureClass ?? 'none',
      input.attemptCount ?? 0,
      input.lastAttemptAt ?? null,
      input.nextAttemptAt ?? null,
      input.lockedAt ?? null,
      input.lockedBy ?? null,
      input.leaseExpiresAt ?? null,
      input.lastHttpStatus ?? null,
      input.lastErrorCode ?? null,
      input.lastErrorMessage ?? null,
      input.serverAckStatus ?? null,
      input.serverReceiptId ?? null,
      input.serverProcessedAt ?? null,
      input.createdAt,
      input.updatedAt,
    ],
  );
}

export async function claimSyncOutboxBatchInTransaction(
  target: DatabaseExecutor,
  input: ClaimSyncOutboxBatchInput,
): Promise<SyncOutboxEventRow[]> {
  const batchLimit = normalizeTransmissionBatchSize(input.limit);
  const events = await target.getAllAsync<SyncOutboxEventRow>(
    `
      SELECT *
      FROM sync_outbox_events
      WHERE (? IS NULL OR user_id = ?)
        AND (? IS NULL OR store_id = ?)
        AND (? IS NULL OR event_type LIKE ?)
        AND (? IS NULL OR aggregate_key LIKE ?)
        AND (
          status = 'pending'
          OR status = 'failed'
        )
        AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        AND ${OUTBOX_RETRY_ALLOWED_SQL}
      ORDER BY created_at ASC, event_id ASC
      LIMIT ?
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
      input.claimedAt,
      batchLimit,
    ],
  );

  for (const event of events) {
    await target.runAsync(
      `
        UPDATE sync_outbox_events
        SET
          batch_id = ?,
          status = 'sending',
          attempt_count = attempt_count + 1,
          last_attempt_at = ?,
          locked_at = ?,
          locked_by = ?,
          lease_expires_at = ?,
          last_http_status = NULL,
          updated_at = ?
        WHERE event_id = ?
          AND status IN ('pending', 'failed')
      `,
      [
        input.batchId,
        input.claimedAt,
        input.claimedAt,
        input.lockedBy,
        input.leaseExpiresAt,
        input.claimedAt,
        event.event_id,
      ],
    );
  }

  return target.getAllAsync<SyncOutboxEventRow>(
    `
      SELECT *
      FROM sync_outbox_events
      WHERE batch_id = ? AND locked_by = ? AND status = 'sending'
      ORDER BY created_at ASC, event_id ASC
    `,
    [input.batchId, input.lockedBy],
  );
}

export async function getOldestRetransmittableSyncOutboxEventInExecutor(
  target: DatabaseExecutor,
  nowIso: string,
): Promise<SyncOutboxEventRow | null> {
  return target.getFirstAsync<SyncOutboxEventRow>(
    `
      SELECT *
      FROM sync_outbox_events
      WHERE (status = 'pending' OR status = 'failed')
        AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        AND ${OUTBOX_RETRY_ALLOWED_SQL}
        AND ${OUTBOX_AUTOMATIC_ALLOWED_SQL}
      ORDER BY created_at ASC, event_id ASC
      LIMIT 1
    `,
    [nowIso],
  );
}

export async function getNextDeferredSyncOutboxRetryAtInExecutor(
  target: DatabaseExecutor,
): Promise<string | null> {
  const row = await target.getFirstAsync<{ retry_at: string | null }>(
    `
      SELECT MIN(next_attempt_at) AS retry_at
      FROM sync_outbox_events
      WHERE status IN ('pending', 'failed')
        AND next_attempt_at IS NOT NULL
        AND ${OUTBOX_RETRY_ALLOWED_SQL}
        AND ${OUTBOX_AUTOMATIC_ALLOWED_SQL}
    `,
  );
  return row?.retry_at ?? null;
}

export async function recoverAbandonedSyncOutboxEventsInExecutor(
  target: DatabaseExecutor,
  nowIso: string,
): Promise<number> {
  const result = await target.runAsync(
    `
      UPDATE sync_outbox_events
      SET
        status = 'failed',
        failure_class = 'temporary',
        next_attempt_at = ?,
        locked_at = NULL,
        locked_by = NULL,
        lease_expires_at = NULL,
        last_error_code = 'outbox_lease_expired',
        last_error_message = 'Envio interrompido; o evento será reenviado com a mesma identificação.',
        updated_at = ?
      WHERE status = 'sending'
        AND (lease_expires_at IS NULL OR lease_expires_at <= ?)
    `,
    [nowIso, nowIso, nowIso],
  );
  return result.changes;
}

export async function markSyncOutboxEventSuccessInExecutor(
  target: DatabaseExecutor,
  input: SyncOutboxEventSuccessInput,
): Promise<number> {
  const result = await target.runAsync(
    `
      UPDATE sync_outbox_events
      SET
        status = 'success',
        failure_class = 'none',
        next_attempt_at = NULL,
        locked_at = NULL,
        locked_by = NULL,
        lease_expires_at = NULL,
        last_http_status = ?,
        last_error_code = NULL,
        last_error_message = NULL,
        server_ack_status = ?,
        server_receipt_id = ?,
        server_processed_at = ?,
        updated_at = ?
      WHERE event_id = ?
        AND status = 'sending'
    `,
    [
      input.httpStatus ?? null,
      input.ackStatus,
      input.receiptId ?? null,
      input.processedAt ?? null,
      input.updatedAt,
      input.eventId,
    ],
  );
  if (result.changes !== 1) {
    throw new Error(
      `Outbox ${input.eventId} não estava em sending para confirmar o ACK.`,
    );
  }
  return result.changes;
}

export async function markSyncOutboxEventFailureInExecutor(
  target: DatabaseExecutor,
  input: SyncOutboxEventFailureInput,
): Promise<number> {
  const result = await target.runAsync(
    `
      UPDATE sync_outbox_events
      SET
        status = 'failed',
        failure_class = ?,
        next_attempt_at = ?,
        locked_at = NULL,
        locked_by = NULL,
        lease_expires_at = NULL,
        last_http_status = ?,
        last_error_code = ?,
        last_error_message = ?,
        server_ack_status = ?,
        updated_at = ?
      WHERE event_id = ?
        AND status = 'sending'
    `,
    [
      input.failureClass,
      input.nextAttemptAt ?? null,
      input.httpStatus ?? null,
      input.errorCode ?? null,
      input.errorMessage ?? null,
      input.serverAckStatus ?? null,
      input.updatedAt,
      input.eventId,
    ],
  );
  if (result.changes !== 1) {
    throw new Error(
      `Outbox ${input.eventId} não estava em sending para registrar a falha.`,
    );
  }
  return result.changes;
}
