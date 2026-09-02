import {
  getLiveTransmissionExecution,
  getVisibleSyncJob,
  recoverTransmissionState,
} from '@/src/database/repositories';
import type { SyncJobRow, TransmissionJobRow } from '@/src/database/types';
import { logTransmissionEvent } from '@/src/features/transmission/services/transmission-telemetry';

const ACTIVE_SYNC_STATUSES = new Set([
  'pending',
  'running',
  'waiting_network',
  'waiting_auth',
  'retry',
  'cancelling',
]);

export async function getBlockingSyncJob(): Promise<SyncJobRow | null> {
  const job = await getVisibleSyncJob();
  return job && ACTIVE_SYNC_STATUSES.has(job.status) ? job : null;
}

export async function getBlockingTransmissionJob(): Promise<TransmissionJobRow | null> {
  const now = new Date().toISOString();
  const recovery = await recoverTransmissionState(now);
  if (
    recovery.recoveredOutboxEvents > 0 ||
    recovery.recoveredRunningJobs > 0 ||
    recovery.terminalizedJobs > 0
  ) {
    logTransmissionEvent('warn', 'sync_gate_recovered_state', { ...recovery });
  }
  return getLiveTransmissionExecution(now);
}

export async function assertSyncCanBeCreated(): Promise<void> {
  const transmission = await getBlockingTransmissionJob();
  if (!transmission) return;
  logTransmissionEvent('warn', 'global_sync_blocked_by_live_execution', {
    jobId: transmission.job_id,
    routineCode: transmission.routine_code,
    routineLabel: transmission.routine_label,
    persistedStatus: transmission.status,
    executionId: transmission.execution_id,
    lockOwner: transmission.lock_owner,
    lockExpiresAt: transmission.lock_expires_at,
  });
  throw new Error(
    `Já existe uma transmissão de ${transmission.routine_label.toLowerCase()} em andamento.`,
  );
}

export async function transmissionMustWaitForSync(): Promise<boolean> {
  return Boolean(await getBlockingSyncJob());
}
