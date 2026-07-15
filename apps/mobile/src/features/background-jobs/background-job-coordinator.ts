import {
  getActiveTransmissionJob,
  getVisibleSyncJob,
} from '@/src/database/repositories';
import type { SyncJobRow, TransmissionJobRow } from '@/src/database/types';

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
  return getActiveTransmissionJob();
}

export async function assertSyncCanBeCreated(): Promise<void> {
  const transmission = await getBlockingTransmissionJob();
  if (!transmission) return;
  throw new Error(
    `Já existe uma transmissão de ${transmission.routine_label.toLowerCase()} em andamento.`,
  );
}

export async function transmissionMustWaitForSync(): Promise<boolean> {
  return Boolean(await getBlockingSyncJob());
}
