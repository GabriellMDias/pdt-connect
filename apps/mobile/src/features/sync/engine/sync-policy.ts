import type {
  SyncJobErrorClass,
  SyncJobPhase,
  SyncJobRow,
  SyncJobStatus,
  SyncJobType,
} from '@/src/database/types';

export const SYNC_JOB_MAX_ATTEMPTS = 8;
export const SYNC_JOB_LEASE_MS = 2 * 60 * 1000;
export const SYNC_OUTBOX_LEASE_MS = 2 * 60 * 1000;

export const FULL_SYNC_PHASES: readonly SyncJobPhase[] = [
  'users',
  'bootstrap',
  'products',
  'exchange_reasons',
  'consumption_reasons',
  'breakage_reasons',
  'loss_reasons',
  'production_recipes',
  'balance_headers',
  'finalize',
];

// Mantido apenas para concluir com seguranca jobs legados do antigo fluxo de
// envio. A sincronizacao nao transmite mais registros da outbox.
export const PUSH_SYNC_PHASES: readonly SyncJobPhase[] = [];

const TERMINAL_STATUSES = new Set<SyncJobStatus>(['success', 'failed', 'cancelled']);

const ALLOWED_TRANSITIONS: Readonly<Record<SyncJobStatus, readonly SyncJobStatus[]>> = {
  pending: ['running', 'cancelling', 'cancelled'],
  running: [
    'waiting_network',
    'waiting_auth',
    'retry',
    'success',
    'failed',
    'cancelling',
    'cancelled',
  ],
  waiting_network: ['pending', 'running', 'retry', 'cancelling', 'cancelled'],
  waiting_auth: ['pending', 'running', 'cancelling', 'cancelled'],
  retry: ['pending', 'running', 'failed', 'cancelling', 'cancelled'],
  cancelling: ['cancelled'],
  success: [],
  failed: ['pending', 'cancelled'],
  cancelled: ['pending'],
};

export type SyncCheckpoint = {
  completedPhases: SyncJobPhase[];
  cursors: Record<string, string | null>;
};

export class SyncExecutionError extends Error {
  readonly errorClass: SyncJobErrorClass;
  readonly retryable: boolean;
  readonly httpStatus: number | null;

  constructor(payload: {
    message: string;
    errorClass: SyncJobErrorClass;
    retryable: boolean;
    httpStatus?: number | null;
    cause?: unknown;
  }) {
    super(payload.message, { cause: payload.cause });
    this.name = 'SyncExecutionError';
    this.errorClass = payload.errorClass;
    this.retryable = payload.retryable;
    this.httpStatus = payload.httpStatus ?? null;
  }
}

export function phasesForJobType(jobType: SyncJobType): readonly SyncJobPhase[] {
  return jobType === 'push' ? PUSH_SYNC_PHASES : FULL_SYNC_PHASES;
}

export function emptySyncCheckpoint(): SyncCheckpoint {
  return {
    completedPhases: [],
    cursors: {},
  };
}

export function parseSyncCheckpoint(raw: string | null): SyncCheckpoint {
  if (!raw) return emptySyncCheckpoint();

  try {
    const parsed = JSON.parse(raw) as Partial<SyncCheckpoint>;
    return {
      completedPhases: Array.isArray(parsed.completedPhases)
        ? parsed.completedPhases.filter(
            (phase): phase is SyncJobPhase =>
              typeof phase === 'string' &&
              [...FULL_SYNC_PHASES, 'queued', 'complete'].includes(phase as SyncJobPhase),
          )
        : [],
      cursors:
        parsed.cursors && typeof parsed.cursors === 'object'
          ? (parsed.cursors as Record<string, string | null>)
          : {},
    };
  } catch {
    return emptySyncCheckpoint();
  }
}

export function getRemainingPhases(
  jobType: SyncJobType,
  checkpoint: SyncCheckpoint,
): SyncJobPhase[] {
  const completed = new Set(checkpoint.completedPhases);
  return phasesForJobType(jobType).filter((phase) => !completed.has(phase));
}

export function appendCompletedPhase(
  checkpoint: SyncCheckpoint,
  phase: SyncJobPhase,
  cursor?: string | null,
): SyncCheckpoint {
  return {
    completedPhases: Array.from(new Set([...checkpoint.completedPhases, phase])),
    cursors:
      cursor === undefined
        ? checkpoint.cursors
        : {
            ...checkpoint.cursors,
            [phase]: cursor,
          },
  };
}

export function canTransitionSyncJob(
  from: SyncJobStatus,
  to: SyncJobStatus,
): boolean {
  return from === to || ALLOWED_TRANSITIONS[from].includes(to);
}

export function isActiveSyncJobStatus(status: SyncJobStatus): boolean {
  return !TERMINAL_STATUSES.has(status);
}

export function isLeaseExpired(
  leaseExpiresAt: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (!leaseExpiresAt) return true;
  const expiresAtMs = new Date(leaseExpiresAt).getTime();
  return !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs;
}

export function canAcquireSyncJobLease(
  job: Pick<SyncJobRow, 'status' | 'lease_expires_at' | 'execution_id'>,
  executionId: string,
  nowMs: number = Date.now(),
): boolean {
  if (job.status !== 'running') return true;
  if (job.execution_id === executionId) return true;
  return isLeaseExpired(job.lease_expires_at, nowMs);
}

export function isRunnableSyncJob(
  job: Pick<SyncJobRow, 'status' | 'next_attempt_at' | 'lease_expires_at'>,
  nowMs: number = Date.now(),
): boolean {
  if (job.status === 'running') {
    return isLeaseExpired(job.lease_expires_at, nowMs);
  }

  if (!['pending', 'waiting_network', 'retry'].includes(job.status)) {
    return false;
  }

  if (!job.next_attempt_at) return true;
  const nextAttemptMs = new Date(job.next_attempt_at).getTime();
  return !Number.isFinite(nextAttemptMs) || nextAttemptMs <= nowMs;
}

export function selectNextRunnableSyncJob<T extends SyncJobRow>(
  jobs: readonly T[],
  nowMs: number = Date.now(),
): T | null {
  return (
    jobs
      .filter((job) => isRunnableSyncJob(job, nowMs))
      .sort((left, right) => {
        const leftCreated = new Date(left.created_at).getTime();
        const rightCreated = new Date(right.created_at).getTime();
        return leftCreated - rightCreated || left.job_id.localeCompare(right.job_id);
      })[0] ?? null
  );
}

export function computeSyncBackoffMs(
  attemptCount: number,
  randomUnit: number = Math.random(),
): number {
  const baseSeconds = [15, 30, 60, 120, 300, 600, 1_200, 3_600];
  const index = Math.max(0, Math.min(attemptCount - 1, baseSeconds.length - 1));
  const jitterMs = Math.floor(Math.max(0, Math.min(randomUnit, 1)) * 5_000);
  return (baseSeconds[index] ?? 3_600) * 1_000 + jitterMs;
}

export function classifyHttpFailure(httpStatus: number): Pick<
  SyncExecutionError,
  'errorClass' | 'retryable'
> {
  if (httpStatus === 401) {
    return { errorClass: 'auth', retryable: false };
  }
  if (httpStatus === 408 || httpStatus === 425 || httpStatus === 429 || httpStatus >= 500) {
    return { errorClass: 'http_transient', retryable: true };
  }
  if (httpStatus === 409) {
    return { errorClass: 'conflict', retryable: false };
  }
  if (httpStatus === 400 || httpStatus === 422) {
    return { errorClass: 'validation', retryable: false };
  }
  return { errorClass: 'http_permanent', retryable: false };
}

export function normalizeSyncExecutionError(error: unknown): SyncExecutionError {
  if (error instanceof SyncExecutionError) return error;

  const candidate = error as {
    code?: unknown;
    message?: unknown;
    response?: { status?: unknown };
  };
  const status = Number(candidate?.response?.status);
  const message =
    typeof candidate?.message === 'string' && candidate.message.trim()
      ? candidate.message.trim()
      : 'Falha desconhecida durante a sincronização.';

  if (Number.isFinite(status) && status > 0) {
    const classified = classifyHttpFailure(status);
    return new SyncExecutionError({
      message,
      errorClass: classified.errorClass,
      retryable: classified.retryable,
      httpStatus: status,
      cause: error,
    });
  }

  const code = typeof candidate?.code === 'string' ? candidate.code.toUpperCase() : '';
  const normalizedMessage = message.toLowerCase();
  if (code === 'ECONNABORTED' || normalizedMessage.includes('timeout')) {
    return new SyncExecutionError({
      message,
      errorClass: 'timeout',
      retryable: true,
      cause: error,
    });
  }
  if (
    ['ERR_NETWORK', 'ENETUNREACH', 'ECONNRESET', 'EAI_AGAIN'].includes(code) ||
    normalizedMessage.includes('network') ||
    normalizedMessage.includes('internet') ||
    normalizedMessage.includes('sem resposta')
  ) {
    return new SyncExecutionError({
      message,
      errorClass: 'network',
      retryable: true,
      cause: error,
    });
  }
  if (
    normalizedMessage.includes('sqlite') ||
    normalizedMessage.includes('database is locked')
  ) {
    return new SyncExecutionError({
      message,
      errorClass: 'sqlite',
      retryable: true,
      cause: error,
    });
  }

  return new SyncExecutionError({
    message,
    errorClass: 'unknown',
    retryable: false,
    cause: error,
  });
}
