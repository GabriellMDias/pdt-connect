import * as BackgroundTask from 'expo-background-task';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';
import { AppRegistry, PermissionsAndroid, Platform } from 'react-native';
import PdtSyncWorker from '@/modules/pdt-sync-worker';
import {
  completeSyncJobCancellation,
  createOrReuseSyncJob,
  findRecoverableSyncJob,
  getSyncJobById,
  getVisibleSyncJob,
  markSyncJobWaitingForNetwork,
  promoteSyncJobToFull,
  recoverAbandonedSyncJobs,
  retrySyncJob,
  requestSyncJobCancellation,
} from '@/src/database/repositories';
import type { SyncJobRow, SyncJobType } from '@/src/database/types';
import { bootstrapDatabase } from '@/src/database/migrator';
import {
  executePersistedSyncJob,
  type SyncEngineOutcome,
} from '@/src/features/sync/engine/sync-engine';
import { phasesForJobType } from '@/src/features/sync/engine/sync-policy';
import { abortActiveSyncRequest } from '@/src/features/sync/engine/sync-cancellation';
import { createInitialSyncOperationProgress } from '@/src/features/sync/engine/sync-operation-progress';
import { notifySyncJobChanged } from '@/src/features/sync/services/sync-job-events';
import { assertSyncCanBeCreated } from '@/src/features/background-jobs/background-job-coordinator';

export const PERIODIC_SYNC_TASK_NAME = 'pdt-connect-periodic-sync';
export const ANDROID_IMMEDIATE_SYNC_TASK_NAME = 'PdtConnectImmediateSync';
const CANCELLATION_SETTLE_TIMEOUT_MS = 20_000;
const CANCELLATION_POLL_INTERVAL_MS = 250;

export function getSyncBackgroundDescription(): string {
  if (Platform.OS === 'android' && PdtSyncWorker) {
    return 'Escolha a loja. A tela permanecerá bloqueada enquanto o aplicativo estiver aberto.';
  }
  if (Platform.OS === 'android') {
    return 'Escolha a loja. No Expo Go o job fica persistido; o worker nativo exige development build ou APK.';
  }
  return 'Escolha a loja. O job fica persistido e a tela permanecerá bloqueada durante a execução.';
}

type ImmediateTaskData = {
  jobType?: 'sync' | 'transmission';
  jobId?: string;
  executionId?: string;
};

async function requestAndroidNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
}

async function recoverRunnableJob(): Promise<SyncJobRow | null> {
  await bootstrapDatabase();
  const now = new Date().toISOString();
  await recoverAbandonedSyncJobs(now);
  const visibleJob = await getVisibleSyncJob();
  if (visibleJob?.status === 'cancelling') {
    const leaseStillActive = Boolean(
      visibleJob.execution_id &&
        visibleJob.lease_expires_at &&
        new Date(visibleJob.lease_expires_at).getTime() > new Date(now).getTime(),
    );
    if (!leaseStillActive) {
      await cancelNativeSync().catch(() => undefined);
      await completeSyncJobCancellation(visibleJob.job_id, now);
      notifySyncJobChanged();
    }
    return null;
  }
  return findRecoverableSyncJob();
}

async function runJobAndReportNative(payload: {
  jobId: string;
  executionId: string;
  reportNative: boolean;
}): Promise<SyncEngineOutcome> {
  try {
    const outcome = await executePersistedSyncJob({
      jobId: payload.jobId,
      executionId: payload.executionId,
      onProgress: async (progress) => {
        if (!payload.reportNative || !PdtSyncWorker) return;
        await PdtSyncWorker.updateProgress(
          payload.executionId,
          'sync',
          progress.detail,
          progress.completedOperations,
          progress.totalOperations,
        );
      },
    });
    if (payload.reportNative && PdtSyncWorker) {
      const current = await getSyncJobById(payload.jobId);
      const notificationDetail =
        current?.status === 'cancelled' || outcome.state === 'cancelled'
          ? 'Sincronização cancelada. Os itens pendentes foram preservados.'
          : current?.status === 'waiting_network'
          ? 'Aguardando conexão para continuar.'
          : current?.status === 'waiting_auth'
            ? 'Aguardando reautorização do dispositivo.'
            : current?.status === 'retry'
              ? 'Nova tentativa agendada.'
              : outcome.state === 'success'
                ? 'Sincronização concluída.'
                : outcome.state === 'busy'
                  ? 'Aguardando a execução em andamento.'
                  : 'Falha na sincronização. Abra o aplicativo para revisar.';
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        'sync',
        outcome.state === 'success' ||
          outcome.state === 'waiting_auth' ||
          outcome.state === 'cancelled',
        outcome.shouldNativeRetry,
        notificationDetail,
      );
    }
    if (['success', 'failed', 'cancelled'].includes(outcome.state)) {
      const { resumePersistedTransmission } = await import(
        '@/src/features/transmission/background/transmission-scheduler'
      );
      await resumePersistedTransmission();
    }
    return outcome;
  } catch (error) {
    if (payload.reportNative && PdtSyncWorker) {
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        'sync',
        false,
        true,
        'Aguardando nova tentativa.',
      ).catch(() => undefined);
    }
    throw error;
  }
}

if (!TaskManager.isTaskDefined(PERIODIC_SYNC_TASK_NAME)) {
  TaskManager.defineTask(PERIODIC_SYNC_TASK_NAME, async () => {
    return BackgroundTask.BackgroundTaskResult.Success;
  });
}

AppRegistry.registerHeadlessTask(
  ANDROID_IMMEDIATE_SYNC_TASK_NAME,
  () => async (data: ImmediateTaskData) => {
    if (!data.jobId || !data.executionId) return;
    await bootstrapDatabase();
    if (data.jobType === 'transmission') {
      const { runTransmissionAndReportNative } = await import(
        '@/src/features/transmission/background/transmission-scheduler'
      );
      await runTransmissionAndReportNative({
        jobId: data.jobId,
        executionId: data.executionId,
        reportNative: true,
      });
      return;
    }
    await runJobAndReportNative({
      jobId: data.jobId,
      executionId: data.executionId,
      reportNative: true,
    });
  },
);

export async function disablePeriodicSyncTask(): Promise<void> {
  if (Platform.OS === 'web') return;
  const registered = await TaskManager.isTaskRegisteredAsync(PERIODIC_SYNC_TASK_NAME);
  if (registered) {
    await BackgroundTask.unregisterTaskAsync(PERIODIC_SYNC_TASK_NAME);
  }
}

export async function enqueuePersistedSync(payload: {
  userId: number;
  storeId?: number | null;
  jobType: SyncJobType;
  reason: string;
}): Promise<{ job: SyncJobRow; created: boolean }> {
  await bootstrapDatabase();
  await assertSyncCanBeCreated();
  const phases = phasesForJobType(payload.jobType);
  const totalOperations = phases.length;
  const createdAt = new Date().toISOString();
  const operationProgressJson = JSON.stringify(
    createInitialSyncOperationProgress(payload.jobType),
  );
  let result = await createOrReuseSyncJob({
    jobId: Crypto.randomUUID(),
    jobType: payload.jobType,
    reason: payload.reason,
    userId: payload.userId,
    storeId: payload.storeId ?? null,
    totalOperations,
    checkpointJson: JSON.stringify({ completedPhases: [], cursors: {} }),
    triggerSource: 'user',
    operationProgressJson,
    createdAt,
  });

  if (
    !result.created &&
    payload.jobType === 'full' &&
    result.job.job_type === 'push' &&
    payload.storeId
  ) {
    const promoted = await promoteSyncJobToFull({
      jobId: result.job.job_id,
      userId: payload.userId,
      storeId: payload.storeId,
      reason: payload.reason,
      totalOperations,
      operationProgressJson: JSON.stringify(createInitialSyncOperationProgress('full')),
      updatedAt: createdAt,
    });
    if (promoted) result = { job: promoted, created: false };
  }

  // O job persistido e a unica fonte de verdade do modal. Notifica a UI antes
  // de consultar a rede ou enfileirar o worker para evitar tela intermediaria.
  notifySyncJobChanged();

  const network = await Network.getNetworkStateAsync().catch(() => null);
  if (network?.isConnected === false || network?.isInternetReachable === false) {
    await markSyncJobWaitingForNetwork(result.job.job_id, new Date().toISOString());
    result = {
      ...result,
      job: (await getSyncJobById(result.job.job_id)) ?? result.job,
    };
  }

  if (Platform.OS === 'android' && PdtSyncWorker) {
    await requestAndroidNotificationPermission().catch(() => undefined);
    await PdtSyncWorker.enqueueJob('sync', result.job.job_id);
  } else {
    void runJobAndReportNative({
      jobId: result.job.job_id,
      executionId: Crypto.randomUUID(),
      reportNative: false,
    }).catch(() => undefined);
  }

  notifySyncJobChanged();
  return result;
}

export async function resumePersistedSync(): Promise<void> {
  const job = await recoverRunnableJob();
  if (!job) return;
  if (Platform.OS === 'android' && PdtSyncWorker) {
    await PdtSyncWorker.enqueueJob('sync', job.job_id);
    return;
  }
  void runJobAndReportNative({
    jobId: job.job_id,
    executionId: Crypto.randomUUID(),
    reportNative: false,
  }).catch(() => undefined);
}

export async function retryPersistedSync(jobId: string, userId: number): Promise<boolean> {
  const retried = await retrySyncJob(jobId, userId, new Date().toISOString());
  if (!retried) return false;
  const job = await getSyncJobById(jobId);
  if (!job) return false;
  if (Platform.OS === 'android' && PdtSyncWorker) {
    await PdtSyncWorker.enqueueJob('sync', job.job_id);
  } else {
    void runJobAndReportNative({
      jobId: job.job_id,
      executionId: Crypto.randomUUID(),
      reportNative: false,
    }).catch(() => undefined);
  }
  return true;
}

export async function cancelNativeSync(): Promise<void> {
  await PdtSyncWorker?.cancelSync();
}

function waitForCancellationPoll(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, CANCELLATION_POLL_INTERVAL_MS);
  });
}

async function settleRequestedCancellation(
  jobId: string,
  hadActiveExecution: boolean,
): Promise<void> {
  if (!hadActiveExecution) {
    await cancelNativeSync().catch(() => undefined);
    await completeSyncJobCancellation(jobId, new Date().toISOString());
    return;
  }

  const deadline = Date.now() + CANCELLATION_SETTLE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const current = await getSyncJobById(jobId);
    if (!current || current.status === 'cancelled') return;
    if (['success', 'failed'].includes(current.status)) return;
    await waitForCancellationPoll();
  }

  // Fallback para worker/processo que nao alcançou um ponto cooperativo. O
  // WorkManager/UIDT e interrompido e o checkpoint confirmado permanece no DB.
  await cancelNativeSync().catch(() => undefined);
  await completeSyncJobCancellation(jobId, new Date().toISOString());
}

export async function cancelPersistedSync(jobId: string): Promise<boolean> {
  const requestedAt = new Date().toISOString();
  const job = await requestSyncJobCancellation(jobId, requestedAt);
  if (!job || ['success', 'failed', 'cancelled'].includes(job.status)) return false;

  notifySyncJobChanged();
  abortActiveSyncRequest(jobId);
  if (job.execution_id && PdtSyncWorker) {
    await PdtSyncWorker.updateProgress(
      job.execution_id,
      'sync',
      'Cancelando sincronização no próximo ponto seguro...',
      job.completed_operations,
      job.total_operations,
    ).catch(() => undefined);
  }
  void settleRequestedCancellation(jobId, Boolean(job.execution_id)).catch(
    () => undefined,
  );
  return true;
}
