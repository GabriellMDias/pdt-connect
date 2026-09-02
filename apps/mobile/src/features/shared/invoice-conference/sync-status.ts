import type {
  SyncFailureClass,
  SyncOutboxEventStatus,
} from '@/src/database/types';

export type InvoiceConferenceSyncStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'error_temporary'
  | 'error_permanent';

export function resolveInvoiceConferenceSyncStatus(input: {
  outboxStatus: SyncOutboxEventStatus | null;
  transmissionStatus: string;
  failureClass: SyncFailureClass | null;
  serverAckStatus: string | null;
}): InvoiceConferenceSyncStatus {
  // When an outbox row exists it is authoritative. The denormalized domain
  // column may be stale, but must never turn an unconfirmed event into `sent`.
  if (input.outboxStatus === 'success') return 'sent';
  if (input.outboxStatus === 'sending') return 'sending';
  if (input.outboxStatus === 'pending') return 'pending';
  if (input.outboxStatus === 'failed') {
    return input.failureClass === 'permanent' ||
      input.serverAckStatus === 'permanent_error'
      ? 'error_permanent'
      : 'error_temporary';
  }
  if (input.transmissionStatus === 'sent') return 'sent';
  if (input.transmissionStatus === 'failed') {
    return input.failureClass === 'permanent' ||
      input.serverAckStatus === 'permanent_error'
      ? 'error_permanent'
      : 'error_temporary';
  }
  if (input.transmissionStatus === 'sending') return 'sending';
  return 'pending';
}
