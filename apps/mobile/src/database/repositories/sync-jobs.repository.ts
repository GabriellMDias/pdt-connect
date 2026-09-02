import {
  runInTransaction,
  runSerializedDatabaseWrite,
} from '@/src/database/client';
import type {
  DatabaseExecutor,
  SyncJobErrorClass,
  SyncJobInsertInput,
  SyncJobPhase,
  SyncJobRow,
  SyncJobStatus,
} from '@/src/database/types';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import {
  isActiveSyncJobStatus,
  selectNextRunnableSyncJob,
  SYNC_JOB_MAX_ATTEMPTS,
} from '@/src/features/sync/engine/sync-policy';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

async function runJobWrite<T>(
  operation: (db: DatabaseExecutor) => Promise<T>,
): Promise<T> {
  const db = await getReadyDatabase();
  return runSerializedDatabaseWrite(db, operation);
}

export async function countPendingSyncOperations(
  userId?: number | null,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE (? IS NULL OR user_id = ?)
        AND (
          status = 'pending'
          OR status = 'failed'
          OR status = 'sending'
        )
    `,
    [userId ?? null, userId ?? null],
  );
  return Number(row?.total ?? 0);
}

export async function createOrReuseSyncJob(
  input: SyncJobInsertInput,
): Promise<{ job: SyncJobRow; created: boolean }> {
  const db = await getReadyDatabase();

  return runInTransaction(db, async (transaction) => {
    const existing = await transaction.getFirstAsync<SyncJobRow>(
      `
        SELECT *
        FROM sync_jobs
        WHERE status IN (
            'pending',
            'running',
            'waiting_network',
            'waiting_auth',
            'retry',
            'cancelling'
          )
        ORDER BY created_at ASC
        LIMIT 1
      `,
      [],
    );

    if (existing && isActiveSyncJobStatus(existing.status)) {
      return { job: existing, created: false };
    }

    await transaction.runAsync(
      `
        INSERT INTO sync_jobs (
          job_id,
          job_type,
          reason,
          user_id,
          store_id,
          status,
          phase,
          total_operations,
          completed_operations,
          created_at,
          updated_at,
          attempt_count,
          error_class,
          checkpoint_json,
          trigger_source,
          operation_progress_json
        )
        VALUES (?, ?, ?, ?, ?, 'pending', 'queued', ?, 0, ?, ?, 0, 'none', ?, ?, ?)
      `,
      [
        input.jobId,
        input.jobType,
        input.reason,
        input.userId,
        input.storeId ?? null,
        input.totalOperations,
        input.createdAt,
        input.createdAt,
        input.checkpointJson ?? null,
        input.triggerSource ?? 'user',
        input.operationProgressJson ?? '[]',
      ],
    );

    const created = await transaction.getFirstAsync<SyncJobRow>(
      'SELECT * FROM sync_jobs WHERE job_id = ? LIMIT 1',
      [input.jobId],
    );
    if (!created) {
      throw new Error('O job de sincronização não foi persistido.');
    }

    return { job: created, created: true };
  });
}

export async function getSyncJobById(
  jobId: string,
  db?: DatabaseExecutor,
): Promise<SyncJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<SyncJobRow>(
    'SELECT * FROM sync_jobs WHERE job_id = ? LIMIT 1',
    [jobId],
  );
}

export async function promoteSyncJobToFull(payload: {
  jobId: string;
  userId: number;
  storeId: number;
  reason: string;
  totalOperations: number;
  operationProgressJson: string;
  updatedAt: string;
}): Promise<SyncJobRow | null> {
  return runJobWrite(async (db) => {
    await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        job_type = 'full',
        store_id = ?,
        reason = ?,
        total_operations = MAX(total_operations, ?),
        operation_progress_json = ?,
        updated_at = ?
      WHERE job_id = ? AND job_type = 'push'
        AND status IN ('pending', 'waiting_network', 'waiting_auth', 'retry')
    `,
    [
      payload.storeId,
      payload.reason,
      payload.totalOperations,
      payload.operationProgressJson,
      payload.updatedAt,
      payload.jobId,
    ],
    );
    return getSyncJobById(payload.jobId, db);
  });
}

export async function getLatestSyncJobForUser(
  userId: number,
  db?: DatabaseExecutor,
): Promise<SyncJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<SyncJobRow>(
    `
      SELECT *
      FROM sync_jobs
      WHERE user_id = ?
      ORDER BY created_at DESC, job_id DESC
      LIMIT 1
    `,
    [userId],
  );
}

export async function getVisibleSyncJob(
  db?: DatabaseExecutor,
): Promise<SyncJobRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<SyncJobRow>(
    `
      SELECT *
      FROM sync_jobs
      WHERE status IN (
          'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
        )
        OR (
          status IN ('success', 'failed', 'cancelled')
          AND result_acknowledged_at IS NULL
        )
      ORDER BY
        CASE
          WHEN status IN (
            'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
          ) THEN 0
          ELSE 1
        END,
        created_at DESC,
        job_id DESC
      LIMIT 1
    `,
  );
}

export async function setSyncJobStore(
  jobId: string,
  storeId: number,
  updatedAt: string,
  db?: DatabaseExecutor,
): Promise<boolean> {
  const operation = async (executor: DatabaseExecutor) => executor.runAsync(
    `
      UPDATE sync_jobs
      SET store_id = COALESCE(store_id, ?), updated_at = ?
      WHERE job_id = ? AND status IN ('running', 'pending')
    `,
    [storeId, updatedAt, jobId],
  );
  const result = db
    ? await operation(db)
    : await runJobWrite(operation);
  return result.changes === 1;
}

export async function findRecoverableSyncJobForUser(
  userId: number,
  db?: DatabaseExecutor,
): Promise<SyncJobRow | null> {
  const executor = await resolveExecutor(db);
  const rows = await executor.getAllAsync<SyncJobRow>(
    `
      SELECT *
      FROM sync_jobs
      WHERE user_id = ?
        AND trigger_source = 'user'
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
      ORDER BY created_at ASC, job_id ASC
    `,
    [userId],
  );
  return selectNextRunnableSyncJob(rows);
}

export async function findRecoverableSyncJob(
  db?: DatabaseExecutor,
): Promise<SyncJobRow | null> {
  const executor = await resolveExecutor(db);
  const rows = await executor.getAllAsync<SyncJobRow>(
    `
      SELECT *
      FROM sync_jobs
      WHERE trigger_source = 'user'
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
      ORDER BY created_at ASC, job_id ASC
    `,
  );
  return selectNextRunnableSyncJob(rows);
}

export async function recoverAbandonedSyncJobs(
  nowIso: string,
  db?: DatabaseExecutor,
): Promise<number> {
  const operation = async (executor: DatabaseExecutor) => executor.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'retry',
        execution_id = NULL,
        lease_expires_at = NULL,
        next_attempt_at = ?,
        error_class = 'unknown',
        last_error_message = 'Execução anterior interrompida; o job será retomado do checkpoint.',
        updated_at = ?
      WHERE status = 'running'
        AND (lease_expires_at IS NULL OR lease_expires_at <= ?)
    `,
    [nowIso, nowIso, nowIso],
  );
  const result = db
    ? await operation(db)
    : await runJobWrite(operation);
  return result.changes;
}

export async function claimSyncJob(payload: {
  jobId: string;
  executionId: string;
  claimedAt: string;
  leaseExpiresAt: string;
}): Promise<SyncJobRow | null> {
  const db = await getReadyDatabase();

  return runInTransaction(db, async (transaction) => {
    await recoverAbandonedSyncJobs(payload.claimedAt, transaction);
    const liveTransmission = await transaction.getFirstAsync<{ job_id: string }>(
      `
        SELECT job_id FROM transmission_jobs
        WHERE status IN ('running', 'cancelling')
          AND execution_id IS NOT NULL
          AND lock_expires_at IS NOT NULL
          AND lock_expires_at > ?
        LIMIT 1
      `,
      [payload.claimedAt],
    );
    if (liveTransmission) return null;

    const job = await getSyncJobById(payload.jobId, transaction);
    if (!job) return null;
    if (job.attempt_count >= SYNC_JOB_MAX_ATTEMPTS && job.status !== 'running') {
      await transaction.runAsync(
        `
          UPDATE sync_jobs
          SET
            status = 'failed',
            error_class = 'unknown',
            last_error_message = 'Limite de tentativas automáticas atingido.',
            completed_at = ?,
            updated_at = ?,
            execution_id = NULL,
            lease_expires_at = NULL
          WHERE job_id = ?
        `,
        [payload.claimedAt, payload.claimedAt, payload.jobId],
      );
      return null;
    }

    const runnable = selectNextRunnableSyncJob([job], new Date(payload.claimedAt).getTime());
    if (!runnable) return null;

    const result = await transaction.runAsync(
      `
        UPDATE sync_jobs
        SET
          status = 'running',
          started_at = COALESCE(started_at, ?),
          updated_at = ?,
          attempt_count = attempt_count + 1,
          next_attempt_at = NULL,
          last_error_message = NULL,
          error_class = 'none',
          execution_id = ?,
          lease_expires_at = ?
        WHERE job_id = ?
          AND (
            status IN ('pending', 'waiting_network', 'retry')
            OR (
              status = 'running'
              AND (lease_expires_at IS NULL OR lease_expires_at <= ?)
            )
          )
      `,
      [
        payload.claimedAt,
        payload.claimedAt,
        payload.executionId,
        payload.leaseExpiresAt,
        payload.jobId,
        payload.claimedAt,
      ],
    );
    if (result.changes !== 1) return null;
    return getSyncJobById(payload.jobId, transaction);
  });
}

export async function renewSyncJobLease(payload: {
  jobId: string;
  executionId: string;
  leaseExpiresAt: string;
  updatedAt: string;
}): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET lease_expires_at = ?, updated_at = ?
      WHERE job_id = ? AND execution_id = ? AND status IN ('running', 'cancelling')
    `,
    [payload.leaseExpiresAt, payload.updatedAt, payload.jobId, payload.executionId],
  ));
  return result.changes === 1;
}

export async function updateSyncJobProgress(payload: {
  jobId: string;
  executionId: string;
  phase: SyncJobPhase;
  completedOperations: number;
  totalOperations?: number;
  checkpointJson: string;
  operationProgressJson?: string;
  leaseExpiresAt: string;
  updatedAt: string;
}): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        phase = ?,
        completed_operations = ?,
        total_operations = MAX(total_operations, COALESCE(?, total_operations)),
        checkpoint_json = ?,
        operation_progress_json = COALESCE(?, operation_progress_json),
        lease_expires_at = ?,
        updated_at = ?
      WHERE job_id = ? AND execution_id = ? AND status IN ('running', 'cancelling')
    `,
    [
      payload.phase,
      payload.completedOperations,
      payload.totalOperations ?? null,
      payload.checkpointJson,
      payload.operationProgressJson ?? null,
      payload.leaseExpiresAt,
      payload.updatedAt,
      payload.jobId,
      payload.executionId,
    ],
  ));
  return result.changes === 1;
}

export async function finishSyncJob(payload: {
  jobId: string;
  executionId: string;
  status: Extract<SyncJobStatus, 'success' | 'failed' | 'waiting_network' | 'waiting_auth' | 'retry'>;
  phase?: SyncJobPhase;
  nextAttemptAt?: string | null;
  errorClass?: SyncJobErrorClass;
  errorMessage?: string | null;
  completedOperations?: number;
  operationProgressJson?: string;
  updatedAt: string;
}): Promise<boolean> {
  const terminal = payload.status === 'success' || payload.status === 'failed';
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = ?,
        phase = COALESCE(?, phase),
        next_attempt_at = ?,
        error_class = ?,
        last_error_message = ?,
        completed_operations = COALESCE(?, completed_operations),
        operation_progress_json = COALESCE(?, operation_progress_json),
        completed_at = CASE WHEN ? THEN ? ELSE NULL END,
        result_acknowledged_at = CASE WHEN ? THEN NULL ELSE result_acknowledged_at END,
        updated_at = ?,
        execution_id = NULL,
        lease_expires_at = NULL
      WHERE job_id = ? AND execution_id = ? AND status = 'running'
    `,
    [
      payload.status,
      payload.phase ?? null,
      payload.nextAttemptAt ?? null,
      payload.errorClass ?? 'none',
      payload.errorMessage ?? null,
      payload.completedOperations ?? null,
      payload.operationProgressJson ?? null,
      terminal ? 1 : 0,
      payload.updatedAt,
      terminal ? 1 : 0,
      payload.updatedAt,
      payload.jobId,
      payload.executionId,
    ],
  ));
  return result.changes === 1;
}

export async function requestSyncJobCancellation(
  jobId: string,
  requestedAt: string,
): Promise<SyncJobRow | null> {
  return runJobWrite(async (db) => {
    await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'cancelling',
        cancel_requested_at = COALESCE(cancel_requested_at, ?),
        next_attempt_at = NULL,
        last_error_message = 'Cancelamento solicitado. Finalizando o ponto seguro atual.',
        updated_at = ?
      WHERE job_id = ?
        AND status IN (
          'pending', 'running', 'waiting_network', 'waiting_auth', 'retry', 'cancelling'
        )
    `,
    [requestedAt, requestedAt, jobId],
    );
    return getSyncJobById(jobId, db);
  });
}

export async function isSyncJobCancellationRequested(
  jobId: string,
  db?: DatabaseExecutor,
): Promise<boolean> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{
    status: SyncJobStatus;
    cancel_requested_at: string | null;
  }>(
    'SELECT status, cancel_requested_at FROM sync_jobs WHERE job_id = ? LIMIT 1',
    [jobId],
  );
  return Boolean(
    row && (row.status === 'cancelling' || row.cancel_requested_at != null),
  );
}

export async function completeSyncJobCancellation(
  jobId: string,
  completedAt: string,
  operationProgressJson?: string,
): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'cancelled',
        completed_at = ?,
        updated_at = ?,
        execution_id = NULL,
        lease_expires_at = NULL,
        next_attempt_at = NULL,
        last_error_message = NULL,
        operation_progress_json = COALESCE(?, operation_progress_json),
        result_acknowledged_at = NULL
      WHERE job_id = ? AND status = 'cancelling'
    `,
    [completedAt, completedAt, operationProgressJson ?? null, jobId],
  ));
  return result.changes === 1;
}

export async function acknowledgeSyncJobResult(
  jobId: string,
  acknowledgedAt: string,
): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET result_acknowledged_at = ?, updated_at = MAX(updated_at, ?)
      WHERE job_id = ?
        AND status IN ('success', 'failed', 'cancelled')
    `,
    [acknowledgedAt, acknowledgedAt, jobId],
  ));
  return result.changes === 1;
}

export async function reactivateWaitingAuthJobs(
  userId: number | null,
  updatedAt: string,
): Promise<number> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'pending',
        next_attempt_at = NULL,
        error_class = 'none',
        last_error_message = NULL,
        updated_at = ?
      WHERE (? IS NULL OR user_id = ?) AND status = 'waiting_auth'
    `,
    [updatedAt, userId, userId],
  ));
  return result.changes;
}

export async function markSyncJobWaitingForNetwork(
  jobId: string,
  updatedAt: string,
): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'waiting_network',
        error_class = 'network',
        last_error_message = 'Sem conexão. O sistema iniciará a sincronização quando a internet voltar.',
        next_attempt_at = NULL,
        updated_at = ?
      WHERE job_id = ? AND status = 'pending'
    `,
    [updatedAt, jobId],
  ));
  return result.changes === 1;
}

export async function suspendSyncJobsForLogout(
  userId: number,
  updatedAt: string,
): Promise<number> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'waiting_auth',
        error_class = 'auth',
        last_error_message = 'A sincronização foi pausada porque o usuário saiu do aplicativo.',
        next_attempt_at = NULL,
        execution_id = NULL,
        lease_expires_at = NULL,
        updated_at = ?
      WHERE user_id = ?
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
    `,
    [updatedAt, userId],
  ));
  return result.changes;
}

export async function markSyncJobsWaitingForAuth(payload: {
  userId: number;
  message: string;
  updatedAt: string;
}): Promise<number> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'waiting_auth',
        error_class = 'auth',
        last_error_message = ?,
        next_attempt_at = NULL,
        execution_id = NULL,
        lease_expires_at = NULL,
        updated_at = ?
      WHERE user_id = ?
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
    `,
    [payload.message, payload.updatedAt, payload.userId],
  ));
  return result.changes;
}

export async function cancelActiveSyncJobsForUser(
  userId: number,
  updatedAt: string,
): Promise<number> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'cancelled',
        completed_at = ?,
        updated_at = ?,
        execution_id = NULL,
        lease_expires_at = NULL
      WHERE user_id = ?
        AND status IN ('pending', 'running', 'waiting_network', 'waiting_auth', 'retry')
    `,
    [updatedAt, updatedAt, userId],
  ));
  return result.changes;
}

export async function retrySyncJob(
  jobId: string,
  userId: number,
  updatedAt: string,
): Promise<boolean> {
  const result = await runJobWrite((db) => db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'pending',
        attempt_count = 0,
        next_attempt_at = NULL,
        completed_at = NULL,
        cancel_requested_at = NULL,
        result_acknowledged_at = NULL,
        error_class = 'none',
        last_error_message = NULL,
        execution_id = NULL,
        lease_expires_at = NULL,
        updated_at = ?
      WHERE job_id = ? AND user_id = ?
        AND status IN ('failed', 'cancelled', 'waiting_auth', 'waiting_network', 'retry')
    `,
    [updatedAt, jobId, userId],
  ));
  return result.changes === 1;
}
