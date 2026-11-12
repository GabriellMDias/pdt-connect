import { runInTransaction } from '@/src/database/client';
import { getAppMeta, setAppMeta } from '@/src/database/repositories/app-meta.repository';
import type {
  CatalogProductBarcodeRow,
  CatalogProductRow,
  CatalogProductUpsertInput,
  DatabaseExecutor,
} from '@/src/database/types';
import {
  deleteCatalogProductsByIdsInExecutor,
  deleteStaleCatalogProductsInExecutor,
  writeCatalogProductBatchInExecutor,
} from '@/src/database/repositories/catalog-product-write.operations';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import {
  buildCatalogProductBarcodesByProductIdsQuery,
  buildCatalogProductExactBarcodeQuery,
  listCatalogProductsByBarcodeLookupInExecutor,
  searchCatalogProductsInExecutor,
} from '@/src/database/repositories/catalog-product-barcodes.operations';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

const catalogRevisionKey = (storeId: number) => `catalog.products.revision.store.${storeId}`;

export async function getCatalogProductRevisionForStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<string | null> {
  const meta = await getAppMeta(catalogRevisionKey(storeId), db);
  return meta?.value || null;
}

function assertProductStore(storeId: number, products: readonly CatalogProductUpsertInput[]) {
  if (products.some((product) => product.storeId !== storeId)) {
    throw new Error('O catálogo retornado pertence a outra loja.');
  }
}

export async function replaceCatalogProductsForStore(
  storeId: number,
  products: readonly CatalogProductUpsertInput[],
  options?: {
    batchSize?: number;
    syncedAt?: string;
    revision?: string;
    beforeBatch?: () => void | Promise<void>;
    onBatchCommitted?: (processed: number, total: number) => void | Promise<void>;
  },
): Promise<void> {
  assertProductStore(storeId, products);

  const executor = await resolveExecutor();
  const batchSize = Math.max(1, options?.batchSize ?? 500);
  const syncedAt = options?.syncedAt ?? products[0]?.syncedAt ?? new Date().toISOString();

  // A full refresh commits batches separately. Invalidate the old revision before any can commit.
  if (await getCatalogProductRevisionForStore(storeId, executor)) {
    await options?.beforeBatch?.();
    await setAppMeta(catalogRevisionKey(storeId), '', syncedAt, executor);
  }

  for (let offset = 0; offset < products.length; offset += batchSize) {
    await options?.beforeBatch?.();
    const batch = products.slice(offset, offset + batchSize);
    await runInTransaction(executor, async (transaction) => {
      await writeCatalogProductBatchInExecutor(transaction, storeId, batch);
    });
    await options?.onBatchCommitted?.(
      Math.min(offset + batch.length, products.length),
      products.length,
    );
  }

  await options?.beforeBatch?.();
  await runInTransaction(executor, async (transaction) => {
    await deleteStaleCatalogProductsInExecutor(transaction, storeId, syncedAt);
    if (options?.revision) {
      await setAppMeta(catalogRevisionKey(storeId), options.revision, syncedAt, transaction);
    }
  });
}

export async function applyCatalogProductDeltaForStore(payload: {
  storeId: number;
  products: readonly CatalogProductUpsertInput[];
  removedProductIds: readonly number[];
  previousRevision: string;
  revision: string;
  syncedAt: string;
  checkCancelled: () => void;
}): Promise<void> {
  const { storeId, products, removedProductIds, previousRevision, revision, syncedAt, checkCancelled } = payload;
  assertProductStore(storeId, products);
  checkCancelled();
  if (previousRevision === revision && products.length === 0 && removedProductIds.length === 0) {
    return;
  }

  const executor = await resolveExecutor();
  await runInTransaction(executor, async (transaction) => {
    if (await getCatalogProductRevisionForStore(storeId, transaction) !== previousRevision) {
      throw new Error('A revisão do catálogo local mudou durante a sincronização.');
    }
    for (let offset = 0; offset < products.length; offset += 500) {
      checkCancelled();
      await writeCatalogProductBatchInExecutor(transaction, storeId, products.slice(offset, offset + 500));
    }
    checkCancelled();
    await deleteCatalogProductsByIdsInExecutor(transaction, storeId, removedProductIds);
    checkCancelled();
    await setAppMeta(catalogRevisionKey(storeId), revision, syncedAt, transaction);
  });
}

export async function countCatalogProductsForStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<number> {
  const executor = await resolveExecutor(db);
  const row = await executor.getFirstAsync<{ total: number }>(
    `
      SELECT COUNT(*) AS total
      FROM catalog_products
      WHERE store_id = ?
    `,
    [storeId],
  );

  return Number(row?.total ?? 0);
}

export async function searchCatalogProducts(payload: {
  storeId: number;
  query: string;
  limit?: number;
  db?: DatabaseExecutor;
}): Promise<CatalogProductRow[]> {
  const executor = await resolveExecutor(payload.db);
  return searchCatalogProductsInExecutor(executor, payload);
}

export async function getCatalogProductById(
  storeId: number,
  productId: number,
  db?: DatabaseExecutor,
): Promise<CatalogProductRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<CatalogProductRow>(
    `
      SELECT *
      FROM catalog_products
      WHERE store_id = ? AND id = ?
      LIMIT 1
    `,
    [storeId, productId],
  );
}

export async function getActiveCatalogProductById(
  storeId: number,
  productId: number,
  db?: DatabaseExecutor,
): Promise<CatalogProductRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<CatalogProductRow>(
    `
      SELECT *
      FROM catalog_products
      WHERE store_id = ?
        AND id = ?
        AND active_status = 1
      LIMIT 1
    `,
    [storeId, productId],
  );
}

export async function listCatalogProductsByIds(payload: {
  storeId: number;
  productIds: readonly number[];
  db?: DatabaseExecutor;
}): Promise<CatalogProductRow[]> {
  const executor = await resolveExecutor(payload.db);
  const uniqueIds = [...new Set(payload.productIds.filter((id) => Number.isInteger(id) && id > 0))];

  if (uniqueIds.length === 0) {
    return [];
  }

  const placeholders = uniqueIds.map(() => '?').join(', ');

  return executor.getAllAsync<CatalogProductRow>(
    `
      SELECT *
      FROM catalog_products
      WHERE store_id = ?
        AND id IN (${placeholders})
      ORDER BY description COLLATE NOCASE ASC, id ASC
    `,
    [payload.storeId, ...uniqueIds],
  );
}

export async function listCatalogProductBarcodesByProductIds(payload: {
  storeId: number;
  productIds: readonly number[];
  db?: DatabaseExecutor;
}): Promise<CatalogProductBarcodeRow[]> {
  const query = buildCatalogProductBarcodesByProductIdsQuery(
    payload.storeId,
    payload.productIds,
  );
  if (!query) return [];

  const executor = await resolveExecutor(payload.db);
  return executor.getAllAsync<CatalogProductBarcodeRow>(query.sql, query.bindings);
}

export async function listCatalogProductsByExactBarcode(
  storeId: number,
  barcode: string,
  db?: DatabaseExecutor,
): Promise<CatalogProductRow[]> {
  const executor = await resolveExecutor(db);
  const query = buildCatalogProductExactBarcodeQuery(storeId, barcode);
  return executor.getAllAsync<CatalogProductRow>(query.sql, query.bindings);
}

export async function listCatalogProductsByBarcodeLookup(
  storeId: number,
  barcode: string,
  db?: DatabaseExecutor,
): Promise<CatalogProductRow[]> {
  const executor = await resolveExecutor(db);
  return listCatalogProductsByBarcodeLookupInExecutor(executor, storeId, barcode);
}
