import type {
  DatabaseExecutor,
  TransmissionJobRow,
} from '@/src/database/types';
import {
  OUTBOX_AUTOMATIC_ALLOWED_SQL,
  OUTBOX_RETRY_ALLOWED_SQL,
  recoverAbandonedSyncOutboxEventsInExecutor,
} from '@/src/database/repositories/sync-outbox-operations';
import {
  calculateTransmissionProgress,
  resolveTransmissionTerminalStatus,
} from '@/src/features/transmission/engine/transmission-policy';

const ACTIVE_JOB_STATUSES =
  "'pending', 'running', 'waiting_network', 'retry', 'cancelling'";

export type TransmissionRecoverySummary = {
  recoveredOutboxEvents: number;
  recoveredRunningJobs: number;
  reconciledJobItems: number;
  terminalizedJobs: number;
  yieldedJobs: number;
};

type JobItemCounters = {
  total_items: number;
  transmitted_items: number;
  failed_items: number;
  actionable_items: number;
  claimable_items: number;
};

async function loadJobItemCounters(
  executor: DatabaseExecutor,
  jobId: string,
  nowIso: string,
): Promise<JobItemCounters> {
  const counters = await executor.getFirstAsync<JobItemCounters>(
    `
      SELECT
        COUNT(*) AS total_items,
        SUM(CASE WHEN item.status = 'transmitted' THEN 1 ELSE 0 END)
          AS transmitted_items,
        SUM(CASE WHEN item.status = 'failed' THEN 1 ELSE 0 END)
          AS failed_items,
        SUM(CASE WHEN item.status IN ('pending', 'transmitting', 'retry')
          THEN 1 ELSE 0 END) AS actionable_items,
        SUM(CASE
          WHEN item.status IN ('pending', 'retry')
            AND outbox.status IN ('pending', 'failed')
            AND (outbox.next_attempt_at IS NULL OR outbox.next_attempt_at <= ?)
          THEN 1 ELSE 0 END) AS claimable_items
      FROM transmission_job_items item
      LEFT JOIN sync_outbox_events outbox ON outbox.event_id = item.event_id
      WHERE item.job_id = ?
    `,
    [nowIso, jobId],
  );

  return {
    total_items: Number(counters?.total_items ?? 0),
    transmitted_items: Number(counters?.transmitted_items ?? 0),
    failed_items: Number(counters?.failed_items ?? 0),
    actionable_items: Number(counters?.actionable_items ?? 0),
    claimable_items: Number(counters?.claimable_items ?? 0),
  };
}

async function persistJobCounters(
  executor: DatabaseExecutor,
  jobId: string,
  counters: JobItemCounters,
  nowIso: string,
): Promise<void> {
  const pendingItems = Math.max(
    0,
    counters.total_items - counters.transmitted_items - counters.failed_items,
  );
  await executor.runAsync(
    `
      UPDATE transmission_jobs
      SET total_items = ?, transmitted_items = ?, failed_items = ?,
          pending_items = ?, progress_percent = ?, updated_at = ?
      WHERE job_id = ?
    `,
    [
      counters.total_items,
      counters.transmitted_items,
      counters.failed_items,
      pendingItems,
      calculateTransmissionProgress(
        counters.transmitted_items,
        counters.total_items,
      ),
      nowIso,
      jobId,
    ],
  );
}

async function hasEligibleUnattachedEvent(
  executor: DatabaseExecutor,
  jobId: string,
  nowIso: string,
): Promise<boolean> {
  const row = await executor.getFirstAsync<{ event_id: string }>(
    `
      SELECT outbox.event_id
      FROM sync_outbox_events outbox
      WHERE outbox.status IN ('pending', 'failed')
        AND (outbox.next_attempt_at IS NULL OR outbox.next_attempt_at <= ?)
        AND ${OUTBOX_RETRY_ALLOWED_SQL}
        AND ${OUTBOX_AUTOMATIC_ALLOWED_SQL}
        AND NOT EXISTS (
          SELECT 1
          FROM transmission_job_items item
          WHERE item.job_id = ? AND item.event_id = outbox.event_id
        )
      ORDER BY outbox.created_at ASC, outbox.event_id ASC
      LIMIT 1
    `,
    [nowIso, jobId],
  );
  return Boolean(row);
}

async function terminalizeJob(
  executor: DatabaseExecutor,
  job: TransmissionJobRow,
  counters: JobItemCounters,
  nowIso: string,
  reason: string | null,
): Promise<void> {
  const pendingItems = Math.max(
    0,
    counters.total_items - counters.transmitted_items - counters.failed_items,
  );
  const status =
    counters.total_items === 0
      ? 'failed'
      : counters.transmitted_items === counters.total_items
        ? 'success'
        : resolveTransmissionTerminalStatus({
            transmittedItems: counters.transmitted_items,
            failedItems: Math.max(
              counters.failed_items,
              counters.total_items - counters.transmitted_items,
            ),
            pendingItems: 0,
          });

  await executor.runAsync(
    `
      UPDATE transmission_jobs
      SET status = ?, total_items = ?, transmitted_items = ?, failed_items = ?,
          pending_items = ?, progress_percent = ?, completed_at = ?, updated_at = ?,
          next_attempt_at = NULL, execution_id = NULL, lock_owner = NULL,
          lock_expires_at = NULL, result_acknowledged_at = NULL,
          last_error_class = CASE WHEN ? IS NULL THEN last_error_class ELSE 'unknown' END,
          last_error = COALESCE(?, last_error)
      WHERE job_id = ?
        AND status IN (${ACTIVE_JOB_STATUSES})
    `,
    [
      status,
      counters.total_items,
      counters.transmitted_items,
      counters.failed_items,
      pendingItems,
      calculateTransmissionProgress(
        counters.transmitted_items,
        counters.total_items,
      ),
      nowIso,
      nowIso,
      reason,
      reason,
      job.job_id,
    ],
  );
}

/**
 * Reconciles only persisted coordination state. It never confirms an outbox
 * event: only an unequivocal server ACK can move an event to `success`.
 */
export async function recoverTransmissionStateInExecutor(
  executor: DatabaseExecutor,
  nowIso: string,
): Promise<TransmissionRecoverySummary> {
  const recoveredExpiredOutboxEvents =
    await recoverAbandonedSyncOutboxEventsInExecutor(executor, nowIso);
  const recoveredOrphanedOutboxEvents = await executor.runAsync(
    `
      UPDATE sync_outbox_events
      SET status = 'failed', failure_class = 'temporary', next_attempt_at = ?,
          locked_at = NULL, locked_by = NULL, lease_expires_at = NULL,
          last_error_code = 'outbox_owner_missing',
          last_error_message =
            'Envio sem execução proprietária; o evento será reenviado com a mesma identificação.',
          updated_at = ?
      WHERE status = 'sending'
        AND NOT EXISTS (
          SELECT 1
          FROM transmission_job_items item
          JOIN transmission_jobs job ON job.job_id = item.job_id
          WHERE item.event_id = sync_outbox_events.event_id
            AND item.status = 'transmitting'
            AND job.status IN ('running', 'cancelling')
            AND job.execution_id = sync_outbox_events.locked_by
            AND job.lock_expires_at IS NOT NULL
            AND job.lock_expires_at > ?
        )
    `,
    [nowIso, nowIso, nowIso],
  );

  const reconciledAsTransmitted = await executor.runAsync(
    `
      UPDATE transmission_job_items
      SET status = 'transmitted',
          transmitted_at = COALESCE(transmitted_at, (
            SELECT COALESCE(outbox.server_processed_at, outbox.updated_at)
            FROM sync_outbox_events outbox
            WHERE outbox.event_id = transmission_job_items.event_id
          )),
          remote_id = COALESCE(remote_id, (
            SELECT outbox.server_receipt_id
            FROM sync_outbox_events outbox
            WHERE outbox.event_id = transmission_job_items.event_id
          )),
          last_error = NULL, last_error_class = 'none', updated_at = ?
      WHERE status <> 'transmitted'
        AND EXISTS (
          SELECT 1 FROM transmission_jobs job
          WHERE job.job_id = transmission_job_items.job_id
            AND job.status IN (${ACTIVE_JOB_STATUSES})
        )
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status = 'success'
        )
    `,
    [nowIso],
  );

  const reconciledAsRetry = await executor.runAsync(
    `
      UPDATE transmission_job_items
      SET status = 'retry', last_error_class = 'unknown',
          last_error = 'Execução interrompida; o event_id será reconciliado.',
          updated_at = ?
      WHERE status = 'transmitting'
        AND EXISTS (
          SELECT 1 FROM transmission_jobs job
          WHERE job.job_id = transmission_job_items.job_id
            AND job.status IN (${ACTIVE_JOB_STATUSES})
        )
        AND EXISTS (
          SELECT 1 FROM sync_outbox_events outbox
          WHERE outbox.event_id = transmission_job_items.event_id
            AND outbox.status IN ('pending', 'failed')
        )
    `,
    [nowIso],
  );

  const recoveredRunning = await executor.runAsync(
    `
      UPDATE transmission_jobs
      SET status = 'retry', execution_id = NULL, lock_owner = NULL,
          lock_expires_at = NULL, next_attempt_at = ?, updated_at = ?,
          last_error = 'Execução anterior interrompida; retomando pelo event_id.',
          last_error_class = 'unknown'
      WHERE status = 'running'
        AND (lock_expires_at IS NULL OR lock_expires_at <= ?)
    `,
    [nowIso, nowIso, nowIso],
  );

  await executor.runAsync(
    `
      UPDATE transmission_job_items
      SET status = 'cancelled', updated_at = ?,
          last_error = 'Cancelamento recuperado após interrupção da execução.',
          last_error_class = 'unknown'
      WHERE status IN ('pending', 'transmitting', 'retry')
        AND EXISTS (
          SELECT 1 FROM transmission_jobs job
          WHERE job.job_id = transmission_job_items.job_id
            AND job.status = 'cancelling'
            AND (
              job.execution_id IS NULL
              OR job.lock_expires_at IS NULL
              OR job.lock_expires_at <= ?
            )
        )
    `,
    [nowIso, nowIso],
  );
  const recoveredCancelling = await executor.runAsync(
    `
      UPDATE transmission_jobs
      SET status = 'cancelled', completed_at = ?, cancelled_at = ?, updated_at = ?,
          next_attempt_at = NULL, execution_id = NULL, lock_owner = NULL,
          lock_expires_at = NULL, result_acknowledged_at = NULL,
          last_error = 'Cancelamento concluído após interrupção da execução.',
          last_error_class = 'unknown'
      WHERE status = 'cancelling'
        AND (
          execution_id IS NULL
          OR lock_expires_at IS NULL
          OR lock_expires_at <= ?
        )
    `,
    [nowIso, nowIso, nowIso, nowIso],
  );

  const activeJobs = await executor.getAllAsync<TransmissionJobRow>(
    `
      SELECT * FROM transmission_jobs
      WHERE status IN (${ACTIVE_JOB_STATUSES})
      ORDER BY created_at ASC, job_id ASC
    `,
  );
  let terminalizedJobs = 0;
  let yieldedJobs = 0;

  for (const job of activeJobs) {
    let counters = await loadJobItemCounters(executor, job.job_id, nowIso);
    await persistJobCounters(executor, job.job_id, counters, nowIso);

    if (counters.total_items === 0) {
      await terminalizeJob(
        executor,
        job,
        counters,
        nowIso,
        'Job órfão sem itens; o lock persistente foi liberado sem confirmar eventos.',
      );
      terminalizedJobs += 1;
      continue;
    }

    if (counters.transmitted_items === counters.total_items) {
      await terminalizeJob(executor, job, counters, nowIso, null);
      terminalizedJobs += 1;
      continue;
    }

    if (counters.actionable_items === 0 && job.status !== 'cancelling') {
      await terminalizeJob(
        executor,
        job,
        counters,
        nowIso,
        'Job sem itens executáveis; eventos não confirmados permanecem na outbox.',
      );
      terminalizedJobs += 1;
      continue;
    }

    const canYield =
      ['pending', 'waiting_network', 'retry'].includes(job.status) &&
      counters.claimable_items === 0 &&
      (await hasEligibleUnattachedEvent(executor, job.job_id, nowIso));
    if (!canYield) continue;

    await executor.runAsync(
      `
        UPDATE transmission_job_items
        SET status = 'cancelled', updated_at = ?,
            last_error = 'Ciclo pausado para liberar outra rotina; evento preservado na outbox.',
            last_error_class = 'unknown'
        WHERE job_id = ? AND status IN ('pending', 'transmitting', 'retry')
      `,
      [nowIso, job.job_id],
    );
    counters = await loadJobItemCounters(executor, job.job_id, nowIso);
    await terminalizeJob(
      executor,
      job,
      counters,
      nowIso,
      'Ciclo em espera encerrado para não bloquear outra rotina; eventos preservados.',
    );
    terminalizedJobs += 1;
    yieldedJobs += 1;
  }

  return {
    recoveredOutboxEvents:
      recoveredExpiredOutboxEvents + recoveredOrphanedOutboxEvents.changes,
    recoveredRunningJobs:
      recoveredRunning.changes + recoveredCancelling.changes,
    reconciledJobItems:
      reconciledAsTransmitted.changes + reconciledAsRetry.changes,
    terminalizedJobs,
    yieldedJobs,
  };
}
