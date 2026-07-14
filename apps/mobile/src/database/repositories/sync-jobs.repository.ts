import { runInTransaction } from '@/src/database/client';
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

export async function countPendingSyncOperations(
  userId: number,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE user_id = ?
        AND (
          status = 'pending'
          OR (status = 'failed' AND failure_class = 'temporary')
          OR status = 'sending'
        )
    `,
    [userId],
  );
  return Number(row?.total ?? 0);
}

export async function createOrReuseSyncJob(
  input: SyncJobInsertInput,
): Promise<{ job: SyncJobRow; created: boolean }> {
  const db = await getReadyDatabase();

  return runInTransaction(db, async () => {
    const existing = await db.getFirstAsync<SyncJobRow>(
      `
        SELECT *
        FROM sync_jobs
        WHERE user_id = ?
          AND status IN (
            'pending',
            'running',
            'waiting_network',
            'waiting_auth',
            'retry'
          )
        ORDER BY created_at ASC
        LIMIT 1
      `,
      [input.userId],
    );

    if (existing && isActiveSyncJobStatus(existing.status)) {
      return { job: existing, created: false };
    }

    await db.runAsync(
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
          checkpoint_json
        )
        VALUES (?, ?, ?, ?, ?, 'pending', 'queued', ?, 0, ?, ?, 0, 'none', ?)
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
      ],
    );

    const created = await db.getFirstAsync<SyncJobRow>(
      'SELECT * FROM sync_jobs WHERE job_id = ? LIMIT 1',
      [input.jobId],
    );
    if (!created) {
      throw new Error('O job de sincronizacao nao foi persistido.');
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
  updatedAt: string;
}): Promise<SyncJobRow | null> {
  const db = await getReadyDatabase();
  await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        job_type = 'full',
        store_id = ?,
        reason = ?,
        total_operations = MAX(total_operations, ?),
        updated_at = ?
      WHERE job_id = ? AND user_id = ? AND job_type = 'push'
        AND status IN ('pending', 'waiting_network', 'waiting_auth', 'retry')
    `,
    [
      payload.storeId,
      payload.reason,
      payload.totalOperations,
      payload.updatedAt,
      payload.jobId,
      payload.userId,
    ],
  );
  return getSyncJobById(payload.jobId, db);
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
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
      ORDER BY created_at ASC, job_id ASC
    `,
    [userId],
  );
  return selectNextRunnableSyncJob(rows);
}

export async function recoverAbandonedSyncJobs(
  nowIso: string,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const result = await executor.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'retry',
        execution_id = NULL,
        lease_expires_at = NULL,
        next_attempt_at = ?,
        error_class = 'unknown',
        last_error_message = 'Execucao anterior interrompida; o job sera retomado do checkpoint.',
        updated_at = ?
      WHERE status = 'running'
        AND (lease_expires_at IS NULL OR lease_expires_at <= ?)
    `,
    [nowIso, nowIso, nowIso],
  );
  return result.changes;
}

export async function claimSyncJob(payload: {
  jobId: string;
  executionId: string;
  claimedAt: string;
  leaseExpiresAt: string;
}): Promise<SyncJobRow | null> {
  const db = await getReadyDatabase();

  return runInTransaction(db, async () => {
    await recoverAbandonedSyncJobs(payload.claimedAt, db);
    const job = await getSyncJobById(payload.jobId, db);
    if (!job) return null;
    if (job.attempt_count >= SYNC_JOB_MAX_ATTEMPTS && job.status !== 'running') {
      await db.runAsync(
        `
          UPDATE sync_jobs
          SET
            status = 'failed',
            error_class = 'unknown',
            last_error_message = 'Limite de tentativas automaticas atingido.',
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

    const result = await db.runAsync(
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
    return getSyncJobById(payload.jobId, db);
  });
}

export async function renewSyncJobLease(payload: {
  jobId: string;
  executionId: string;
  leaseExpiresAt: string;
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET lease_expires_at = ?, updated_at = ?
      WHERE job_id = ? AND execution_id = ? AND status = 'running'
    `,
    [payload.leaseExpiresAt, payload.updatedAt, payload.jobId, payload.executionId],
  );
  return result.changes === 1;
}

export async function updateSyncJobProgress(payload: {
  jobId: string;
  executionId: string;
  phase: SyncJobPhase;
  completedOperations: number;
  totalOperations?: number;
  checkpointJson: string;
  leaseExpiresAt: string;
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        phase = ?,
        completed_operations = ?,
        total_operations = MAX(total_operations, COALESCE(?, total_operations)),
        checkpoint_json = ?,
        lease_expires_at = ?,
        updated_at = ?
      WHERE job_id = ? AND execution_id = ? AND status = 'running'
    `,
    [
      payload.phase,
      payload.completedOperations,
      payload.totalOperations ?? null,
      payload.checkpointJson,
      payload.leaseExpiresAt,
      payload.updatedAt,
      payload.jobId,
      payload.executionId,
    ],
  );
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
  updatedAt: string;
}): Promise<boolean> {
  const db = await getReadyDatabase();
  const terminal = payload.status === 'success' || payload.status === 'failed';
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = ?,
        phase = COALESCE(?, phase),
        next_attempt_at = ?,
        error_class = ?,
        last_error_message = ?,
        completed_operations = COALESCE(?, completed_operations),
        completed_at = CASE WHEN ? THEN ? ELSE NULL END,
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
      terminal ? 1 : 0,
      payload.updatedAt,
      payload.updatedAt,
      payload.jobId,
      payload.executionId,
    ],
  );
  return result.changes === 1;
}

export async function reactivateWaitingAuthJobs(
  userId: number,
  updatedAt: string,
): Promise<number> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'pending',
        next_attempt_at = NULL,
        error_class = 'none',
        last_error_message = NULL,
        updated_at = ?
      WHERE user_id = ? AND status = 'waiting_auth'
    `,
    [updatedAt, userId],
  );
  return result.changes;
}

export async function markSyncJobWaitingForNetwork(
  jobId: string,
  updatedAt: string,
): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'waiting_network',
        error_class = 'network',
        last_error_message = 'Sem conexao. O sistema iniciara a sincronizacao quando a internet voltar.',
        next_attempt_at = NULL,
        updated_at = ?
      WHERE job_id = ? AND status = 'pending'
    `,
    [updatedAt, jobId],
  );
  return result.changes === 1;
}

export async function suspendSyncJobsForLogout(
  userId: number,
  updatedAt: string,
): Promise<number> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'waiting_auth',
        error_class = 'auth',
        last_error_message = 'A sincronizacao foi pausada porque o usuario saiu do aplicativo.',
        next_attempt_at = NULL,
        execution_id = NULL,
        lease_expires_at = NULL,
        updated_at = ?
      WHERE user_id = ?
        AND status IN ('pending', 'running', 'waiting_network', 'retry')
    `,
    [updatedAt, userId],
  );
  return result.changes;
}

export async function markSyncJobsWaitingForAuth(payload: {
  userId: number;
  message: string;
  updatedAt: string;
}): Promise<number> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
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
  );
  return result.changes;
}

export async function cancelActiveSyncJobsForUser(
  userId: number,
  updatedAt: string,
): Promise<number> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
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
  );
  return result.changes;
}

export async function retrySyncJob(
  jobId: string,
  userId: number,
  updatedAt: string,
): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await db.runAsync(
    `
      UPDATE sync_jobs
      SET
        status = 'pending',
        attempt_count = 0,
        next_attempt_at = NULL,
        completed_at = NULL,
        error_class = 'none',
        last_error_message = NULL,
        execution_id = NULL,
        lease_expires_at = NULL,
        updated_at = ?
      WHERE job_id = ? AND user_id = ?
        AND status IN ('failed', 'cancelled', 'waiting_auth', 'waiting_network', 'retry')
    `,
    [updatedAt, jobId, userId],
  );
  return result.changes === 1;
}
