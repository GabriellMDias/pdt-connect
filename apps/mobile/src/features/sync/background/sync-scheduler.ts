import * as BackgroundTask from 'expo-background-task';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';
import { AppRegistry, PermissionsAndroid, Platform } from 'react-native';
import PdtSyncWorker from '@/modules/pdt-sync-worker';
import {
  countPendingSyncOperations,
  createOrReuseSyncJob,
  findRecoverableSyncJobForUser,
  getAuthSessionRow,
  getSyncJobById,
  markSyncJobWaitingForNetwork,
  promoteSyncJobToFull,
  reactivateWaitingAuthJobs,
  recoverAbandonedSyncJobs,
  recoverAbandonedSyncOutboxEvents,
  retrySyncJob,
} from '@/src/database/repositories';
import type { SyncJobRow, SyncJobType } from '@/src/database/types';
import { bootstrapDatabase } from '@/src/database/migrator';
import {
  executePersistedSyncJob,
  type SyncEngineOutcome,
} from '@/src/features/sync/engine/sync-engine';
import { phasesForJobType } from '@/src/features/sync/engine/sync-policy';

export const PERIODIC_SYNC_TASK_NAME = 'pdt-connect-periodic-sync';
export const ANDROID_IMMEDIATE_SYNC_TASK_NAME = 'PdtConnectImmediateSync';
const PERIODIC_INTERVAL_MINUTES = 15;

export function getSyncBackgroundDescription(): string {
  if (Platform.OS === 'android' && PdtSyncWorker) {
    return 'Escolha a loja. O trabalho continuara em segundo plano e voce podera bloquear a tela.';
  }
  if (Platform.OS === 'android') {
    return 'Escolha a loja. No Expo Go o job fica persistido, mas a continuidade imediata com a tela bloqueada exige um development build ou APK.';
  }
  return 'Escolha a loja. O job fica persistido e sera retomado quando o sistema permitir.';
}

type ImmediateTaskData = {
  jobId?: string;
  executionId?: string;
};

function isSessionUsable(session: Awaited<ReturnType<typeof getAuthSessionRow>>): boolean {
  if (!session || session.mode !== 'online' || !session.token) return false;
  if (!session.token_expires_at) return true;
  const expiresAt = new Date(session.token_expires_at).getTime();
  return !Number.isFinite(expiresAt) || expiresAt > Date.now();
}

async function requestAndroidNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
}

async function recoverRunnableJob(): Promise<SyncJobRow | null> {
  await bootstrapDatabase();
  const now = new Date().toISOString();
  await Promise.all([
    recoverAbandonedSyncJobs(now),
    recoverAbandonedSyncOutboxEvents(now),
  ]);
  const session = await getAuthSessionRow();
  if (!session || !isSessionUsable(session)) return null;
  await reactivateWaitingAuthJobs(session.user_id, now);
  const recoverable = await findRecoverableSyncJobForUser(session.user_id);
  if (recoverable) return recoverable;

  const pendingOperations = await countPendingSyncOperations(session.user_id);
  if (pendingOperations === 0) return null;
  const recovered = await createOrReuseSyncJob({
    jobId: Crypto.randomUUID(),
    jobType: 'push',
    reason: 'orphan_outbox_recovery',
    userId: session.user_id,
    storeId: null,
    totalOperations: Math.max(1, pendingOperations),
    checkpointJson: JSON.stringify({ completedPhases: [], cursors: {} }),
    createdAt: now,
  });
  return recovered.job;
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
          progress.detail,
          progress.completedOperations,
          progress.totalOperations,
        );
      },
    });
    if (payload.reportNative && PdtSyncWorker) {
      const current = await getSyncJobById(payload.jobId);
      const notificationDetail =
        current?.status === 'waiting_network'
          ? 'Aguardando conexao para continuar.'
          : current?.status === 'waiting_auth'
            ? 'Aguardando novo login para continuar.'
            : current?.status === 'retry'
              ? 'Nova tentativa agendada.'
              : outcome.state === 'success'
                ? 'Sincronizacao concluida.'
                : outcome.state === 'busy'
                  ? 'Aguardando a execucao em andamento.'
                  : 'Falha na sincronizacao. Abra o aplicativo para revisar.';
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        outcome.state === 'success' || outcome.state === 'waiting_auth',
        outcome.shouldNativeRetry,
        notificationDetail,
      );
    }
    return outcome;
  } catch (error) {
    if (payload.reportNative && PdtSyncWorker) {
      await PdtSyncWorker.completeExecution(
        payload.executionId,
        false,
        true,
        'Aguardando nova tentativa.',
      ).catch(() => undefined);
    }
    throw error;
  }
}

async function runRecoveryTask(): Promise<SyncEngineOutcome | null> {
  const job = await recoverRunnableJob();
  if (!job) return null;
  return runJobAndReportNative({
    jobId: job.job_id,
    executionId: Crypto.randomUUID(),
    reportNative: false,
  });
}

if (!TaskManager.isTaskDefined(PERIODIC_SYNC_TASK_NAME)) {
  TaskManager.defineTask(PERIODIC_SYNC_TASK_NAME, async () => {
    try {
      const outcome = await runRecoveryTask();
      return outcome?.state === 'failed' || outcome?.state === 'retry'
        ? BackgroundTask.BackgroundTaskResult.Failed
        : BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

AppRegistry.registerHeadlessTask(
  ANDROID_IMMEDIATE_SYNC_TASK_NAME,
  () => async (data: ImmediateTaskData) => {
    if (!data.jobId || !data.executionId) return;
    await bootstrapDatabase();
    await runJobAndReportNative({
      jobId: data.jobId,
      executionId: data.executionId,
      reportNative: true,
    });
  },
);

export async function registerPeriodicSyncTask(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
  const registered = await TaskManager.isTaskRegisteredAsync(PERIODIC_SYNC_TASK_NAME);
  if (!registered) {
    await BackgroundTask.registerTaskAsync(PERIODIC_SYNC_TASK_NAME, {
      minimumInterval: PERIODIC_INTERVAL_MINUTES,
    });
  }
  return true;
}

export async function enqueuePersistedSync(payload: {
  userId: number;
  storeId?: number | null;
  jobType: SyncJobType;
  reason: string;
}): Promise<{ job: SyncJobRow; created: boolean }> {
  await bootstrapDatabase();
  const pendingOperations = await countPendingSyncOperations(payload.userId);
  const phases = phasesForJobType(payload.jobType);
  const totalOperations =
    phases.length - (phases.includes('push_outbox') ? 1 : 0) +
    Math.max(phases.includes('push_outbox') ? 1 : 0, pendingOperations);
  const createdAt = new Date().toISOString();
  let result = await createOrReuseSyncJob({
    jobId: Crypto.randomUUID(),
    jobType: payload.jobType,
    reason: payload.reason,
    userId: payload.userId,
    storeId: payload.storeId ?? null,
    totalOperations,
    checkpointJson: JSON.stringify({ completedPhases: [], cursors: {} }),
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
      updatedAt: createdAt,
    });
    if (promoted) result = { job: promoted, created: false };
  }

  await registerPeriodicSyncTask().catch(() => false);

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
    await PdtSyncWorker.enqueueSync(result.job.job_id);
  } else {
    void runJobAndReportNative({
      jobId: result.job.job_id,
      executionId: Crypto.randomUUID(),
      reportNative: false,
    }).catch(() => undefined);
  }

  return result;
}

export async function resumePersistedSync(): Promise<void> {
  const job = await recoverRunnableJob();
  if (!job) return;
  if (Platform.OS === 'android' && PdtSyncWorker) {
    await PdtSyncWorker.enqueueSync(job.job_id);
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
    await PdtSyncWorker.enqueueSync(job.job_id);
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
