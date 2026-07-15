import type { SyncJobStatus } from '@/src/database/types';

export function shouldAutoDismissSyncModal(status: SyncJobStatus): boolean {
  return status === 'success' || status === 'cancelled';
}
