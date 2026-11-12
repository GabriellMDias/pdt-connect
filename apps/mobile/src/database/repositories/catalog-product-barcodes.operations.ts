import type {
  CatalogProductRow,
  CatalogProductUpsertInput,
  DatabaseExecutor,
} from '@/src/database/types';
import { buildBarcodeLookupCandidates } from '@/src/features/shared/products/barcode-lookup';

type CatalogProductQuery = {
  sql: string;
  bindings: (string | number)[];
};

type CatalogProductSearchPayload = {
  storeId: number;
  query: string;
  limit?: number;
};

function normalizeProductBarcodes(product: CatalogProductUpsertInput): string[] {
  return [product.barcode, ...(product.barcodes ?? [])]
    .map((barcode) => barcode?.trim().replace(/\s+/g, '') ?? '')
    .filter(
      (barcode, index, barcodes) =>
        barcode.length > 0 && barcodes.indexOf(barcode) === index,
    );
}

// Bound the number of variables per statement for SQLite builds with a 999-variable limit.
const PRODUCTS_PER_DELETE = 998;
const BARCODES_PER_INSERT = 333;

export async function replaceCatalogProductBarcodesInExecutor(
  executor: DatabaseExecutor,
  storeId: number,
  products: readonly CatalogProductUpsertInput[],
): Promise<void> {
  for (let offset = 0; offset < products.length; offset += PRODUCTS_PER_DELETE) {
    const ids = products.slice(offset, offset + PRODUCTS_PER_DELETE).map((product) => product.id);
    const placeholders = ids.map(() => '?').join(', ');
    await executor.runAsync(
      `DELETE FROM catalog_product_barcodes WHERE store_id = ? AND product_id IN (${placeholders})`,
      [storeId, ...ids],
    );
  }

  const rows = products.flatMap((product) =>
    normalizeProductBarcodes(product).map((barcode) => [storeId, product.id, barcode]),
  );
  for (let offset = 0; offset < rows.length; offset += BARCODES_PER_INSERT) {
    const chunk = rows.slice(offset, offset + BARCODES_PER_INSERT);
    const groups = chunk.map(() => '(?, ?, ?)').join(', ');
    await executor.runAsync(
      `
        INSERT OR IGNORE INTO catalog_product_barcodes (store_id, product_id, barcode)
        VALUES ${groups}
      `,
      chunk.flat(),
    );
  }
}

export function buildCatalogProductSearchQuery(payload: {
  storeId: number;
  query: string;
  limit?: number;
}): CatalogProductQuery {
  const trimmedQuery = payload.query.trim();
  const limit = payload.limit ?? 12;

  if (!trimmedQuery) {
    return {
      sql: `
        SELECT *
        FROM catalog_products
        WHERE store_id = ? AND active_status = 1
        ORDER BY description COLLATE NOCASE ASC, id ASC
        LIMIT ?
      `,
      bindings: [payload.storeId, limit],
    };
  }

  const normalizedQuery = trimmedQuery.toLowerCase();
  const descriptionTokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const descriptionClause =
    descriptionTokens.length > 0
      ? descriptionTokens.map(() => 'lower(description) LIKE ?').join(' AND ')
      : '1 = 1';
  const descriptionBindings = descriptionTokens.map((token) => `%${token}%`);
  const numericLike = `%${trimmedQuery}%`;
  const codePrefixLike = `${trimmedQuery}%`;

  return {
    sql: `
      SELECT
        catalog_products.*,
        (
          SELECT aliases.barcode
          FROM catalog_product_barcodes aliases
          WHERE aliases.store_id = catalog_products.store_id
            AND aliases.product_id = catalog_products.id
            AND aliases.barcode = ?
          LIMIT 1
        ) AS matched_barcode
      FROM catalog_products
      WHERE store_id = ?
        AND active_status = 1
        AND (
          (${descriptionClause})
          OR barcode = ?
          OR barcode LIKE ?
          OR EXISTS (
            SELECT 1
            FROM catalog_product_barcodes aliases
            WHERE aliases.store_id = catalog_products.store_id
              AND aliases.product_id = catalog_products.id
              AND aliases.barcode = ?
          )
          OR EXISTS (
            SELECT 1
            FROM catalog_product_barcodes aliases
            WHERE aliases.store_id = catalog_products.store_id
              AND aliases.product_id = catalog_products.id
              AND aliases.barcode LIKE ?
          )
          OR CAST(id AS TEXT) = ?
          OR CAST(id AS TEXT) LIKE ?
        )
      ORDER BY
        CASE
          WHEN barcode = ? OR EXISTS (
            SELECT 1
            FROM catalog_product_barcodes aliases
            WHERE aliases.store_id = catalog_products.store_id
              AND aliases.product_id = catalog_products.id
              AND aliases.barcode = ?
          ) THEN 0
          WHEN CAST(id AS TEXT) = ? THEN 1
          WHEN barcode LIKE ? OR EXISTS (
            SELECT 1
            FROM catalog_product_barcodes aliases
            WHERE aliases.store_id = catalog_products.store_id
              AND aliases.product_id = catalog_products.id
              AND aliases.barcode LIKE ?
          ) THEN 2
          WHEN CAST(id AS TEXT) LIKE ? THEN 3
          WHEN lower(description) = lower(?) THEN 4
          WHEN lower(description) LIKE ? THEN 5
          ELSE 6
        END,
        description COLLATE NOCASE ASC,
        id ASC
      LIMIT ?
    `,
    bindings: [
      trimmedQuery,
      payload.storeId,
      ...descriptionBindings,
      trimmedQuery,
      codePrefixLike,
      trimmedQuery,
      codePrefixLike,
      trimmedQuery,
      numericLike,
      trimmedQuery,
      trimmedQuery,
      trimmedQuery,
      codePrefixLike,
      codePrefixLike,
      codePrefixLike,
      trimmedQuery,
      `%${normalizedQuery}%`,
      limit,
    ],
  };
}

export async function listCatalogProductsByBarcodeLookupInExecutor(
  executor: DatabaseExecutor,
  storeId: number,
  barcode: string,
): Promise<CatalogProductRow[]> {
  for (const lookupCode of buildBarcodeLookupCandidates(barcode)) {
    const query = buildCatalogProductExactBarcodeQuery(storeId, lookupCode);
    const rows = await executor.getAllAsync<CatalogProductRow>(
      query.sql,
      query.bindings,
    );
    if (rows.length > 0) return rows;
  }

  return [];
}

export async function searchCatalogProductsInExecutor(
  executor: DatabaseExecutor,
  payload: CatalogProductSearchPayload,
): Promise<CatalogProductRow[]> {
  const barcodeRows = await listCatalogProductsByBarcodeLookupInExecutor(
    executor,
    payload.storeId,
    payload.query,
  );
  if (barcodeRows.length > 0) {
    const typedCode = payload.query.trim();
    return barcodeRows.map((row) => ({
      ...row,
      matched_barcode: typedCode,
    }));
  }

  const query = buildCatalogProductSearchQuery(payload);
  return executor.getAllAsync<CatalogProductRow>(query.sql, query.bindings);
}

export function buildCatalogProductExactBarcodeQuery(
  storeId: number,
  barcode: string,
): CatalogProductQuery {
  return {
    sql: `
      SELECT
        catalog_products.*,
        (
          SELECT aliases.barcode
          FROM catalog_product_barcodes aliases
          WHERE aliases.store_id = catalog_products.store_id
            AND aliases.product_id = catalog_products.id
            AND aliases.barcode = ?
          LIMIT 1
        ) AS matched_barcode
      FROM catalog_products
      WHERE store_id = ?
        AND active_status = 1
        AND (
          barcode = ?
          OR EXISTS (
            SELECT 1
            FROM catalog_product_barcodes aliases
            WHERE aliases.store_id = catalog_products.store_id
              AND aliases.product_id = catalog_products.id
              AND aliases.barcode = ?
          )
        )
      ORDER BY id ASC
    `,
    bindings: [barcode, storeId, barcode, barcode],
  };
}

export function buildCatalogProductBarcodesByProductIdsQuery(
  storeId: number,
  productIds: readonly number[],
): CatalogProductQuery | null {
  const uniqueProductIds = [
    ...new Set(productIds.filter((id) => Number.isInteger(id) && id > 0)),
  ];
  if (uniqueProductIds.length === 0) return null;

  const placeholders = uniqueProductIds.map(() => '?').join(', ');
  return {
    sql: `
      SELECT store_id, product_id, barcode
      FROM catalog_product_barcodes
      WHERE store_id = ?
        AND product_id IN (${placeholders})
      ORDER BY product_id ASC, barcode ASC
    `,
    bindings: [storeId, ...uniqueProductIds],
  };
}
