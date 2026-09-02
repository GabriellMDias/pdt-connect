import * as Crypto from 'expo-crypto';
import * as BackgroundTask from 'expo-background-task';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import PdtSyncWorker from '@/modules/pdt-sync-worker';
import {
  acknowledgeTransmissionResult,
  completeTransmissionCancellation,
  createTransmissionJobSnapshot,
  getActiveTransmissionJob,
  getNextDeferredSyncOutboxRetryAt,
  getOldestRetransmittableSyncOutboxEvent,
  getTransmissionJobById,
  markTransmissionWaitingForNetwork,
  recoverTransmissionState,
  requestTransmissionCancellation,
} from '@/src/database/repositories';
import type {
  TransmissionJobRow,
  TransmissionRoutineCode,
} from '@/src/database/types';
import { bootstrapDatabase } from '@/src/database/migrator';
import {
  executePersistedTransmissionJob,
  type TransmissionEngineOutcome,
} from '@/src/features/transmission/engine/transmission-engine';
import { abortActiveTransmissionRequest } from '@/src/features/transmission/engine/transmission-cancellation';
import { formatPtBrCount } from '@/src/features/shared/text/pt-br';
import { notifyTransmissionJobChanged } from '@/src/features/transmission/services/transmission-job-events';
import { notifyTransmissionDataChanged } from '@/src/features/transmission/services/transmission-data-events';
import { transmissionMustWaitForSync } from '@/src/features/background-jobs/background-job-coordinator';
import { shouldSilentlyAcknowledgeTransmissionResult } from '@/src/features/transmission/components/transmission-modal-policy';
import { resolveTransmissionRoutine } from '@/src/features/transmission/engine/transmission-routines';
import { shouldStartTransmissionWorker } from '@/src/features/transmission/engine/transmission-policy';
import { logTransmissionEvent } from '@/src/features/transmission/services/transmission-telemetry';

const CANCELLATION_SETTLE_TIMEOUT_MS = 20_000;
const CANCELLATION_POLL_INTERVAL_MS = 250;
const LOCAL_RECOVERY_MAX_DELAY_MS = 60_000;
export const TRANSMISSION_RECOVERY_TASK_NAME = 'pdt-connect-transmission-recovery';

let localRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
let localRecoveryDeadline = 0;

function clearLocalRecoveryTimer(): void {
  if (localRecoveryTimer) clearTimeout(localRecoveryTimer);
  localRecoveryTimer = null;
  localRecoveryDeadline = 0;
}

function scheduleLocalRecovery(retryAt: string | null, reason: string): void {
  if (Platform.OS === 'android' && PdtSyncWorker) return;
  const requestedDeadline = retryAt ? Date.parse(retryAt) : Date.now() + 1_000;
  const deadline = Number.isFinite(requestedDeadline)
    ? Math.max(Date.now() + 1_000, requestedDeadline)
    : Date.now() + 1_000;
  if (localRecoveryTimer && localRecoveryDeadline <= deadline) return;
  clearLocalRecoveryTimer();
  localRecoveryDeadline = deadline;
  const delay = Math.min(
    LOCAL_RECOVERY_MAX_DELAY_MS,
    Math.max(1_000, deadline - Date.now()),
  );
  logTransmissionEvent('info', 'local_recovery_scheduled', {
    reason,
    retryAt,
    delayMs: delay,
  });
  localRecoveryTimer = setTimeout(() => {
    localRecoveryTimer = null;
    localRecoveryDeadline = 0;
    void resumePersistedTransmission().catch((error) => {
      logTransmissionEvent('error', 'local_recovery_failed', { reason }, error);
      scheduleLocalRecovery(null, 'recovery_error');
    });
  }, delay);
}

export type EnqueueTransmissionInput = {
  routineCode: TransmissionRoutineCode;
  routineLabel: string;
  eventTypePrefix: string;
  aggregateKeyPrefix?: string | null;
  triggeredByUserId?: number | null;
  storeId: number;
  triggerSource: 'user' | 'auto_after_save';
};

async function createRecoveryJobFromOldestEligibleEvent(
  createdAt: string,
): Promise<TransmissionJobRow | null> {
  const oldest = await getOldestRetransmittableSyncOutboxEvent(createdAt);
  if (!oldest) return null;
  const routine = resolveTransmissionRoutine(oldest.event_type);
  if (!routine) return null;

  const result = await createTransmissionJobSnapshot({
    jobId: Crypto.randomUUID(),
    routineCode: routine.code,
    routineLabel: routine.label,
    eventTypePrefix: routine.eventTypePrefix,
    aggregateKeyPrefix: null,
    triggeredByUserId: oldest.user_id,
    storeId: oldest.store_id,
    triggerSource: 'auto_after_save',
    createdAt,
  });
  return result.job;
}

async function requestAndroidNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
}

async function registerTransmissionRecoveryTask(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await BackgroundTask.registerTaskAsync(TRANSMISSION_RECOVERY_TASK_NAME, {
    minimumInterval: 15,
  });
}

async function unregisterTransmissionRecoveryTask(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  if (await TaskManager.isTaskRegisteredAsync(TRANSMISSION_RECOVERY_TASK_NAME)) {
    await BackgroundTask.unregisterTaskAsync(TRANSMISSION_RECOVERY_TASK_NAME);
  }
}

async function enqueueNativeOrLocal(jobId: string): Promise<void> {
  logTransmissionEvent('info', 'worker_enqueue_requested', {
    jobId,
    platform: Platform.OS,
    mechanism: Platform.OS === 'android' && PdtSyncWorker ? 'native' : 'local',
  });
  if (Platform.OS === 'android' && PdtSyncWorker) {
    await requestAndroidNotificationPermission().catch(() => undefined);
    const nativeResult = await PdtSyncWorker.enqueueJob('transmission', jobId);
    logTransmissionEvent('info', 'worker_enqueued', {
      jobId,
      mechanism: nativeResult.mechanism,
      scheduled: nativeResult.scheduled,
    });
    return;
  }
  void runTransmissionAndReportNative({
    jobId,
    executionId: Crypto.randomUUID(),
    reportNative: false,
  }).catch(() => undefined);
}

async function acknowledgeAutomaticResult(jobId: string): Promise<void> {
  const job = await getTransmissionJobById(jobId);
  if (!job || !shouldSilentlyAcknowledgeTransmissionResult(job)) return;

  await acknowledgeTransmissionResult(jobId, new Date().toISOString());
  notifyTransmissionDataChanged(job.routine_code);
  notifyTransmissionJobChanged();

  if (!(await getActiveTransmissionJob())) {
    await unregisterTransmissionRecoveryTask().catch(() => undefined);
  }
}

export async function runTransmissionAndReportNative(payload: {
  jobId: string;
  executionId: string;
  reportNative: boolean;
}): Promise<TransmissionEngineOutcome> {
  try {
    logTransmissionEvent('info', 'worker_execution_started', {
      jobId: payload.jobId,
      executionId: payload.executionId,
      reportNative: payload.reportNative,
    });
    const outcome = await executePersistedTransmissionJob({
      jobId: payload.jobId,
      executionId: payload.executionId,
      onProgress: async (progress) => {
        if (!payload.reportNative || !PdtSyncWorker) return;
        await PdtSyncWorker.updateProgress(
          payload.executionId,
          'transmission',
          progress.detail,
          progress.transmittedItems,
          progress.totalItems,
        );
      },
    });
    if (payload.reportNative && PdtSyncWorker) {
      const current = await getTransmissionJobById(payload.jobId);
      const detail =
        current?.status === 'cancelled' || outcome.state === 'cancelled'
          ? `Transmissão cancelada: ${formatPtBrCount(current?.transmitted_items ?? 0, 'item transmitido', 'itens transmitidos')}, ${formatPtBrCount(current?.pending_items ?? 0, 'item pendente', 'itens pendentes')}.`
          : current?.status === 'waiting_network'
            ? 'Aguardando conexão para continuar a transmissão.'
            : current?.status === 'retry'
              ? 'Nova tentativa de transmissão agendada.'
              : outcome.state === 'success'
                ? `Transmissão concluída: ${formatPtBrCount(current?.transmitted_items ?? 0, 'item', 'itens')}.`
                : outcome.state === 'partial_success'
                  ? `Transmissão parcial: ${formatPtBrCount(current?.transmitted_items ?? 0, 'item transmitido', 'itens transmitidos')}, ${formatPtBrCount(current?.failed_items ?? 0, 'item com erro', 'itens com erro')}.`
                  : outcome.state === 'busy'
                    ? 'Aguardando a operação em segundo plano atual.'
                    : 'Falha na transmissão. Abra o aplicativo para revisar.';
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        'transmission',
        ['success', 'partial_success', 'cancelled'].includes(outcome.state),
        outcome.shouldNativeRetry,
        detail,
      );
    }
    await acknowledgeAutomaticResult(payload.jobId);
    if (['success', 'partial_success', 'failed'].includes(outcome.state)) {
      await resumePersistedTransmission();
    }
    if (outcome.shouldNativeRetry && !payload.reportNative) {
      const current = await getTransmissionJobById(payload.jobId);
      if (current?.status !== 'waiting_network') {
        scheduleLocalRecovery(
          current?.lock_expires_at ?? current?.next_attempt_at ?? null,
          outcome.state,
        );
      }
    }
    logTransmissionEvent('info', 'worker_execution_completed', {
      jobId: payload.jobId,
      executionId: payload.executionId,
      outcome: outcome.state,
      shouldNativeRetry: outcome.shouldNativeRetry,
    });
    return outcome;
  } catch (error) {
    logTransmissionEvent('error', 'worker_execution_failed', {
      jobId: payload.jobId,
      executionId: payload.executionId,
      reportNative: payload.reportNative,
    }, error);
    if (payload.reportNative && PdtSyncWorker) {
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        'transmission',
        false,
        true,
        'Aguardando nova tentativa de transmissão.',
      ).catch(() => undefined);
    }
    throw error;
  }
}

if (!TaskManager.isTaskDefined(TRANSMISSION_RECOVERY_TASK_NAME)) {
  TaskManager.defineTask(TRANSMISSION_RECOVERY_TASK_NAME, async () => {
    try {
      await bootstrapDatabase();
      const now = new Date().toISOString();
      const recovery = await recoverTransmissionState(now);
      logTransmissionEvent('info', 'background_recovery_completed', {
        ...recovery,
      });
      const job =
        (await getActiveTransmissionJob()) ??
        (await createRecoveryJobFromOldestEligibleEvent(now));
      if (!job) {
        await unregisterTransmissionRecoveryTask();
        return BackgroundTask.BackgroundTaskResult.Success;
      }
      const outcome = await runTransmissionAndReportNative({
        jobId: job.job_id,
        executionId: Crypto.randomUUID(),
        reportNative: false,
      });
      if (!outcome.shouldNativeRetry) {
        await unregisterTransmissionRecoveryTask();
      }
      return outcome.shouldNativeRetry
        ? BackgroundTask.BackgroundTaskResult.Failed
        : BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      logTransmissionEvent('error', 'background_recovery_failed', {}, error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function enqueuePersistedTransmission(
  input: EnqueueTransmissionInput,
): Promise<{ job: TransmissionJobRow | null; created: boolean }> {
  await bootstrapDatabase();
  const createdAt = new Date().toISOString();
  let result = await createTransmissionJobSnapshot({
    jobId: Crypto.randomUUID(),
    routineCode: input.routineCode,
    routineLabel: input.routineLabel,
    eventTypePrefix: input.eventTypePrefix,
    aggregateKeyPrefix: input.aggregateKeyPrefix ?? null,
    triggeredByUserId: input.triggeredByUserId ?? null,
    storeId: input.storeId,
    triggerSource: input.triggerSource,
    createdAt,
  });
  logTransmissionEvent('info', 'job_snapshot_resolved', {
    jobId: result.job?.job_id,
    routineCode: input.routineCode,
    routineLabel: input.routineLabel,
    requestedStoreId: input.storeId,
    triggerSource: input.triggerSource,
    created: result.created,
    queuedBehindSync: result.queuedBehindSync,
    totalItems: result.job?.total_items,
    persistedStatus: result.job?.status,
  });
  notifyTransmissionJobChanged();
  if (!result.job) return { job: null, created: false };
  const jobId = result.job.job_id;
  await registerTransmissionRecoveryTask().catch(() => undefined);

  const network = await Network.getNetworkStateAsync().catch(() => null);
  if (network?.isConnected === false || network?.isInternetReachable === false) {
    await markTransmissionWaitingForNetwork(jobId, new Date().toISOString());
    result = {
      ...result,
      job: (await getTransmissionJobById(jobId)) ?? result.job,
    };
  }

  const runnableJob = result.job;
  if (
    runnableJob &&
    shouldStartTransmissionWorker(runnableJob.status, result.queuedBehindSync)
  ) {
    await enqueueNativeOrLocal(jobId);
  }
  notifyTransmissionJobChanged();
  return { job: result.job, created: result.created };
}

export async function resumePersistedTransmission(): Promise<void> {
  await bootstrapDatabase();
  const now = new Date().toISOString();
  const recovery = await recoverTransmissionState(now);
  if (
    recovery.recoveredOutboxEvents > 0 ||
    recovery.recoveredRunningJobs > 0 ||
    recovery.terminalizedJobs > 0 ||
    recovery.yieldedJobs > 0
  ) {
    logTransmissionEvent('warn', 'resume_recovered_persisted_state', {
      ...recovery,
    });
  }
  if (await transmissionMustWaitForSync()) {
    logTransmissionEvent('info', 'resume_waiting_for_global_sync', {
      ...recovery,
    });
    return;
  }
  const job =
    (await getActiveTransmissionJob()) ??
    (await createRecoveryJobFromOldestEligibleEvent(now));
  if (!job) {
    logTransmissionEvent('info', 'resume_queue_empty', { ...recovery });
    const retryAt = await getNextDeferredSyncOutboxRetryAt();
    if (retryAt) scheduleLocalRecovery(retryAt, 'deferred_outbox');
    else clearLocalRecoveryTimer();
    await unregisterTransmissionRecoveryTask().catch(() => undefined);
    return;
  }
  logTransmissionEvent('info', 'resume_selected_job', {
    jobId: job.job_id,
    routineCode: job.routine_code,
    routineLabel: job.routine_label,
    persistedStatus: job.status,
    lockOwner: job.lock_owner,
    lockExpiresAt: job.lock_expires_at,
    pendingItems: job.pending_items,
  });
  await registerTransmissionRecoveryTask().catch(() => undefined);
  if (job.status === 'cancelling') {
    const leaseActive = Boolean(
      job.execution_id &&
        job.lock_expires_at &&
        new Date(job.lock_expires_at).getTime() > Date.now(),
    );
    if (!leaseActive) {
      await completeTransmissionCancellation(job.job_id, now);
      notifyTransmissionJobChanged();
    } else {
      scheduleLocalRecovery(job.lock_expires_at, 'cancellation_lease');
    }
    return;
  }
  await enqueueNativeOrLocal(job.job_id);
}

function waitForCancellationPoll(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, CANCELLATION_POLL_INTERVAL_MS));
}

async function settleCancellation(
  jobId: string,
  hadActiveExecution: boolean,
): Promise<void> {
  if (!hadActiveExecution) {
    await completeTransmissionCancellation(jobId, new Date().toISOString());
    notifyTransmissionJobChanged();
    return;
  }
  const deadline = Date.now() + CANCELLATION_SETTLE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const current = await getTransmissionJobById(jobId);
    if (!current || ['success', 'partial_success', 'failed', 'cancelled'].includes(current.status)) {
      return;
    }
    await waitForCancellationPoll();
  }
  await PdtSyncWorker?.cancelJob(
    'transmission',
    'Transmissão cancelada. Os itens pendentes foram preservados.',
  ).catch(() => undefined);
  await completeTransmissionCancellation(jobId, new Date().toISOString());
  notifyTransmissionJobChanged();
}

export async function cancelPersistedTransmission(jobId: string): Promise<boolean> {
  const job = await requestTransmissionCancellation(jobId, new Date().toISOString());
  if (!job || ['success', 'partial_success', 'failed', 'cancelled'].includes(job.status)) {
    return false;
  }
  notifyTransmissionJobChanged();
  abortActiveTransmissionRequest(jobId);
  if (job.execution_id && PdtSyncWorker) {
    await PdtSyncWorker.updateProgress(
      job.execution_id,
      'transmission',
      'Cancelando transmissão no próximo ponto seguro...',
      job.transmitted_items,
      job.total_items,
    ).catch(() => undefined);
  }
  void settleCancellation(jobId, Boolean(job.execution_id)).catch(() => undefined);
  return true;
}

export async function dismissTransmissionResult(jobId: string): Promise<void> {
  const job = await getTransmissionJobById(jobId);
  await acknowledgeTransmissionResult(jobId, new Date().toISOString());
  if (job) notifyTransmissionDataChanged(job.routine_code);
  if (!(await getActiveTransmissionJob())) {
    await unregisterTransmissionRecoveryTask().catch(() => undefined);
  }
  notifyTransmissionJobChanged();
}
