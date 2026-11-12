import {
  finishSyncRun,
  insertSyncRun,
  replaceConsumptionReasons,
} from '@/src/database/repositories';
import { pullMobileSyncCatalog } from '@/src/features/mobile-sync/api/mobile-sync-api';
import {
  emitSyncMetricsLog,
  measureSyncPhase,
} from '@/src/features/sync/services/sync-performance';
import { throwIfSyncSignalAborted } from '@/src/features/sync/engine/sync-cancellation';

export async function syncConsumptionReasonsCatalog(payload: {
  userId: number;
  storeId: number;
  triggerSource: string;
  signal?: AbortSignal;
  onTotalAvailable?: (total: number) => void | Promise<void>;
  onCommitted?: (processed: number, total: number) => void | Promise<void>;
  routine?: 'consumption' | 'breakage' | 'loss';
}): Promise<{ syncedAt: string; itemsCount: number }> {
  const routine = payload.routine ?? 'consumption';
  const domain = `${routine}.reasons` as const;
  const scope = `${routine}.catalog.reasons`;
  const startedAt = new Date().toISOString();
  const totalStartedAtMs = Date.now();
  const runId = await insertSyncRun({
    runType: 'pull',
    scope,
    storeId: payload.storeId,
    userId: payload.userId,
    triggerSource: payload.triggerSource,
    startedAt,
  });

  try {
    const requestMetric = await measureSyncPhase('request.catalog_pull', () =>
      pullMobileSyncCatalog({
        domain,
        storeId: payload.storeId,
        signal: payload.signal,
      }),
    );
    const response = requestMetric.result;
    throwIfSyncSignalAborted(payload.signal);

    if (response.domain !== domain) {
      throw new Error(`Catálogo inesperado retornado pela API: ${response.domain}.`);
    }
    const total = Number.isFinite(response.total) ? response.total : response.items.length;
    await payload.onTotalAvailable?.(total);

    const normalizationMetric = await measureSyncPhase('normalize.catalog_items', () =>
      response.items.map((item) => ({
        id: item.id,
        description: item.description,
        activeStatus: item.activeStatus,
        syncedAt: response.syncedAt,
        updatedAt: response.syncedAt,
      })),
    );
    throwIfSyncSignalAborted(payload.signal);
    const persistenceMetric = await measureSyncPhase('persist.catalog_items', () =>
      replaceConsumptionReasons(normalizationMetric.result, undefined, `${routine}_reasons`),
    );
    await payload.onCommitted?.(normalizationMetric.result.length, total);
    throwIfSyncSignalAborted(payload.signal);
    const metrics = [
      {
        ...requestMetric.metric,
        itemsCount: response.items.length,
      },
      {
        ...normalizationMetric.metric,
        itemsCount: normalizationMetric.result.length,
      },
      {
        ...persistenceMetric.metric,
        itemsCount: normalizationMetric.result.length,
      },
    ];
    const totalDurationMs = Date.now() - totalStartedAtMs;

    emitSyncMetricsLog(scope, {
      storeId: payload.storeId,
      itemsCount: response.items.length,
      totalDurationMs,
      metrics,
    });

    await finishSyncRun(runId, {
      status: 'success',
      finishedAt: new Date().toISOString(),
      responsePayloadJson: JSON.stringify({
        syncedAt: response.syncedAt,
        itemsCount: response.items.length,
        totalDurationMs,
        metrics,
      }),
    });

    return {
      syncedAt: response.syncedAt,
      itemsCount: response.items.length,
    };
  } catch (error) {
    await finishSyncRun(runId, {
      status: 'failed',
      finishedAt: new Date().toISOString(),
      errorCode: `${routine}_reasons_sync_failed`,
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Falha ao sincronizar os motivos ou tipos de lançamento.',
    });

    throw error;
  }
}
