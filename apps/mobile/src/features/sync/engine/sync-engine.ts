import * as Network from 'expo-network';
import { setToken } from '@/src/core/security/token-vault';
import {
  claimSyncJob,
  finishSyncJob,
  getAuthSessionRow,
  getSyncJobById,
  recoverAbandonedSyncOutboxEvents,
  renewSyncJobLease,
  updateSyncJobProgress,
} from '@/src/database/repositories';
import type {
  SyncJobPhase,
  SyncJobRow,
} from '@/src/database/types';
import { syncOfflineUsers } from '@/src/features/auth/services/sync-users.service';
import { runInitialSync } from '@/src/features/bootstrap/services/initial-sync';
import { syncBalanceHeadersCatalog } from '@/src/features/balanco/services/balanco-catalog-sync';
import { syncConsumptionReasonsCatalog } from '@/src/features/consumo/services/consumo-catalog-sync';
import { flushPendingSyncOutbox } from '@/src/features/mobile-sync/services/mobile-sync-service';
import { syncProductionRecipesCatalog } from '@/src/features/producao/services/producao-catalog-sync';
import { setCurrentStoreForUser } from '@/src/features/settings/services/user-settings.service';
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

export type SyncEngineProgress = {
  jobId: string;
  phase: SyncJobPhase;
  label: string;
  detail: string;
  completedOperations: number;
  totalOperations: number;
};

export type SyncEngineOutcome = {
  jobId: string;
  state: 'success' | 'retry' | 'waiting_auth' | 'failed' | 'busy' | 'not_found';
  shouldNativeRetry: boolean;
};

type PhaseResult = {
  operations: number;
  cursor?: string | null;
};

const PHASE_COPY: Readonly<Record<SyncJobPhase, { label: string; detail: string }>> = {
  queued: {
    label: 'Na fila',
    detail: 'A sincronizacao foi persistida e aguarda o worker.',
  },
  users: {
    label: 'Usuarios',
    detail: 'Atualizando os usuarios autorizados para acesso offline.',
  },
  push_outbox: {
    label: 'Enviando dados',
    detail: 'Transmitindo operacoes locais pendentes.',
  },
  bootstrap: {
    label: 'Conta, lojas e permissoes',
    detail: 'Atualizando o contexto base do aplicativo.',
  },
  products: {
    label: 'Produtos',
    detail: 'Atualizando o catalogo local de produtos.',
  },
  exchange_reasons: {
    label: 'Motivos de troca',
    detail: 'Atualizando os motivos usados na rotina de troca.',
  },
  consumption_reasons: {
    label: 'Tipos de consumo',
    detail: 'Atualizando os tipos usados na rotina de consumo.',
  },
  production_recipes: {
    label: 'Receitas de producao',
    detail: 'Atualizando receitas e produtos produzidos.',
  },
  balance_headers: {
    label: 'Balancos',
    detail: 'Atualizando os balancos em aberto da loja.',
  },
  finalize: {
    label: 'Finalizando',
    detail: 'Salvando a loja atual e confirmando os checkpoints.',
  },
  complete: {
    label: 'Concluida',
    detail: 'Todos os dados foram sincronizados.',
  },
};

function leaseExpiresAt(): string {
  return new Date(Date.now() + SYNC_JOB_LEASE_MS).toISOString();
}

function isExpired(dateIso: string | null): boolean {
  if (!dateIso) return false;
  const expiresAt = new Date(dateIso).getTime();
  return Number.isFinite(expiresAt) && expiresAt <= Date.now();
}

async function hasUsableNetwork(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return Boolean(state.isConnected) && state.isInternetReachable !== false;
}

async function prepareWorkerSession(job: SyncJobRow): Promise<void> {
  const session = await getAuthSessionRow();
  if (
    !session ||
    session.user_id !== job.user_id ||
    session.mode !== 'online' ||
    !session.token ||
    isExpired(session.token_expires_at)
  ) {
    throw new SyncExecutionError({
      message: 'Entre novamente para continuar a sincronizacao pendente.',
      errorClass: 'auth',
      retryable: false,
    });
  }

  setToken(session.token);
}

async function runPhase(job: SyncJobRow, phase: SyncJobPhase): Promise<PhaseResult> {
  const storeId = job.store_id;
  const triggerSource = 'background_task' as const;

  switch (phase) {
    case 'users': {
      const result = await syncOfflineUsers();
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'push_outbox': {
      const result = await flushPendingSyncOutbox({
        userId: job.user_id,
        scope: `sync_job.${job.job_type}`,
        triggerSource: job.reason,
      });
      return {
        operations: Math.max(1, result.eventCount),
        cursor: new Date().toISOString(),
      };
    }
    case 'bootstrap': {
      const result = await runInitialSync({
        userId: job.user_id,
        triggerSource,
      });
      return { operations: 1, cursor: result.metadata.lastPreparedAt };
    }
    case 'products': {
      if (!storeId) throw new Error('O job nao possui loja para sincronizar produtos.');
      const result = await syncProductCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'exchange_reasons': {
      if (!storeId) throw new Error('O job nao possui loja para sincronizar motivos de troca.');
      const result = await syncExchangeReasonsCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'consumption_reasons': {
      if (!storeId) throw new Error('O job nao possui loja para sincronizar tipos de consumo.');
      const result = await syncConsumptionReasonsCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'production_recipes': {
      if (!storeId) throw new Error('O job nao possui loja para sincronizar receitas.');
      const result = await syncProductionRecipesCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'balance_headers': {
      if (!storeId) throw new Error('O job nao possui loja para sincronizar balancos.');
      const result = await syncBalanceHeadersCatalog({
        userId: job.user_id,
        storeId,
        triggerSource,
      });
      return { operations: 1, cursor: result.syncedAt };
    }
    case 'finalize': {
      if (!storeId) throw new Error('O job nao possui loja para finalizar a sincronizacao.');
      await setCurrentStoreForUser(job.user_id, storeId);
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
}): Promise<void> {
  const updatedAt = new Date().toISOString();
  const updated = await updateSyncJobProgress({
    jobId: payload.job.job_id,
    executionId: payload.executionId,
    phase: payload.phase,
    completedOperations: payload.completedOperations,
    totalOperations: payload.job.total_operations,
    checkpointJson: payload.checkpointJson,
    leaseExpiresAt: leaseExpiresAt(),
    updatedAt,
  });
  if (!updated) {
    throw new SyncExecutionError({
      message: 'O lease da sincronizacao foi perdido para outra execucao.',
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
      state: initial.status === 'success' ? 'success' : 'failed',
      shouldNativeRetry: false,
    };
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
      state: current?.status === 'failed' ? 'failed' : 'busy',
      shouldNativeRetry: current?.status === 'running',
    };
  }

  let completedOperations = job.completed_operations;
  let checkpoint = parseSyncCheckpoint(job.checkpoint_json);
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  try {
    heartbeat = setInterval(() => {
      const updatedAt = new Date().toISOString();
      void renewSyncJobLease({
        jobId: job.job_id,
        executionId: payload.executionId,
        leaseExpiresAt: leaseExpiresAt(),
        updatedAt,
      });
    }, Math.floor(SYNC_JOB_LEASE_MS / 3));

    await prepareWorkerSession(job);
    if (!(await hasUsableNetwork())) {
      throw new SyncExecutionError({
        message: 'Sem conexao com a internet. A sincronizacao sera retomada automaticamente.',
        errorClass: 'network',
        retryable: true,
      });
    }

    await recoverAbandonedSyncOutboxEvents(new Date().toISOString());

    for (const phase of getRemainingPhases(job.job_type, checkpoint)) {
      const copy = PHASE_COPY[phase];
      await persistPhaseState({
        job,
        executionId: payload.executionId,
        phase,
        completedOperations,
        checkpointJson: JSON.stringify(checkpoint),
      });
      await payload.onProgress?.({
        jobId: job.job_id,
        phase,
        label: copy.label,
        detail: copy.detail,
        completedOperations,
        totalOperations: job.total_operations,
      });

      const result = await runPhase(job, phase);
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
      });
    }

    const finishedAt = new Date().toISOString();
    await finishSyncJob({
      jobId: job.job_id,
      executionId: payload.executionId,
      status: 'success',
      phase: 'complete',
      errorClass: 'none',
      errorMessage: null,
      completedOperations: job.total_operations,
      updatedAt: finishedAt,
    });
    const completeCopy = PHASE_COPY.complete;
    await payload.onProgress?.({
      jobId: job.job_id,
      phase: 'complete',
      label: completeCopy.label,
      detail: completeCopy.detail,
      completedOperations: job.total_operations,
      totalOperations: job.total_operations,
    });
    return { jobId: job.job_id, state: 'success', shouldNativeRetry: false };
  } catch (error) {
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
      updatedAt,
    });
    return { jobId: job.job_id, state: 'failed', shouldNativeRetry: false };
  } finally {
    if (heartbeat) clearInterval(heartbeat);
  }
}
