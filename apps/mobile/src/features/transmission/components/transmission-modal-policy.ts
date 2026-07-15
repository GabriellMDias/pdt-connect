import type {
  TransmissionJobRow,
  TransmissionJobStatus,
} from '@/src/database/types';

type TransmissionModalJob = Pick<
  TransmissionJobRow,
  'status' | 'trigger_source'
>;

const TERMINAL_STATUSES = new Set<TransmissionJobStatus>([
  'success',
  'partial_success',
  'failed',
  'cancelled',
]);

export function shouldShowTransmissionModal(job: TransmissionModalJob): boolean {
  return job.trigger_source === 'user';
}

export function shouldSilentlyAcknowledgeTransmissionResult(
  job: TransmissionModalJob,
): boolean {
  return job.trigger_source === 'auto_after_save'
    && TERMINAL_STATUSES.has(job.status);
}

export function shouldAutoDismissTransmissionModal(
  status: TransmissionJobStatus,
): boolean {
  return TERMINAL_STATUSES.has(status);
}
