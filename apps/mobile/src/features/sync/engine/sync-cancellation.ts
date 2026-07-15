import { isSyncJobCancellationRequested } from '@/src/database/repositories';

const activeControllers = new Map<string, AbortController>();

export class SyncCancelledError extends Error {
  constructor(public readonly jobId: string) {
    super('A sincronização foi cancelada pelo usuário.');
    this.name = 'SyncCancelledError';
  }
}

export function createSyncCancellationContext(jobId: string): {
  signal: AbortSignal;
  isRequested: () => Promise<boolean>;
  throwIfRequested: () => Promise<void>;
  release: () => void;
} {
  const controller = new AbortController();
  activeControllers.set(jobId, controller);
  const isRequested = async () =>
    controller.signal.aborted || (await isSyncJobCancellationRequested(jobId));
  return {
    signal: controller.signal,
    isRequested,
    throwIfRequested: async () => {
      if (await isRequested()) throw new SyncCancelledError(jobId);
    },
    release: () => {
      if (activeControllers.get(jobId) === controller) {
        activeControllers.delete(jobId);
      }
    },
  };
}

export function abortActiveSyncRequest(jobId: string): void {
  activeControllers.get(jobId)?.abort();
}

export function throwIfSyncSignalAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('A sincronização foi cancelada pelo usuário.');
  error.name = 'AbortError';
  throw error;
}
