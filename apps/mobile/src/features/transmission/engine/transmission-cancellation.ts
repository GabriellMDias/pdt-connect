import { isTransmissionCancellationRequested } from '@/src/database/repositories';

const activeControllers = new Map<string, AbortController>();

export class TransmissionCancelledError extends Error {
  constructor(public readonly jobId: string) {
    super('A transmissão foi cancelada pelo usuário.');
    this.name = 'TransmissionCancelledError';
  }
}

export function createTransmissionCancellationContext(jobId: string): {
  signal: AbortSignal;
  isRequested: () => Promise<boolean>;
  throwIfRequested: () => Promise<void>;
  release: () => void;
} {
  const controller = new AbortController();
  activeControllers.set(jobId, controller);
  const isRequested = async () =>
    controller.signal.aborted || (await isTransmissionCancellationRequested(jobId));
  return {
    signal: controller.signal,
    isRequested,
    throwIfRequested: async () => {
      if (await isRequested()) throw new TransmissionCancelledError(jobId);
    },
    release: () => {
      if (activeControllers.get(jobId) === controller) {
        activeControllers.delete(jobId);
      }
    },
  };
}

export function abortActiveTransmissionRequest(jobId: string): void {
  activeControllers.get(jobId)?.abort();
}
