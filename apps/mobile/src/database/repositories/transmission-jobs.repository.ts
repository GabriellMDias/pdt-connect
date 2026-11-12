import { runInTransaction, runSerializedDatabaseWrite } from '@/src/database/client';
import type {
  DatabaseExecutor,
  SyncOutboxEventRow,
  TransmissionErrorClass,
  TransmissionJobRow,
  TransmissionSnapshotInput,
} from '@/src/database/types';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import {
  indexUnequivocalTransmissionAcknowledgements,
  normalizeTransmissionBatchSize,
  resolveTransmissionAcknowledgement,
  resolveTransmissionTerminalStatus,
} from '@/src/features/transmission/engine/transmission-policy';
import type { RemoteMobileSyncAcknowledgement } from '@/src/features/mobile-sync/types';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';
import {
  markSyncOutboxEventFailure,
  markSyncOutboxEventSuccess,
} from '@/src/database/repositories/sync-outbox.repository';
import {
  createTransmissionJobSnapshotInTransaction,
  updateTransmissionJobCounters as updateJobCounters,
} from '@/src/database/repositories/transmission-job-snapshot';
import {
  recoverTransmissionStateInExecutor,
  type TransmissionRecoverySummary,
} from '@/src/database/repositories/transmission-recovery';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

export async function createTransmissionJobSnapshot(
  input: TransmissionSnapshotInput,
): Promise<{ job: TransmissionJobRow | null; created: boolean; queuedBehindSync: boolean }> {
  const db = await getReadyDatabase();
  return runInTransaction(db, (transaction) =>
    createTransmissionJobSnapshotInTransaction(transaction, input),
  );
}

export async function getTransmissionJobById(
  jobId: string,
  db?: DatabaseExecutor,
): Promise<TransmissionJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<TransmissionJobRow>(
    'SELECT * FROM transmission_jobs WHERE job_id = ? LIMIT 1',
    [jobId],
  );
}

export async function getVisibleTransmissionJob(
  db?: DatabaseExecutor,
): Promise<TransmissionJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<TransmissionJobRow>(
    `
      SELECT * FROM transmission_jobs
      WHERE trigger_source = 'user'
        AND (
          status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
          OR (
            status IN ('success', 'partial_success', 'failed', 'cancelled')
            AND result_acknowledged_at IS NULL
          )
        )
      ORDER BY
        CASE WHEN status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
          THEN 0 ELSE 1 END,
        created_at DESC
      LIMIT 1
    `,
  );
}

export async function getActiveTransmissionJob(
  db?: DatabaseExecutor,
): Promise<TransmissionJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<TransmissionJobRow>(
    `
      SELECT * FROM transmission_jobs
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
      ORDER BY created_at ASC
      LIMIT 1
    `,
  );
}

export async function getLiveTransmissionExecution(
  nowIso: string,
  db?: DatabaseExecutor,
): Promise<TransmissionJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<TransmissionJobRow>(
    `
      SELECT * FROM transmission_jobs
      WHERE status IN ('running', 'cancelling')
        AND execution_id IS NOT NULL
        AND lock_expires_at IS NOT NULL
        AND lock_expires_at > ?
      ORDER BY created_at ASC
      LIMIT 1
    `,
    [nowIso],
  );
}

export async function recoverTransmissionState(
  nowIso: string,
): Promise<TransmissionRecoverySummary> {
  const db = await getReadyDatabase();
  return runInTransaction(db, (transaction) =>
    recoverTransmissionStateInExecutor(transaction, nowIso),
  );
}

export async function recoverAbandonedTransmissionJobs(
  nowIso: string,
): Promise<number> {
  return (await recoverTransmissionState(nowIso)).recoveredRunningJobs;
}

async function reconcileAlreadyResolvedItems(
  transaction: DatabaseExecutor,
  jobId: string,
  updatedAt: string,
): Promise<void> {
  await transaction.runAsync(
    `
      UPDATE transmission_job_items
      SET
        status = 'transmitted',
        transmitted_at = COALESCE(transmitted_at, (
          SELECT COALESCE(o.server_processed_at, o.updated_at)
          FROM sync_outbox_events o WHERE o.event_id = transmission_job_items.event_id
        )),
        remote_id = COALESCE(remote_id, (
          SELECT o.server_receipt_id
          FROM sync_outbox_events o WHERE o.event_id = transmission_job_items.event_id
        )),
        last_error = NULL,
        last_error_class = 'none',
        updated_at = ?
      WHERE job_id = ?
        AND status <> 'transmitted'
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events o
          WHERE o.event_id = transmission_job_items.event_id AND o.status = 'success'
        )
    `,
    [updatedAt, jobId],
  );
  await transaction.runAsync(
    `
      UPDATE sync_outbox_events
      SET failure_class = 'temporary',
          next_attempt_at = COALESCE(next_attempt_at, ?),
          updated_at = ?
      WHERE status = 'failed'
        AND failure_class = 'permanent'
        AND event_id IN (
          SELECT event_id FROM transmission_job_items WHERE job_id = ?
        )
    `,
    [updatedAt, updatedAt, jobId],
  );
  await transaction.runAsync(
    `
      UPDATE transmission_job_items
      SET
        status = 'retry',
        last_error = (
          SELECT o.last_error_message FROM sync_outbox_events o
          WHERE o.event_id = transmission_job_items.event_id
        ),
        last_error_class = 'business',
        updated_at = ?
      WHERE job_id = ?
        AND status <> 'transmitted'
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events o
          WHERE o.event_id = transmission_job_items.event_id
            AND o.status = 'failed'
        )
    `,
    [updatedAt, jobId],
  );
}

export async function claimTransmissionJob(payload: {
  jobId: string;
  executionId: string;
  claimedAt: string;
  lockExpiresAt: string;
}): Promise<TransmissionJobRow | null> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const activeSync = await transaction.getFirstAsync<{ job_id: string }>(
      `
        SELECT job_id FROM sync_jobs
        WHERE status IN ('pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling')
        LIMIT 1
      `,
    );
    if (activeSync) return null;

    const current = await getTransmissionJobById(payload.jobId, transaction);
    if (!current || current.status === 'cancelling') return null;
    if (
      !['pending', 'waiting_network', 'retry', 'running'].includes(current.status) ||
      (current.next_attempt_at && current.next_attempt_at > payload.claimedAt) ||
      (current.status === 'running' &&
        current.lock_expires_at && current.lock_expires_at > payload.claimedAt)
    ) {
      return null;
    }

    await reconcileAlreadyResolvedItems(transaction, payload.jobId, payload.claimedAt);
    await updateJobCounters(transaction, payload.jobId, payload.claimedAt);
    const result = await transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = 'running', started_at = COALESCE(started_at, ?),
            updated_at = ?, attempt_count = attempt_count + 1,
            next_attempt_at = NULL, last_error = NULL, last_error_class = 'none',
            execution_id = ?, lock_owner = ?, lock_expires_at = ?
        WHERE job_id = ?
          AND status IN ('pending', 'waiting_network', 'retry', 'running')
      `,
      [
        payload.claimedAt,
        payload.claimedAt,
        payload.executionId,
        payload.executionId,
        payload.lockExpiresAt,
        payload.jobId,
      ],
    );
    if (result.changes !== 1) return null;
    return getTransmissionJobById(payload.jobId, transaction);
  });
}

export async function claimTransmissionBatch(payload: {
  jobId: string;
  executionId: string;
  batchId: string;
  limit: number;
  claimedAt: string;
  leaseExpiresAt: string;
}): Promise<SyncOutboxEventRow[]> {
  const db = await getReadyDatabase();
  const batchLimit = normalizeTransmissionBatchSize(payload.limit);
  return runInTransaction(db, async (transaction) => {
    const job = await getTransmissionJobById(payload.jobId, transaction);
    if (
      !job ||
      job.status !== 'running' ||
      job.execution_id !== payload.executionId ||
      job.cancel_requested_at
    ) {
      return [];
    }
    const events = await transaction.getAllAsync<SyncOutboxEventRow>(
      `
        SELECT o.*
        FROM transmission_job_items item
        JOIN sync_outbox_events o ON o.event_id = item.event_id
        WHERE item.job_id = ?
          AND item.status IN ('pending', 'retry')
          AND (
            o.status = 'pending'
            OR o.status = 'failed'
          )
          AND (o.next_attempt_at IS NULL OR o.next_attempt_at <= ?)
        ORDER BY item.id ASC
        LIMIT ?
      `,
      [payload.jobId, payload.claimedAt, batchLimit],
    );
    for (const event of events) {
      await transaction.runAsync(
        `
          UPDATE transmission_job_items
          SET status = 'transmitting', attempt_count = attempt_count + 1,
              last_attempt_at = ?, updated_at = ?
          WHERE job_id = ? AND event_id = ? AND status IN ('pending', 'retry')
        `,
        [payload.claimedAt, payload.claimedAt, payload.jobId, event.event_id],
      );
      await transaction.runAsync(
        `
          UPDATE sync_outbox_events
          SET batch_id = ?, status = 'sending', attempt_count = attempt_count + 1,
              last_attempt_at = ?, locked_at = ?, locked_by = ?, lease_expires_at = ?,
              last_http_status = NULL, updated_at = ?
          WHERE event_id = ?
        `,
        [
          payload.batchId,
          payload.claimedAt,
          payload.claimedAt,
          payload.executionId,
          payload.leaseExpiresAt,
          payload.claimedAt,
          event.event_id,
        ],
      );
    }
    if (events.length > 0) {
      await transaction.runAsync(
        'UPDATE transmission_jobs SET lock_expires_at = ?, updated_at = ? WHERE job_id = ?',
        [payload.leaseExpiresAt, payload.claimedAt, payload.jobId],
      );
    }
    return events.map((event) => ({
      ...event,
      batch_id: payload.batchId,
      status: 'sending' as const,
      attempt_count: event.attempt_count + 1,
      last_attempt_at: payload.claimedAt,
      locked_at: payload.claimedAt,
      locked_by: payload.executionId,
      lease_expires_at: payload.leaseExpiresAt,
      updated_at: payload.claimedAt,
    }));
  });
}

export async function confirmTransmissionBatch(payload: {
  jobId: string;
  acknowledgements: readonly RemoteMobileSyncAcknowledgement[];
  claimedEvents: readonly SyncOutboxEventRow[];
  updatedAt: string;
  nextAttemptAt: (attemptCount: number) => string;
}): Promise<TransmissionJobRow> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const acknowledgementsByEventId =
      indexUnequivocalTransmissionAcknowledgements(
        payload.claimedEvents.map((event) => event.event_id),
        payload.acknowledgements,
      );
    for (const event of payload.claimedEvents) {
      const acknowledgement =
        acknowledgementsByEventId?.get(event.event_id) ?? null;
      const decision = resolveTransmissionAcknowledgement(
        acknowledgement?.status ?? null,
        event.attempt_count,
      );
      if (decision.confirmed && acknowledgement) {
        await markSyncOutboxEventSuccess(
          {
            eventId: event.event_id,
            ackStatus: acknowledgement.status,
            receiptId: acknowledgement.receiptId,
            processedAt: acknowledgement.processedAt,
            httpStatus: 200,
            updatedAt: payload.updatedAt,
          },
          transaction,
        );
        await transaction.runAsync(
          `
            UPDATE transmission_job_items
            SET status = 'transmitted', transmitted_at = ?, remote_id = ?,
                last_error = NULL, last_error_class = 'none', updated_at = ?
            WHERE job_id = ? AND event_id = ?
          `,
          [
            acknowledgement.processedAt ?? payload.updatedAt,
            acknowledgement.receiptId,
            payload.updatedAt,
            payload.jobId,
            event.event_id,
          ],
        );
        continue;
      }

      const writeOffRoutine: StockWriteOffRoutine | null =
        event.event_type === STOCK_WRITE_OFFS.breakage.eventType ? 'breakage'
          : event.event_type === STOCK_WRITE_OFFS.loss.eventType ? 'loss' : null;
      const rejectedAddition = writeOffRoutine &&
        acknowledgement?.errorCode === `${writeOffRoutine}_waiting_for_addition`
        ? await transaction.getFirstAsync<{ last_error_message: string | null }>(`
            SELECT addition.last_error_message
            FROM ${writeOffRoutine}_entry_dependencies dependency
            JOIN sync_outbox_events addition ON addition.event_id = dependency.addition_event_id
            WHERE dependency.removal_event_id = ? AND addition.failure_class = 'permanent'
            LIMIT 1
          `, [event.event_id])
        : null;
      const permanent = writeOffRoutine != null &&
        (acknowledgement?.status === 'permanent_error' || rejectedAddition != null);
      const errorMessage = rejectedAddition
        ? `Adição anterior recusada. ${rejectedAddition.last_error_message ?? 'Confira o lançamento de origem.'}`
        : acknowledgement?.errorMessage ?? 'A API não retornou um ACK inequívoco para o evento.';
      await markSyncOutboxEventFailure(
        {
          eventId: event.event_id,
          failureClass: permanent ? 'permanent' : 'temporary',
          httpStatus: 200,
          errorCode: rejectedAddition ? `${writeOffRoutine}_addition_rejected` : acknowledgement?.errorCode ?? 'ack_missing_or_ambiguous',
          errorMessage,
          serverAckStatus: acknowledgement?.status ?? null,
          nextAttemptAt: permanent ? null : payload.nextAttemptAt(event.attempt_count),
          updatedAt: payload.updatedAt,
        },
        transaction,
      );
      await transaction.runAsync(
        `
          UPDATE transmission_job_items
          SET status = ?, last_error = ?, last_error_class = ?, updated_at = ?
          WHERE job_id = ? AND event_id = ?
        `,
        [
          decision.itemStatus,
          errorMessage,
          permanent || acknowledgement?.status === 'permanent_error'
            ? 'business'
            : 'http_transient',
          payload.updatedAt,
          payload.jobId,
          event.event_id,
        ],
      );
    }
    return updateJobCounters(transaction, payload.jobId, payload.updatedAt);
  });
}

export async function failTransmissionBatch(payload: {
  jobId: string;
  claimedEvents: readonly SyncOutboxEventRow[];
  errorClass: TransmissionErrorClass;
  errorMessage: string;
  httpStatus: number | null;
  retryable: boolean;
  updatedAt: string;
  nextAttemptAt: (attemptCount: number) => string;
}): Promise<TransmissionJobRow> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    for (const event of payload.claimedEvents) {
      await markSyncOutboxEventFailure(
        {
          eventId: event.event_id,
          failureClass: 'temporary',
          httpStatus: payload.httpStatus,
          errorCode: payload.errorClass,
          errorMessage: payload.errorMessage,
          nextAttemptAt: payload.nextAttemptAt(event.attempt_count),
          updatedAt: payload.updatedAt,
        },
        transaction,
      );
      await transaction.runAsync(
        `
          UPDATE transmission_job_items
          SET status = ?, last_error = ?, last_error_class = ?, updated_at = ?
          WHERE job_id = ? AND event_id = ?
        `,
        [
          'retry',
          payload.errorMessage,
          payload.errorClass,
          payload.updatedAt,
          payload.jobId,
          event.event_id,
        ],
      );
    }
    return updateJobCounters(transaction, payload.jobId, payload.updatedAt);
  });
}

export async function renewTransmissionJobLease(payload: {
  jobId: string;
  executionId: string;
  lockExpiresAt: string;
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await runSerializedDatabaseWrite(db, (transaction) =>
    transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET lock_expires_at = ?, updated_at = ?
        WHERE job_id = ? AND execution_id = ? AND status IN ('running', 'cancelling')
      `,
      [
        payload.lockExpiresAt,
        payload.updatedAt,
        payload.jobId,
        payload.executionId,
      ],
    ),
  );
  return result.changes === 1;
}

export async function markTransmissionWaitingForNetwork(
  jobId: string,
  updatedAt: string,
): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await runSerializedDatabaseWrite(db, (transaction) =>
    transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = 'waiting_network', last_error_class = 'network',
            last_error = 'Sem conexão. A transmissão será retomada quando a internet voltar.',
            next_attempt_at = NULL, updated_at = ?
        WHERE job_id = ? AND status = 'pending'
      `,
      [updatedAt, jobId],
    ),
  );
  return result.changes === 1;
}

export async function setTransmissionJobWaiting(payload: {
  jobId: string;
  executionId: string;
  status: 'waiting_network' | 'retry';
  errorClass: TransmissionErrorClass;
  errorMessage: string;
  nextAttemptAt: string | null;
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await runSerializedDatabaseWrite(db, (transaction) =>
    transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = ?, last_error_class = ?, last_error = ?, next_attempt_at = ?,
            updated_at = ?, execution_id = NULL, lock_owner = NULL, lock_expires_at = NULL
        WHERE job_id = ? AND execution_id = ? AND status = 'running'
      `,
      [
        payload.status,
        payload.errorClass,
        payload.errorMessage,
        payload.nextAttemptAt,
        payload.updatedAt,
        payload.jobId,
        payload.executionId,
      ],
    ),
  );
  return result.changes === 1;
}

export async function failTransmissionJob(payload: {
  jobId: string;
  executionId: string;
  errorClass: TransmissionErrorClass;
  errorMessage: string;
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const sending = await transaction.getAllAsync<{ event_id: string }>(
      `
        SELECT event_id FROM transmission_job_items
        WHERE job_id = ? AND status = 'transmitting'
      `,
      [payload.jobId],
    );
    for (const item of sending) {
      await transaction.runAsync(
        `
          UPDATE sync_outbox_events
          SET status = 'pending', batch_id = NULL, locked_at = NULL, locked_by = NULL,
              lease_expires_at = NULL, next_attempt_at = NULL, updated_at = ?
          WHERE event_id = ? AND status = 'sending'
        `,
        [payload.updatedAt, item.event_id],
      );
    }
    await transaction.runAsync(
      `
        UPDATE transmission_job_items
        SET status = 'cancelled', updated_at = ?, last_error = ?, last_error_class = ?
        WHERE job_id = ? AND status IN ('pending', 'transmitting', 'retry')
      `,
      [
        payload.updatedAt,
        payload.errorMessage,
        payload.errorClass,
        payload.jobId,
      ],
    );
    const result = await transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = 'failed', completed_at = ?, updated_at = ?,
            last_error_class = ?, last_error = ?, next_attempt_at = NULL,
            execution_id = NULL, lock_owner = NULL, lock_expires_at = NULL,
            result_acknowledged_at = NULL
        WHERE job_id = ? AND execution_id = ? AND status = 'running'
      `,
      [
        payload.updatedAt,
        payload.updatedAt,
        payload.errorClass,
        payload.errorMessage,
        payload.jobId,
        payload.executionId,
      ],
    );
    return result.changes === 1;
  });
}

export async function finishTransmissionJob(payload: {
  jobId: string;
  executionId: string;
  updatedAt: string;
}): Promise<TransmissionJobRow | null> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const job = await updateJobCounters(transaction, payload.jobId, payload.updatedAt);
    if (job.pending_items > 0) {
      await transaction.runAsync(
        `
          UPDATE transmission_jobs
          SET status = 'retry', updated_at = ?, next_attempt_at = ?,
              execution_id = NULL, lock_owner = NULL, lock_expires_at = NULL
          WHERE job_id = ? AND execution_id = ? AND status = 'running'
        `,
        [payload.updatedAt, payload.updatedAt, payload.jobId, payload.executionId],
      );
      return getTransmissionJobById(payload.jobId, transaction);
    }
    const status = resolveTransmissionTerminalStatus({
      transmittedItems: job.transmitted_items,
      failedItems: job.failed_items,
      pendingItems: job.pending_items,
    });
    await transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = ?, completed_at = ?, updated_at = ?, next_attempt_at = NULL,
            execution_id = NULL, lock_owner = NULL, lock_expires_at = NULL,
            result_acknowledged_at = NULL
        WHERE job_id = ? AND execution_id = ? AND status = 'running'
      `,
      [status, payload.updatedAt, payload.updatedAt, payload.jobId, payload.executionId],
    );
    return getTransmissionJobById(payload.jobId, transaction);
  });
}

export async function requestTransmissionCancellation(
  jobId: string,
  requestedAt: string,
): Promise<TransmissionJobRow | null> {
  const db = await getReadyDatabase();
  await runSerializedDatabaseWrite(db, (transaction) =>
    transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = 'cancelling', cancel_requested_at = COALESCE(cancel_requested_at, ?),
            next_attempt_at = NULL, last_error = 'Cancelamento solicitado.', updated_at = ?
        WHERE job_id = ?
          AND status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
      `,
      [requestedAt, requestedAt, jobId],
    ),
  );
  return getTransmissionJobById(jobId);
}

export async function isTransmissionCancellationRequested(
  jobId: string,
): Promise<boolean> {
  const job = await getTransmissionJobById(jobId);
  return Boolean(job && (job.status === 'cancelling' || job.cancel_requested_at));
}

export async function completeTransmissionCancellation(
  jobId: string,
  completedAt: string,
): Promise<TransmissionJobRow | null> {
  const db = await getReadyDatabase();
  return runInTransaction(db, async (transaction) => {
    const sending = await transaction.getAllAsync<{ event_id: string }>(
      `
        SELECT event_id FROM transmission_job_items
        WHERE job_id = ? AND status = 'transmitting'
      `,
      [jobId],
    );
    for (const item of sending) {
      await transaction.runAsync(
        `
          UPDATE sync_outbox_events
          SET status = 'pending', batch_id = NULL, locked_at = NULL, locked_by = NULL,
              lease_expires_at = NULL, next_attempt_at = NULL,
              last_error_code = 'transmission_cancelled_unconfirmed',
              last_error_message = 'Resposta não confirmada; o event_id será reconciliado na próxima transmissão.',
              updated_at = ?
          WHERE event_id = ? AND status = 'sending'
        `,
        [completedAt, item.event_id],
      );
    }
    await transaction.runAsync(
      `
        UPDATE transmission_job_items
        SET status = 'cancelled', updated_at = ?
        WHERE job_id = ? AND status IN ('pending', 'transmitting', 'retry')
      `,
      [completedAt, jobId],
    );
    const job = await updateJobCounters(transaction, jobId, completedAt);
    await transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET status = 'cancelled', completed_at = ?, cancelled_at = ?, updated_at = ?,
            next_attempt_at = NULL, execution_id = NULL, lock_owner = NULL,
            lock_expires_at = NULL, result_acknowledged_at = NULL,
            last_error = NULL
        WHERE job_id = ? AND status = 'cancelling'
      `,
      [completedAt, completedAt, completedAt, jobId],
    );
    return { ...job, status: 'cancelled', completed_at: completedAt, cancelled_at: completedAt };
  });
}

export async function acknowledgeTransmissionResult(
  jobId: string,
  acknowledgedAt: string,
): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await runSerializedDatabaseWrite(db, (transaction) =>
    transaction.runAsync(
      `
        UPDATE transmission_jobs
        SET result_acknowledged_at = ?, updated_at = MAX(updated_at, ?)
        WHERE job_id = ?
          AND status IN ('success', 'partial_success', 'failed', 'cancelled')
      `,
      [acknowledgedAt, acknowledgedAt, jobId],
    ),
  );
  return result.changes === 1;
}
