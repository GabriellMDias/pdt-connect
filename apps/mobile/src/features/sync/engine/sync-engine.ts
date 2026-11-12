import * as Network from 'expo-network';
import {
  claimSyncJob,
  completeSyncJobCancellation,
  finishSyncJob,
  getMasterStoreRows,
  getSyncJobById,
  renewSyncJobLease,
  setSyncJobStore,
  updateSyncJobProgress,
} from '@/src/database/repositories';
import type {
  SyncJobPhase,
  SyncJobRow,
  SyncOperationProgress,
} from '@/src/database/types';
import { syncOfflineUsers } from '@/src/features/auth/services/sync-users.service';
import { syncBalanceHeadersCatalog } from '@/src/features/balanco/services/balanco-catalog-sync';
import { syncConsumptionReasonsCatalog } from '@/src/features/consumo/services/consumo-catalog-sync';
import { syncProductionRecipesCatalog } from '@/src/features/producao/services/producao-catalog-sync';
import { hasLocalWriteOffOperator } from '@/src/features/shared/stock-write-off/data/stock-write-off-db';
import { syncProductCatalog } from '@/src/features/shared/products/services/product-catalog-sync';
import { syncExchangeReasonsCatalog } from '@/src/features/troca/services/troca-catalog-sync';
import {
  appendCompletedPhase,
  computeSyncBackoffMs,
  getRemainingPhases,
  normalizeSyncExecutionError,
  parseSyncCheckpoint,
  SyncExecutionError,
  SYNC_JOB_LEASE_MS,
  SYNC_JOB_MAX_ATTEMPTS,
} from '@/src/features/sync/engine/sync-policy';
import {
  DeviceReauthorizationRequiredError,
  ensureDeviceCredentialForSync,
} from '@/src/features/device-auth/services/device-credential.service';
import {
  createSyncCancellationContext,
  SyncCancelledError,
} from '@/src/features/sync/engine/sync-cancellation';
import {
  completeSyncOperation,
  confirmSyncOperationProgress,
  markRunningSyncOperation,
  parseSyncOperationProgress,
  startSyncOperation,
} from '@/src/features/sync/engine/sync-operation-progress';
import { notifyLocalAuthorizationChanged } from '@/src/features/sync/services/sync-domain-events';
import { notifySyncJobChanged } from '@/src/features/sync/services/sync-job-events';

export type SyncEngineProgress = {
  jobId: string;
  phase: SyncJobPhase;
  label: string;
  detail: string;
  completedOperations: number;
  totalOperations: number;
  operationProgress: SyncOperationProgress[];
};

export type SyncEngineOutcome = {
  jobId: string;
  state:
    | 'success'
    | 'retry'
    | 'waiting_auth'
    | 'failed'
    | 'cancelled'
    | 'busy'
    | 'not_found';
  shouldNativeRetry: boolean;
};

type PhaseResult = {
  operations: number;
  cursor?: string | null;
};

type OperationProgressReporter = {
  update: (
    transform: (progress: SyncOperationProgress[]) => SyncOperationProgress[],
    detail: string,
  ) => Promise<void>;
};

const PHASE_COPY: Readonly<Record<SyncJobPhase, { label: string; detail: string }>> = {
  queued: {
    label: 'Na fila',
    detail: 'A sincronização foi persistida e aguarda o worker.',
  },
  users: {
    label: 'Usuários',
    detail: 'Atualizando os usuários autorizados para acesso offline.',
  },
  push_outbox: {
    label: 'Continuando sincronização',
    detail: 'A etapa antiga de envio foi ignorada.',
  },
  bootstrap: {
    label: 'Conta, lojas e permissões',
    detail: 'Atualizando o contexto base do aplicativo.',
  },
  products: {
    label: 'Produtos',
    detail: 'Atualizando o catálogo local de produtos.',
  },
  exchange_reasons: {
    label: 'Motivos de troca',
    detail: 'Atualizando os motivos usados na rotina de troca.',
  },
  consumption_reasons: {
    label: 'Tipos de consumo',
    detail: 'Atualizando os tipos usados na rotina de consumo.',
  },
  breakage_reasons: {
    label: 'Motivos de quebra',
    detail: 'Atualizando os motivos usados na rotina de quebra.',
  },
  loss_reasons: {
    label: 'Motivos de perda',
    detail: 'Atualizando os motivos usados na rotina de perda.',
  },
  production_recipes: {
    label: 'Receitas de produção',
    detail: 'Atualizando receitas e produtos produzidos.',
  },
  balance_headers: {
    label: 'Balanços',
    detail: 'Atualizando os balanços em aberto da loja.',
  },
  finalize: {
    label: 'Finalizando',
    detail: 'Salvando a loja atual e confirmando os checkpoints.',
  },
  complete: {
    label: 'Concluída',
    detail: 'Todos os dados foram sincronizados.',
  },
};

function leaseExpiresAt(): string {
  return new Date(Date.now() + SYNC_JOB_LEASE_MS).toISOString();
}

async function hasUsableNetwork(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return Boolean(state.isConnected) && state.isInternetReachable !== false;
}

async function prepareWorkerSession(
  job: SyncJobRow,
  signal: AbortSignal,
): Promise<void> {
  try {
    await ensureDeviceCredentialForSync(
      job.store_id ? [job.store_id] : [],
      signal,
    );
  } catch (error) {
    if (error instanceof DeviceReauthorizationRequiredError) {
      throw new SyncExecutionError({
        message: error.message,
        errorClass: 'auth',
        retryable: false,
      });
    }
    throw error;
  }
}

async function runPhase(
  job: SyncJobRow,
  phase: SyncJobPhase,
  cancellation: ReturnType<typeof createSyncCancellationContext>,
  progress: OperationProgressReporter,
): Promise<PhaseResult> {
  const storeId = job.store_id;
  const triggerSource = job.reason;

  switch (phase) {
    case 'users': {
      const result = await syncOfflineUsers(cancellation.signal, {
        onManifest: async (counts) => {
          await progress.update(
            (current) => {
              let next = startSyncOperation(current, 'users', counts.users);
              next = startSyncOperation(next, 'stores', counts.stores);
              return startSyncOperation(next, 'permissions', counts.permissions);
            },
            'Usuários, lojas e permissões recebidos; salvando no dispositivo.',
          );
        },
        onCommitted: async (counts) => {
          await progress.update(
            (current) => {
              let next = confirmSyncOperationProgress(
                current,
                'users',
                counts.users,
                counts.users,
              );
              next = completeSyncOperation(next, 'users', counts.users);
              next = confirmSyncOperationProgress(next, 'stores', counts.stores, counts.stores);
              next = completeSyncOperation(next, 'stores', counts.stores);
              next = confirmSyncOperationProgress(
                next,
                'permissions',
                counts.permissions,
                counts.permissions,
              );
              return completeSyncOperation(next, 'permissions', counts.permissions);
            },
            'Usuários, lojas e permissões confirmados no SQLite.',
          );
        },
      });
      await cancellation.throwIfRequested();
      if (!job.store_id) {
        const stores = await getMasterStoreRows();
        const selectedStore = stores.find(
          (store) => store.id > 0 && store.active_status === 1,
        );
        if (!selectedStore) {
          throw new SyncExecutionError({
            message: 'Nenhuma loja ativa foi recebida para concluir a sincronização.',
            errorClass: 'validation',
            retryable: false,
          });
        }
        await cancellation.throwIfRequested();
        await setSyncJobStore(job.job_id, selectedStore.id, new Date().toISOString());
        job.store_id = selectedStore.id;
        await cancellation.throwIfRequested();
      }
      notifyLocalAuthorizationChanged({
        userId: job.user_id,
        preferredStoreId: job.store_id,
        reason: 'device_bootstrap_committed',
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'bootstrap': {
      return { operations: 1, cursor: new Date().toISOString() };
    }
    case 'products': {
      if (!storeId) throw new Error('O job não possui loja para sincronizar produtos.');
      const result = await syncProductCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
        signal: cancellation.signal,
        onTotalAvailable: (total) =>
          progress.update(
            (current) => startSyncOperation(current, 'products', total),
            `Produtos recebidos: 0 de ${total}.`,
          ),
        onBatchCommitted: (processed, total) =>
          progress.update(
            (current) =>
              confirmSyncOperationProgress(current, 'products', processed, total),
            `Produtos confirmados: ${processed} de ${total}.`,
          ),
      });
      await progress.update(
        (current) => completeSyncOperation(current, 'products', result.itemsCount),
        `Produtos confirmados: ${result.itemsCount} de ${result.itemsCount}.`,
      );
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'exchange_reasons': {
      if (!storeId) throw new Error('O job não possui loja para sincronizar motivos de troca.');
      const result = await syncExchangeReasonsCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
        signal: cancellation.signal,
        onTotalAvailable: (total) =>
          progress.update(
            (current) => startSyncOperation(current, 'exchange_reasons', total),
            'Salvando motivos de troca.',
          ),
        onCommitted: (processed, total) =>
          progress.update(
            (current) =>
              confirmSyncOperationProgress(current, 'exchange_reasons', processed, total),
            `Motivos de troca confirmados: ${processed} de ${total}.`,
          ),
      });
      await progress.update(
        (current) => completeSyncOperation(current, 'exchange_reasons', result.itemsCount),
        'Motivos de troca atualizados.',
      );
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'loss_reasons':
    case 'breakage_reasons':
    case 'consumption_reasons': {
      const routine = phase === 'loss_reasons' ? 'loss' : phase === 'breakage_reasons' ? 'breakage' : 'consumption';
      const { label } = PHASE_COPY[phase];
      if (!storeId) throw new Error(`O job não possui loja para sincronizar ${label.toLowerCase()}.`);
      if (routine !== 'consumption' && !(await hasLocalWriteOffOperator(routine, storeId))) {
        await progress.update(
          (current) => completeSyncOperation(current, phase, 0),
          `Nenhum operador autorizado para a rotina nesta loja.`,
        );
        return { operations: 1, cursor: new Date().toISOString() };
      }
      const result = await syncConsumptionReasonsCatalog({
        routine,
        userId: job.user_id,
        storeId,
        triggerSource,
        signal: cancellation.signal,
        onTotalAvailable: (total) =>
          progress.update(
            (current) => startSyncOperation(current, phase, total),
            `Salvando ${label.toLowerCase()}.`,
          ),
        onCommitted: (processed, total) =>
          progress.update(
            (current) =>
              confirmSyncOperationProgress(current, phase, processed, total),
            `${label} confirmados: ${processed} de ${total}.`,
          ),
      });
      await progress.update(
        (current) => completeSyncOperation(current, phase, result.itemsCount),
        `${label} atualizados.`,
      );
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'production_recipes': {
      if (!storeId) throw new Error('O job não possui loja para sincronizar receitas.');
      const result = await syncProductionRecipesCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
        signal: cancellation.signal,
        onTotalAvailable: (total) =>
          progress.update(
            (current) => startSyncOperation(current, 'production_recipes', total),
            'Salvando receitas de produção.',
          ),
        onCommitted: (processed, total) =>
          progress.update(
            (current) =>
              confirmSyncOperationProgress(current, 'production_recipes', processed, total),
            `Receitas confirmadas: ${processed} de ${total}.`,
          ),
      });
      await progress.update(
        (current) => completeSyncOperation(current, 'production_recipes', result.itemsCount),
        'Receitas de produção atualizadas.',
      );
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'balance_headers': {
      if (!storeId) throw new Error('O job não possui loja para sincronizar balanços.');
      const result = await syncBalanceHeadersCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
        signal: cancellation.signal,
        onTotalAvailable: (total) =>
          progress.update(
            (current) => startSyncOperation(current, 'balance_headers', total),
            'Salvando balanços.',
          ),
        onCommitted: (processed, total) =>
          progress.update(
            (current) =>
              confirmSyncOperationProgress(current, 'balance_headers', processed, total),
            `Balanços confirmados: ${processed} de ${total}.`,
          ),
      });
      await progress.update(
        (current) => completeSyncOperation(current, 'balance_headers', result.itemsCount),
        'Balanços atualizados.',
      );
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'finalize': {
      if (!storeId) throw new Error('O job não possui loja para finalizar a sincronização.');
      notifyLocalAuthorizationChanged({
        userId: job.user_id,
        preferredStoreId: storeId,
        reason: 'sync_finalized',
      });
      return { operations: 1, cursor: new Date().toISOString() };
    }
    default:
      return { operations: 0 };
  }
}

async function persistPhaseState(payload: {
  job: SyncJobRow;
  executionId: string;
  phase: SyncJobPhase;
  completedOperations: number;
  checkpointJson: string;
  operationProgress: SyncOperationProgress[];
}): Promise<void> {
  const updatedAt = new Date().toISOString();
  const updated = await updateSyncJobProgress({
    jobId: payload.job.job_id,
    executionId: payload.executionId,
    phase: payload.phase,
    completedOperations: payload.completedOperations,
    totalOperations: payload.job.total_operations,
    checkpointJson: payload.checkpointJson,
    operationProgressJson: JSON.stringify(payload.operationProgress),
    leaseExpiresAt: leaseExpiresAt(),
    updatedAt,
  });
  if (!updated) {
    const current = await getSyncJobById(payload.job.job_id);
    if (current?.status === 'cancelling' || current?.cancel_requested_at) {
      throw new SyncCancelledError(payload.job.job_id);
    }
    throw new SyncExecutionError({
      message: 'O lease da sincronização foi perdido para outra execução.',
      errorClass: 'sqlite',
      retryable: true,
    });
  }
}

export async function executePersistedSyncJob(payload: {
  jobId: string;
  executionId: string;
  onProgress?: (progress: SyncEngineProgress) => void | Promise<void>;
}): Promise<SyncEngineOutcome> {
  const initial = await getSyncJobById(payload.jobId);
  if (!initial) {
    return { jobId: payload.jobId, state: 'not_found', shouldNativeRetry: false };
  }
  if (['success', 'failed', 'cancelled'].includes(initial.status)) {
    return {
      jobId: initial.job_id,
      state:
        initial.status === 'success'
          ? 'success'
          : initial.status === 'cancelled'
            ? 'cancelled'
            : 'failed',
      shouldNativeRetry: false,
    };
  }
  if (initial.status === 'cancelling') {
    const cancelledProgress = markRunningSyncOperation(
      parseSyncOperationProgress(initial.operation_progress_json, initial.job_type),
      'cancelled',
    );
    await completeSyncJobCancellation(
      initial.job_id,
      new Date().toISOString(),
      JSON.stringify(cancelledProgress),
    );
    return { jobId: initial.job_id, state: 'cancelled', shouldNativeRetry: false };
  }

  const claimedAt = new Date().toISOString();
  const job = await claimSyncJob({
    jobId: payload.jobId,
    executionId: payload.executionId,
    claimedAt,
    leaseExpiresAt: leaseExpiresAt(),
  });
  if (!job) {
    const current = await getSyncJobById(payload.jobId);
    return {
      jobId: payload.jobId,
      state:
        current?.status === 'failed'
          ? 'failed'
          : current?.status === 'cancelling' || current?.status === 'cancelled'
            ? 'cancelled'
            : 'busy',
      shouldNativeRetry: current?.status === 'running',
    };
  }

  let completedOperations = job.completed_operations;
  let checkpoint = parseSyncCheckpoint(job.checkpoint_json);
  let operationProgress = parseSyncOperationProgress(
    job.operation_progress_json,
    job.job_type,
  );
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  const cancellation = createSyncCancellationContext(job.job_id);

  try {
    heartbeat = setInterval(() => {
      const updatedAt = new Date().toISOString();
      void renewSyncJobLease({
        jobId: job.job_id,
        executionId: payload.executionId,
        leaseExpiresAt: leaseExpiresAt(),
        updatedAt,
      }).catch((error) => {
        console.warn('[sync-engine] não foi possível renovar o lease', error);
      });
    }, Math.floor(SYNC_JOB_LEASE_MS / 3));

    await cancellation.throwIfRequested();
    await prepareWorkerSession(job, cancellation.signal);
    await cancellation.throwIfRequested();
    if (!(await hasUsableNetwork())) {
      throw new SyncExecutionError({
        message: 'Sem conexão com a internet. A sincronização será retomada automaticamente.',
        errorClass: 'network',
        retryable: true,
      });
    }

    for (const phase of getRemainingPhases(job.job_type, checkpoint)) {
      await cancellation.throwIfRequested();
      const copy = PHASE_COPY[phase];
      const operationForPhase = operationProgress.some(
        (operation) => operation.operation === phase,
      )
        ? phase
        : null;
      if (operationForPhase) {
        operationProgress = startSyncOperation(operationProgress, operationForPhase);
      }
      await persistPhaseState({
        job,
        executionId: payload.executionId,
        phase,
        completedOperations,
        checkpointJson: JSON.stringify(checkpoint),
        operationProgress,
      });
      await payload.onProgress?.({
        jobId: job.job_id,
        phase,
        label: copy.label,
        detail: copy.detail,
        completedOperations,
        totalOperations: job.total_operations,
        operationProgress,
      });

      const operationReporter: OperationProgressReporter = {
        update: async (transform, detail) => {
          operationProgress = transform(operationProgress);
          await persistPhaseState({
            job,
            executionId: payload.executionId,
            phase,
            completedOperations,
            checkpointJson: JSON.stringify(checkpoint),
            operationProgress,
          });
          notifySyncJobChanged();
          const currentOperation = operationProgress.find(
            (operation) => operation.status === 'running',
          );
          await payload.onProgress?.({
            jobId: job.job_id,
            phase,
            label: currentOperation?.label ?? copy.label,
            detail,
            completedOperations:
              currentOperation?.processed ?? completedOperations,
            totalOperations:
              currentOperation?.total ?? job.total_operations,
            operationProgress,
          });
        },
      };

      const result = await runPhase(job, phase, cancellation, operationReporter);
      await cancellation.throwIfRequested();
      completedOperations = Math.min(
        job.total_operations,
        completedOperations + result.operations,
      );
      checkpoint = appendCompletedPhase(checkpoint, phase, result.cursor);
      const nextPhase = getRemainingPhases(job.job_type, checkpoint)[0] ?? 'complete';
      await persistPhaseState({
        job,
        executionId: payload.executionId,
        phase: nextPhase,
        completedOperations,
        checkpointJson: JSON.stringify(checkpoint),
        operationProgress,
      });
    }

    await cancellation.throwIfRequested();
    const finishedAt = new Date().toISOString();
    const finished = await finishSyncJob({
      jobId: job.job_id,
      executionId: payload.executionId,
      status: 'success',
      phase: 'complete',
      errorClass: 'none',
      errorMessage: null,
      completedOperations: job.total_operations,
      operationProgressJson: JSON.stringify(operationProgress),
      updatedAt: finishedAt,
    });
    if (!finished) {
      const current = await getSyncJobById(job.job_id);
      if (current?.status === 'cancelling' || current?.cancel_requested_at) {
        operationProgress = markRunningSyncOperation(operationProgress, 'cancelled');
        await completeSyncJobCancellation(
          job.job_id,
          new Date().toISOString(),
          JSON.stringify(operationProgress),
        );
        return { jobId: job.job_id, state: 'cancelled', shouldNativeRetry: false };
      }
      throw new SyncExecutionError({
        message: 'O lease da sincronização foi perdido antes da conclusão.',
        errorClass: 'sqlite',
        retryable: true,
      });
    }
    const completeCopy = PHASE_COPY.complete;
    await payload.onProgress?.({
      jobId: job.job_id,
      phase: 'complete',
      label: completeCopy.label,
      detail: completeCopy.detail,
      completedOperations: job.total_operations,
      totalOperations: job.total_operations,
      operationProgress,
    });
    return { jobId: job.job_id, state: 'success', shouldNativeRetry: false };
  } catch (error) {
    if (error instanceof SyncCancelledError || (await cancellation.isRequested())) {
      operationProgress = markRunningSyncOperation(operationProgress, 'cancelled');
      await completeSyncJobCancellation(
        job.job_id,
        new Date().toISOString(),
        JSON.stringify(operationProgress),
      );
      return { jobId: job.job_id, state: 'cancelled', shouldNativeRetry: false };
    }
    const normalized = normalizeSyncExecutionError(error);
    const updatedAt = new Date().toISOString();

    if (normalized.errorClass === 'auth') {
      await finishSyncJob({
        jobId: job.job_id,
        executionId: payload.executionId,
        status: 'waiting_auth',
        errorClass: 'auth',
        errorMessage: normalized.message,
        updatedAt,
      });
      return { jobId: job.job_id, state: 'waiting_auth', shouldNativeRetry: false };
    }

    const attemptsExhausted = job.attempt_count >= SYNC_JOB_MAX_ATTEMPTS;
    if (normalized.retryable && !attemptsExhausted) {
      const nextAttemptAt = new Date(
        Date.now() + computeSyncBackoffMs(job.attempt_count),
      ).toISOString();
      const waitingForNetwork =
        normalized.errorClass === 'network' || normalized.errorClass === 'timeout';
      await finishSyncJob({
        jobId: job.job_id,
        executionId: payload.executionId,
        status: waitingForNetwork ? 'waiting_network' : 'retry',
        nextAttemptAt,
        errorClass: normalized.errorClass,
        errorMessage: normalized.message,
        updatedAt,
      });
      return { jobId: job.job_id, state: 'retry', shouldNativeRetry: true };
    }

    await finishSyncJob({
      jobId: job.job_id,
      executionId: payload.executionId,
      status: 'failed',
      errorClass: normalized.errorClass,
      errorMessage: attemptsExhausted
        ? `Limite de tentativas atingido. ${normalized.message}`
        : normalized.message,
      operationProgressJson: JSON.stringify(
        markRunningSyncOperation(operationProgress, 'failed', normalized.message),
      ),
      updatedAt,
    });
    return { jobId: job.job_id, state: 'failed', shouldNativeRetry: false };
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    cancellation.release();
  }
}
