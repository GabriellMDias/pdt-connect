import type {
  TransmissionErrorClass,
  TransmissionJobStatus,
} from '@/src/database/types';
import { computeSyncBackoffMs, normalizeSyncExecutionError } from '@/src/features/sync/engine/sync-policy';

export const TRANSMISSION_BATCH_SIZE = 25;
export const TRANSMISSION_JOB_LEASE_MS = 2 * 60 * 1000;
export const TRANSMISSION_MAX_ATTEMPTS = 8;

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
  const temporary = status == null || status === 'temporary_error';
  const exhausted = temporary && attemptCount >= TRANSMISSION_MAX_ATTEMPTS;
  return {
    itemStatus: temporary && !exhausted ? 'retry' : 'failed',
    confirmed: false,
    retryable: temporary && !exhausted,
    exhausted,
  };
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
