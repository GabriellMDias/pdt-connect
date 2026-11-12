import {
  applyCatalogProductDeltaForStore,
  finishSyncRun,
  getCatalogProductRevisionForStore,
  insertSyncRun,
  replaceCatalogProductsForStore,
} from '@/src/database/repositories';
import { pullMobileSyncCatalog } from '@/src/features/mobile-sync/api/mobile-sync-api';
import {
  emitSyncMetricsLog,
  measureSyncPhase,
} from '@/src/features/sync/services/sync-performance';
import { setProductCatalogLastSyncedAt } from '@/src/features/shared/products/data/product-catalog-db';
import { throwIfSyncSignalAborted } from '@/src/features/sync/engine/sync-cancellation';

export async function syncProductCatalog(payload: {
  userId: number;
  storeId: number;
  triggerSource: string;
  signal?: AbortSignal;
  onTotalAvailable?: (total: number) => void | Promise<void>;
  onBatchCommitted?: (processed: number, total: number) => void | Promise<void>;
}): Promise<{ syncedAt: string; itemsCount: number }> {
  const startedAt = new Date().toISOString();
  const totalStartedAtMs = Date.now();
  const runId = await insertSyncRun({
    runType: 'pull',
    scope: 'catalog.products',
    storeId: payload.storeId,
    userId: payload.userId,
    triggerSource: payload.triggerSource,
    startedAt,
  });

  try {
    const previousRevision = await getCatalogProductRevisionForStore(payload.storeId);
    const checkCancelled = () => throwIfSyncSignalAborted(payload.signal);
    checkCancelled();
    const requestMetric = await measureSyncPhase('request.catalog_pull', () =>
      pullMobileSyncCatalog({
        domain: 'stock.products',
        productRevision: previousRevision,
        storeId: payload.storeId,
        signal: payload.signal,
      }),
    );
    const response = requestMetric.result;
    throwIfSyncSignalAborted(payload.signal);

    if (response.domain !== 'stock.products' && response.domain !== 'rupture.products') {
      throw new Error(`Catálogo inesperado retornado pela API: ${response.domain}.`);
    }
    if (response.storeId !== payload.storeId) {
      throw new Error('O catálogo retornado pertence a outra loja.');
    }
    const revision = response.cursor && /^[a-f0-9]{64}$/.test(response.cursor)
      ? response.cursor
      : undefined;
    const removedProductIds = response.removedProductIds ?? [];
    const isDelta = response.syncMode === 'delta';
    if (isDelta && (
      !previousRevision ||
      !revision ||
      !Array.isArray(response.removedProductIds) ||
      removedProductIds.some((id) => !Number.isSafeInteger(id) || id <= 0)
    )) {
      throw new Error('A resposta incremental do catálogo é inválida.');
    }
    const total = response.items.length + (isDelta ? removedProductIds.length : 0);
    await payload.onTotalAvailable?.(total);

    const normalizationMetric = await measureSyncPhase('normalize.catalog_items', () =>
      response.items.map((item) => ({
        id: item.id,
        storeId: response.storeId,
        barcode: item.barcode,
        barcodes: item.barcodes ?? (item.barcode ? [item.barcode] : []),
        description: item.description,
        packageQuantity: item.packageQuantity,
        packagingTypeId: item.packagingTypeId,
        packagingDescription: item.packagingDescription,
        shelfCode: item.shelfCode,
        activeStatus: item.activeStatus,
        decimalAllowed: item.decimalAllowed,
        quantityScale:
          item.quantityScale ?? (item.decimalAllowed ? 3 : 0),
        salePrice: item.salePrice,
        stockQuantity: item.stockQuantity,
        exchangeQuantity: item.exchangeQuantity,
        averageCostWithTax: item.averageCostWithTax,
        grossWeight: item.grossWeight,
        temperature: item.temperature ?? null,
        syncedAt: response.syncedAt,
        updatedAt: response.syncedAt,
      })),
    );

    throwIfSyncSignalAborted(payload.signal);
    const persistenceMetric = await measureSyncPhase('persist.catalog_items', async () => {
      if (isDelta && previousRevision && revision) {
        await applyCatalogProductDeltaForStore({
          storeId: payload.storeId,
          products: normalizationMetric.result,
          removedProductIds,
          previousRevision,
          revision,
          syncedAt: response.syncedAt,
          checkCancelled,
        });
        await payload.onBatchCommitted?.(total, total);
        return;
      }
      await replaceCatalogProductsForStore(payload.storeId, normalizationMetric.result, {
        batchSize: 500,
        syncedAt: response.syncedAt,
        revision: response.syncMode === 'full' ? revision : undefined,
        beforeBatch: checkCancelled,
        onBatchCommitted: (processed) => payload.onBatchCommitted?.(processed, total),
      });
    });

    throwIfSyncSignalAborted(payload.signal);
    const metaMetric = await measureSyncPhase('persist.catalog_meta', () =>
      setProductCatalogLastSyncedAt(payload.userId, payload.storeId, response.syncedAt),
    );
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
      metaMetric.metric,
    ];
    const totalDurationMs = Date.now() - totalStartedAtMs;

    emitSyncMetricsLog('catalog.products', {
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
        removedItemsCount: isDelta ? removedProductIds.length : 0,
        catalogTotal: response.total,
        syncMode: isDelta ? 'delta' : 'full',
        totalDurationMs,
        metrics,
      }),
    });

    return {
      syncedAt: response.syncedAt,
      itemsCount: total,
    };
  } catch (error) {
    await finishSyncRun(runId, {
      status: 'failed',
      finishedAt: new Date().toISOString(),
      errorCode: 'product_catalog_sync_failed',
      errorMessage:
        error instanceof Error ? error.message : 'Falha ao sincronizar o catálogo de produtos.',
    });

    throw error;
  }
}
