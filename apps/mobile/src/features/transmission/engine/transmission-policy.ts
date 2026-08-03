import type {
  TransmissionErrorClass,
  TransmissionJobStatus,
} from '@/src/database/types';
import type { RemoteMobileSyncAcknowledgement } from '@/src/features/mobile-sync/types';
import { computeSyncBackoffMs, normalizeSyncExecutionError } from '@/src/features/sync/engine/sync-policy';

export const TRANSMISSION_BATCH_SIZE = 25;
export const TRANSMISSION_JOB_LEASE_MS = 2 * 60 * 1000;

const ACTIVE_STATUSES = new Set<TransmissionJobStatus>([
  'pending',
  'running',
  'waiting_network',
  'retry',
  'cancelling',
]);

export function isActiveTransmissionStatus(
  status: TransmissionJobStatus,
): boolean {
  return ACTIVE_STATUSES.has(status);
}

export function shouldStartTransmissionWorker(
  status: TransmissionJobStatus,
  queuedBehindSync: boolean,
): boolean {
  return (
    !queuedBehindSync &&
    (status === 'pending' || status === 'waiting_network' || status === 'retry')
  );
}

export function calculateTransmissionProgress(
  transmittedItems: number,
  totalItems: number,
): number {
  if (totalItems <= 0) return 0;
  return Math.max(
    0,
    Math.min(100, Math.floor((transmittedItems / totalItems) * 100)),
  );
}

export function calculateTransmissionPendingItems(
  totalItems: number,
  transmittedItems: number,
  failedItems: number,
): number {
  return Math.max(0, totalItems - transmittedItems - failedItems);
}

export function resolveTransmissionAcknowledgement(
  status: 'processed' | 'duplicate' | 'temporary_error' | 'permanent_error' | null,
  attemptCount: number,
): {
  itemStatus: 'transmitted' | 'retry' | 'failed';
  confirmed: boolean;
  retryable: boolean;
  exhausted: boolean;
} {
  if (status === 'processed' || status === 'duplicate') {
    return {
      itemStatus: 'transmitted',
      confirmed: true,
      retryable: false,
      exhausted: false,
    };
  }
  // O item encerra esta execucao do job como falha para nao bloquear as demais
  // rotinas. A outbox continua separadamente em failed/temporary, com o mesmo
  // eventId e backoff, portanto o evento nao confirmado segue retransmissivel.
  void attemptCount;
  return {
    itemStatus: 'failed',
    confirmed: false,
    retryable: true,
    exhausted: false,
  };
}

export function normalizeTransmissionBatchSize(requested?: number | null): number {
  if (!Number.isFinite(requested)) return TRANSMISSION_BATCH_SIZE;
  const finiteRequested = Number(requested);
  return Math.max(
    1,
    Math.min(TRANSMISSION_BATCH_SIZE, Math.floor(finiteRequested)),
  );
}

export function limitTransmissionRequestBatch<T>(
  events: readonly T[],
): T[] {
  return events.slice(0, TRANSMISSION_BATCH_SIZE);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidProcessedAt(value: unknown): value is string {
  return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
}

export function indexUnequivocalTransmissionAcknowledgements(
  expectedEventIds: readonly string[],
  acknowledgements: unknown,
): ReadonlyMap<string, RemoteMobileSyncAcknowledgement> | null {
  if (!Array.isArray(acknowledgements)) return null;

  const expectedIds = new Set(expectedEventIds);
  if (expectedIds.size !== expectedEventIds.length) return null;

  const indexed = new Map<string, RemoteMobileSyncAcknowledgement>();
  const seenEventIds = new Set<string>();
  for (const rawAcknowledgement of acknowledgements) {
    if (!rawAcknowledgement || typeof rawAcknowledgement !== 'object') return null;

    const acknowledgement = rawAcknowledgement as Partial<RemoteMobileSyncAcknowledgement>;
    if (
      !isNonEmptyString(acknowledgement.eventId) ||
      !expectedIds.has(acknowledgement.eventId) ||
      seenEventIds.has(acknowledgement.eventId) ||
      ![
        'processed',
        'duplicate',
        'temporary_error',
        'permanent_error',
      ].includes(acknowledgement.status ?? '')
    ) {
      return null;
    }
    seenEventIds.add(acknowledgement.eventId);

    if (
      (acknowledgement.status === 'processed' ||
        acknowledgement.status === 'duplicate') &&
      (!isNonEmptyString(acknowledgement.receiptId) ||
        !isValidProcessedAt(acknowledgement.processedAt))
    ) {
      continue;
    }

    indexed.set(
      acknowledgement.eventId,
      acknowledgement as RemoteMobileSyncAcknowledgement,
    );
  }

  return indexed;
}

export function findUnequivocalTransmissionAcknowledgement(
  eventId: string,
  acknowledgements: unknown,
): RemoteMobileSyncAcknowledgement | null {
  return (
    indexUnequivocalTransmissionAcknowledgements(
      [eventId],
      acknowledgements,
    )?.get(eventId) ?? null
  );
}

export function resolveTransmissionTerminalStatus(payload: {
  transmittedItems: number;
  failedItems: number;
  pendingItems: number;
}): Extract<TransmissionJobStatus, 'success' | 'partial_success' | 'failed'> {
  if (payload.pendingItems > 0) return 'failed';
  if (payload.failedItems === 0) return 'success';
  return payload.transmittedItems > 0 ? 'partial_success' : 'failed';
}

export function computeTransmissionBackoffMs(attemptCount: number): number {
  return computeSyncBackoffMs(attemptCount);
}

export function classifyTransmissionError(error: unknown): {
  errorClass: TransmissionErrorClass;
  retryable: boolean;
  message: string;
  httpStatus: number | null;
} {
  const normalized = normalizeSyncExecutionError(error);
  const httpStatus = normalized.httpStatus;
  let errorClass: TransmissionErrorClass;

  if (normalized.errorClass === 'auth') {
    errorClass = httpStatus === 403 ? 'device_revoked' : 'device_auth';
  } else if (normalized.errorClass === 'http_permanent') {
    errorClass = httpStatus === 403 ? 'permission' : 'business';
  } else if (normalized.errorClass === 'http_transient') {
    errorClass = 'http_transient';
  } else {
    errorClass = normalized.errorClass;
  }

  return {
    errorClass,
    retryable: normalized.retryable,
    message: normalized.message,
    httpStatus,
  };
}
