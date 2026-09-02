import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import {
  claimTransmissionBatch,
  claimTransmissionJob,
  completeTransmissionCancellation,
  confirmTransmissionBatch,
  failTransmissionBatch,
  finishTransmissionJob,
  getTransmissionJobById,
  recoverAbandonedSyncOutboxEvents,
  renewTransmissionJobLease,
  setTransmissionJobWaiting,
} from '@/src/database/repositories';
import type {
  SyncOutboxEventRow,
  TransmissionJobRow,
} from '@/src/database/types';
import { pushMobileSyncEvents } from '@/src/features/mobile-sync/api/mobile-sync-api';
import type { RemoteMobileSyncEventEnvelope } from '@/src/features/mobile-sync/types';
import {
  DeviceBlockedError,
  DeviceReauthorizationRequiredError,
  ensureDeviceCredentialForSync,
} from '@/src/features/device-auth/services/device-credential.service';
import {
  classifyTransmissionError,
  computeTransmissionBackoffMs,
  limitTransmissionRequestBatch,
  TRANSMISSION_BATCH_SIZE,
  TRANSMISSION_JOB_LEASE_MS,
} from '@/src/features/transmission/engine/transmission-policy';
import {
  createTransmissionCancellationContext,
  TransmissionCancelledError,
} from '@/src/features/transmission/engine/transmission-cancellation';
import { notifyTransmissionJobChanged } from '@/src/features/transmission/services/transmission-job-events';
import { logTransmissionEvent } from '@/src/features/transmission/services/transmission-telemetry';

export type TransmissionEngineOutcome = {
  jobId: string;
  state:
    | 'success'
    | 'partial_success'
    | 'retry'
    | 'failed'
    | 'cancelled'
    | 'busy'
    | 'not_found';
  shouldNativeRetry: boolean;
};

export type TransmissionEngineProgress = {
  jobId: string;
  detail: string;
  transmittedItems: number;
  totalItems: number;
  percentage: number;
};

function lockExpiresAt(): string {
  return new Date(Date.now() + TRANSMISSION_JOB_LEASE_MS).toISOString();
}

function nextAttemptAt(attemptCount: number): string {
  return new Date(Date.now() + computeTransmissionBackoffMs(attemptCount)).toISOString();
}

function mapEventToEnvelope(event: SyncOutboxEventRow): RemoteMobileSyncEventEnvelope {
  return {
    eventId: event.event_id,
    eventType: event.event_type,
    aggregateType: event.aggregate_type,
    aggregateKey: event.aggregate_key,
    storeId: event.store_id,
    deviceId: event.device_id,
    actorUserId: event.user_id,
    authorizationRevision: event.authorization_revision,
    schemaVersion: event.schema_version,
    payload: JSON.parse(event.payload_json) as Record<string, unknown>,
  };
}

async function reportProgress(
  job: TransmissionJobRow,
  onProgress?: (progress: TransmissionEngineProgress) => void | Promise<void>,
): Promise<void> {
  notifyTransmissionJobChanged();
  await onProgress?.({
    jobId: job.job_id,
    detail: `${job.routine_label}: ${job.transmitted_items} de ${job.total_items} (${job.progress_percent}%).`,
    transmittedItems: job.transmitted_items,
    totalItems: job.total_items,
    percentage: job.progress_percent,
  });
}

async function hasUsableNetwork(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return Boolean(state.isConnected) && state.isInternetReachable !== false;
}

function terminalOutcome(job: TransmissionJobRow): TransmissionEngineOutcome {
  return {
    jobId: job.job_id,
    state:
      job.status === 'success'
        ? 'success'
        : job.status === 'partial_success'
          ? 'partial_success'
          : job.status === 'cancelled'
            ? 'cancelled'
            : 'failed',
    shouldNativeRetry: false,
  };
}

export async function executePersistedTransmissionJob(payload: {
  jobId: string;
  executionId: string;
  onProgress?: (progress: TransmissionEngineProgress) => void | Promise<void>;
}): Promise<TransmissionEngineOutcome> {
  const initial = await getTransmissionJobById(payload.jobId);
  if (!initial) {
    return { jobId: payload.jobId, state: 'not_found', shouldNativeRetry: false };
  }
  if (['success', 'partial_success', 'failed', 'cancelled'].includes(initial.status)) {
    return terminalOutcome(initial);
  }
  if (initial.status === 'cancelling') {
    const cancelled = await completeTransmissionCancellation(
      initial.job_id,
      new Date().toISOString(),
    );
    notifyTransmissionJobChanged();
    return {
      jobId: initial.job_id,
      state: cancelled?.status === 'cancelled' ? 'cancelled' : 'failed',
      shouldNativeRetry: false,
    };
  }

  logTransmissionEvent('info', 'lock_acquire_requested', {
    jobId: initial.job_id,
    executionId: payload.executionId,
    routineCode: initial.routine_code,
    routineLabel: initial.routine_label,
    previousStatus: initial.status,
    previousLockOwner: initial.lock_owner,
    previousLockExpiresAt: initial.lock_expires_at,
  });
  await recoverAbandonedSyncOutboxEvents(new Date().toISOString());
  const claimedAt = new Date().toISOString();
  const claimedLockExpiresAt = lockExpiresAt();
  const job = await claimTransmissionJob({
    jobId: payload.jobId,
    executionId: payload.executionId,
    claimedAt,
    lockExpiresAt: claimedLockExpiresAt,
  });
  if (!job) {
    const current = await getTransmissionJobById(payload.jobId);
    if (current && ['success', 'partial_success', 'failed', 'cancelled'].includes(current.status)) {
      return terminalOutcome(current);
    }
    logTransmissionEvent('warn', 'lock_not_acquired', {
      jobId: payload.jobId,
      executionId: payload.executionId,
      routineCode: current?.routine_code,
      currentStatus: current?.status,
      currentLockOwner: current?.lock_owner,
      currentLockExpiresAt: current?.lock_expires_at,
    });
    return {
      jobId: payload.jobId,
      state: current?.status === 'cancelling' ? 'cancelled' : 'busy',
      shouldNativeRetry: true,
    };
  }
  logTransmissionEvent('info', 'lock_acquired', {
    jobId: job.job_id,
    executionId: payload.executionId,
    routineCode: job.routine_code,
    routineLabel: job.routine_label,
    acquiredAt: claimedAt,
    lockExpiresAt: claimedLockExpiresAt,
  });

  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const cancellation = createTransmissionCancellationContext(job.job_id);
  let claimedEvents: SyncOutboxEventRow[] = [];

  try {
    heartbeat = setInterval(() => {
      void renewTransmissionJobLease({
        jobId: job.job_id,
        executionId: payload.executionId,
        lockExpiresAt: lockExpiresAt(),
        updatedAt: new Date().toISOString(),
      }).catch((error) => {
        logTransmissionEvent('warn', 'lock_renewal_failed', {
          jobId: job.job_id,
          executionId: payload.executionId,
          routineCode: job.routine_code,
        }, error);
      });
    }, Math.floor(TRANSMISSION_JOB_LEASE_MS / 3));

    await cancellation.throwIfRequested();
    await ensureDeviceCredentialForSync([job.store_id], cancellation.signal);
    await cancellation.throwIfRequested();
    if (!(await hasUsableNetwork())) {
      throw Object.assign(new Error('Sem conexão. A transmissão será retomada quando a internet voltar.'), {
        code: 'ERR_NETWORK',
      });
    }

    while (true) {
      await cancellation.throwIfRequested();
      claimedEvents = await claimTransmissionBatch({
        jobId: job.job_id,
        executionId: payload.executionId,
        batchId: Crypto.randomUUID(),
        limit: TRANSMISSION_BATCH_SIZE,
        claimedAt: new Date().toISOString(),
        leaseExpiresAt: lockExpiresAt(),
      });
      if (claimedEvents.length === 0) break;

      logTransmissionEvent('info', 'batch_claimed', {
        jobId: job.job_id,
        executionId: payload.executionId,
        routineCode: job.routine_code,
        batchId: claimedEvents[0]?.batch_id ?? null,
        itemCount: claimedEvents.length,
        eventIds: claimedEvents.map((event) => event.event_id),
      });

      await cancellation.throwIfRequested();
      try {
        const requestEvents = limitTransmissionRequestBatch(claimedEvents);
        const response = await pushMobileSyncEvents({
          events: requestEvents.map(mapEventToEnvelope),
          signal: cancellation.signal,
        });
        logTransmissionEvent('info', 'batch_response_received', {
          jobId: job.job_id,
          executionId: payload.executionId,
          routineCode: job.routine_code,
          eventIds: requestEvents.map((event) => event.event_id),
          acknowledgementStatuses: response.acknowledgements.map(
            (acknowledgement) =>
              `${acknowledgement.eventId}:${acknowledgement.status}`,
          ),
        });
        const current = await confirmTransmissionBatch({
          jobId: job.job_id,
          acknowledgements: response.acknowledgements,
          claimedEvents,
          updatedAt: new Date().toISOString(),
          nextAttemptAt,
        });
        claimedEvents = [];
        await reportProgress(current, payload.onProgress);
        await cancellation.throwIfRequested();
      } catch (error) {
        if (await cancellation.isRequested()) throw error;
        const classified = classifyTransmissionError(error);
        logTransmissionEvent('warn', 'batch_interrupted', {
          jobId: job.job_id,
          executionId: payload.executionId,
          routineCode: job.routine_code,
          eventIds: claimedEvents.map((event) => event.event_id),
          errorClass: classified.errorClass,
          retryable: classified.retryable,
          httpStatus: classified.httpStatus,
        }, error);
        const current = await failTransmissionBatch({
          jobId: job.job_id,
          claimedEvents,
          errorClass: classified.errorClass,
          errorMessage: classified.message,
          httpStatus: classified.httpStatus,
          retryable: classified.retryable,
          updatedAt: new Date().toISOString(),
          nextAttemptAt,
        });
        claimedEvents = [];
        await reportProgress(current, payload.onProgress);
        throw error;
      }
    }

    await cancellation.throwIfRequested();
    const finished = await finishTransmissionJob({
      jobId: job.job_id,
      executionId: payload.executionId,
      updatedAt: new Date().toISOString(),
    });
    if (!finished) {
      return { jobId: job.job_id, state: 'failed', shouldNativeRetry: false };
    }
    logTransmissionEvent('info', 'job_finished', {
      jobId: finished.job_id,
      executionId: payload.executionId,
      routineCode: finished.routine_code,
      status: finished.status,
      transmittedItems: finished.transmitted_items,
      failedItems: finished.failed_items,
      pendingItems: finished.pending_items,
    });
    await reportProgress(finished, payload.onProgress);
    if (finished.status === 'retry' || finished.status === 'waiting_network') {
      return { jobId: job.job_id, state: 'retry', shouldNativeRetry: true };
    }
    return terminalOutcome(finished);
  } catch (error) {
    if (error instanceof TransmissionCancelledError || (await cancellation.isRequested())) {
      const cancelled = await completeTransmissionCancellation(
        job.job_id,
        new Date().toISOString(),
      );
      notifyTransmissionJobChanged();
      logTransmissionEvent('warn', 'job_cancelled', {
        jobId: job.job_id,
        executionId: payload.executionId,
        routineCode: job.routine_code,
      }, error);
      return {
        jobId: job.job_id,
        state: cancelled ? 'cancelled' : 'failed',
        shouldNativeRetry: false,
      };
    }

    const classified =
      error instanceof DeviceBlockedError
        ? {
            errorClass: 'device_revoked' as const,
            retryable: false,
            message: error.message,
            httpStatus: 403,
          }
        : error instanceof DeviceReauthorizationRequiredError
          ? {
              errorClass: 'device_auth' as const,
              retryable: false,
              message: error.message,
              httpStatus: 401,
            }
          : classifyTransmissionError(error);
    const current = await getTransmissionJobById(job.job_id);
    if (claimedEvents.length > 0) {
      await failTransmissionBatch({
        jobId: job.job_id,
        claimedEvents,
        errorClass: classified.errorClass,
        errorMessage: classified.message,
        httpStatus: classified.httpStatus,
        retryable: true,
        updatedAt: new Date().toISOString(),
        nextAttemptAt,
      });
    }
    const waitingForNetwork =
      classified.errorClass === 'network' || classified.errorClass === 'timeout';
    await setTransmissionJobWaiting({
      jobId: job.job_id,
      executionId: payload.executionId,
      status: waitingForNetwork ? 'waiting_network' : 'retry',
      errorClass: classified.errorClass,
      errorMessage: classified.message,
      nextAttemptAt: waitingForNetwork
        ? null
        : nextAttemptAt(current?.attempt_count ?? job.attempt_count),
      updatedAt: new Date().toISOString(),
    });
    logTransmissionEvent('warn', 'job_waiting_for_retry', {
      jobId: job.job_id,
      executionId: payload.executionId,
      routineCode: job.routine_code,
      status: waitingForNetwork ? 'waiting_network' : 'retry',
      errorClass: classified.errorClass,
      eventIds: claimedEvents.map((event) => event.event_id),
      retryable: true,
      httpStatus: classified.httpStatus,
    }, error);
    notifyTransmissionJobChanged();
    return { jobId: job.job_id, state: 'retry', shouldNativeRetry: true };
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    cancellation.release();
    const released = await getTransmissionJobById(job.job_id).catch(() => null);
    logTransmissionEvent('info', 'execution_released', {
      jobId: job.job_id,
      executionId: payload.executionId,
      routineCode: job.routine_code,
      persistedStatus: released?.status,
      persistedLockOwner: released?.lock_owner,
      persistedLockExpiresAt: released?.lock_expires_at,
    });
  }
}
