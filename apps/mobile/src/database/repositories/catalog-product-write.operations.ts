import { replaceCatalogProductBarcodesInExecutor } from '@/src/database/repositories/catalog-product-barcodes.operations';
import type { CatalogProductUpsertInput, DatabaseExecutor } from '@/src/database/types';

// Each statement binds at most 950 variables to fit SQLite builds with a 999-variable limit.
const PRODUCTS_PER_STATEMENT = 50;
const PRODUCT_PLACEHOLDERS = '(' + Array(19).fill('?').join(', ') + ')';

function productBindings(product: CatalogProductUpsertInput) {
  return [
    product.id,
    product.storeId,
    product.barcode ?? null,
    product.description,
    product.packageQuantity ?? null,
    product.packagingTypeId ?? null,
    product.packagingDescription ?? null,
    product.shelfCode ?? null,
    product.activeStatus ? 1 : 0,
    product.decimalAllowed ? 1 : 0,
    product.quantityScale ?? (product.decimalAllowed ? 3 : 0),
    product.salePrice ?? null,
    product.stockQuantity ?? null,
    product.exchangeQuantity ?? null,
    product.averageCostWithTax ?? null,
    product.grossWeight ?? null,
    product.temperature ?? null,
    product.syncedAt,
    product.updatedAt,
  ];
}

export async function writeCatalogProductBatchInExecutor(
  executor: DatabaseExecutor,
  storeId: number,
  batch: readonly CatalogProductUpsertInput[],
): Promise<void> {
  // If a snapshot repeats an ID, use the last product and its barcode set.
  const products = [...new Map(batch.map((product) => [product.id, product])).values()];
  for (let offset = 0; offset < products.length; offset += PRODUCTS_PER_STATEMENT) {
    const rows = products.slice(offset, offset + PRODUCTS_PER_STATEMENT);
    const groups = rows.map(() => PRODUCT_PLACEHOLDERS).join(', ');
    await executor.runAsync(
      `
        INSERT INTO catalog_products (
          id,
          store_id,
          barcode,
          description,
          package_quantity,
          packaging_type_id,
          packaging_description,
          shelf_code,
          active_status,
          decimal_allowed,
          quantity_scale,
          sale_price,
          stock_quantity,
          exchange_quantity,
          average_cost_with_tax,
          gross_weight,
          temperature,
          synced_at,
          updated_at
        )
        VALUES ${groups}
        ON CONFLICT(store_id, id) DO UPDATE SET
          barcode = excluded.barcode,
          description = excluded.description,
          package_quantity = excluded.package_quantity,
          packaging_type_id = excluded.packaging_type_id,
          packaging_description = excluded.packaging_description,
          shelf_code = excluded.shelf_code,
          active_status = excluded.active_status,
          decimal_allowed = excluded.decimal_allowed,
          quantity_scale = excluded.quantity_scale,
          sale_price = excluded.sale_price,
          stock_quantity = excluded.stock_quantity,
          exchange_quantity = excluded.exchange_quantity,
          average_cost_with_tax = excluded.average_cost_with_tax,
          gross_weight = excluded.gross_weight,
          temperature = excluded.temperature,
          synced_at = excluded.synced_at,
          updated_at = excluded.updated_at
      `,
      rows.flatMap(productBindings),
    );
  }
  await replaceCatalogProductBarcodesInExecutor(executor, storeId, products);
}

export async function deleteStaleCatalogProductsInExecutor(
  executor: DatabaseExecutor,
  storeId: number,
  syncedAt: string,
): Promise<void> {
  // Explicitly remove stale codes, including orphans left by older syncs.
  await executor.runAsync(
    `
      DELETE FROM catalog_product_barcodes
      WHERE store_id = ? AND product_id NOT IN (
        SELECT id FROM catalog_products WHERE store_id = ? AND synced_at = ?
      )
    `,
    [storeId, storeId, syncedAt],
  );
  await executor.runAsync(
    'DELETE FROM catalog_products WHERE store_id = ? AND synced_at <> ?',
    [storeId, syncedAt],
  );
}

export async function deleteCatalogProductsByIdsInExecutor(
  executor: DatabaseExecutor,
  storeId: number,
  productIds: readonly number[],
): Promise<void> {
  // Include the store parameter within SQLite's conservative binding limit.
  const batchSize = 998;
  for (let offset = 0; offset < productIds.length; offset += batchSize) {
    const ids = productIds.slice(offset, offset + batchSize);
    const placeholders = ids.map(() => '?').join(', ');
    const bindings = [storeId, ...ids];
    await executor.runAsync(
      `DELETE FROM catalog_product_barcodes WHERE store_id = ? AND product_id IN (${placeholders})`,
      bindings,
    );
    await executor.runAsync(
      `DELETE FROM catalog_products WHERE store_id = ? AND id IN (${placeholders})`,
      bindings,
    );
  }
}
