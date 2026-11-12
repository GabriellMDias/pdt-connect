import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  CatalogProductBarcodeRow,
  CatalogProductRow,
  DatabaseExecutor,
} from '@/src/database/types';
import { migration007CreateRuptureFoundation } from '@/src/database/migrations/007-rupture-foundation';
import { migration010CreateExchangeFoundation } from '@/src/database/migrations/010-exchange-foundation';
import { migration011CreateConsumptionFoundation } from '@/src/database/migrations/011-consumption-foundation';
import { migration012CreateProductionFoundation } from '@/src/database/migrations/012-production-foundation';
import { migration013CreateBalanceFoundation } from '@/src/database/migrations/013-balance-foundation';
import { migration016AddCatalogProductQuantityScale } from '@/src/database/migrations/016-catalog-product-quantity-scale';
import { migration034AddCatalogProductTemperature } from '@/src/database/migrations/034-catalog-product-temperature';
import { migration036CreateCatalogProductBarcodes } from '@/src/database/migrations/036-catalog-product-barcodes';
import {
  buildCatalogProductBarcodesByProductIdsQuery,
  buildCatalogProductExactBarcodeQuery,
  listCatalogProductsByBarcodeLookupInExecutor,
  replaceCatalogProductBarcodesInExecutor,
  searchCatalogProductsInExecutor,
} from '@/src/database/repositories/catalog-product-barcodes.operations';
import {
  deleteCatalogProductsByIdsInExecutor,
  deleteStaleCatalogProductsInExecutor,
  writeCatalogProductBatchInExecutor,
} from '@/src/database/repositories/catalog-product-write.operations';
import { buildBarcodeLookupCandidates } from '@/src/features/shared/products/barcode-lookup';

const featureDirectory = dirname(fileURLToPath(import.meta.url));
const srcDirectory = resolve(featureDirectory, '../../../..');

function readSource(relativePath: string): string {
  return readFileSync(resolve(srcDirectory, relativePath), 'utf8');
}

function bindValues(params: unknown): never[] {
  return (Array.isArray(params) ? params : params == null ? [] : [params]) as never[];
}

function createDatabase(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, params: unknown = []) => {
      const result = sqlite.prepare(sql).run(...bindValues(params));
      return {
        lastInsertRowId: Number(result.lastInsertRowid),
        changes: Number(result.changes),
      };
    },
    getFirstAsync: async (sql: string, params: unknown = []) =>
      (sqlite.prepare(sql).get(...bindValues(params)) ?? null) as never,
    getAllAsync: async (sql: string, params: unknown = []) =>
      sqlite.prepare(sql).all(...bindValues(params)) as never,
  } as unknown as SQLiteDatabase;
}

function getOperationalCounts(sqlite: DatabaseSync) {
  const countRows = (table: string) =>
    Number(
      (sqlite.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get() as {
        total: number;
      }).total,
    );

  return {
    products: countRows('catalog_products'),
    rupture: countRows('rupture_entries'),
    balance: countRows('balance_entries'),
    exchange: countRows('exchange_entries'),
    consumption: countRows('consumption_entries'),
    production: countRows('production_entries'),
    outbox: countRows('sync_outbox_events'),
  };
}

test('a gravação em lote respeita o limite de parâmetros e substitui o catálogo por loja', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const database = createDatabase(sqlite);
    sqlite.exec('CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);');
    await migration007CreateRuptureFoundation.up(database);
    await migration010CreateExchangeFoundation.up(database);
    await migration016AddCatalogProductQuantityScale.up(database);
    await migration034AddCatalogProductTemperature.up(database);
    await migration036CreateCatalogProductBarcodes.up(database);
    sqlite.exec('PRAGMA foreign_keys = OFF;');

    const runAsync = database.runAsync;
    let statements = 0;
    const executor: DatabaseExecutor = {
      execAsync: database.execAsync,
      getFirstAsync: database.getFirstAsync,
      getAllAsync: database.getAllAsync,
      runAsync: async (sql: string, ...bindings: unknown[]) => {
        const values = bindValues(bindings.length === 1 ? bindings[0] : bindings);
        assert.ok(values.length <= 999);
        statements++;
        return runAsync(sql, values);
      },
    };

    const syncedAt = '2026-11-12T12:00:00.000Z';
    const nextSync = '2026-11-12T13:00:00.000Z';
    const products = Array.from({ length: 1001 }, (_, index) => ({
      id: index + 1,
      storeId: 7,
      barcode: String(20000 + index),
      barcodes: [String(20000 + index), String(30000 + index)],
      description: 'Produto ' + (index + 1),
      activeStatus: true,
      decimalAllowed: true,
      temperature: -8,
      syncedAt,
      updatedAt: syncedAt,
    }));
    const duplicate = {
      ...products[0]!,
      barcodes: [' 40 000 ', '40000'],
    };

    await writeCatalogProductBatchInExecutor(executor, 8, [{
      ...products[0]!,
      storeId: 8,
    }]);
    await writeCatalogProductBatchInExecutor(executor, 7, [...products, duplicate]);
    assert.ok(statements < 50);
    assert.deepEqual(
      (await executor.getAllAsync<{ barcode: string }>(
        'SELECT barcode FROM catalog_product_barcodes WHERE store_id = 7 AND product_id = 1 ORDER BY barcode',
      )).map((row) => row.barcode),
      ['20000', '40000'],
    );

    const refreshed = products.slice(0, -1).map((product) => ({
      ...product,
      barcodes: [],
      syncedAt: nextSync,
      updatedAt: nextSync,
    }));
    await executor.runAsync(
      'INSERT INTO catalog_product_barcodes (store_id, product_id, barcode) VALUES (7, 9999, ?)',
      ['orphan-from-older-sync'],
    );
    await writeCatalogProductBatchInExecutor(executor, 7, refreshed);
    await deleteStaleCatalogProductsInExecutor(executor, 7, nextSync);

    const product = await executor.getFirstAsync<{ temperature: number; quantity_scale: number }>(
      'SELECT temperature, quantity_scale FROM catalog_products WHERE store_id = 7 AND id = 1',
    );
    assert.equal(product?.temperature, -8);
    assert.equal(product?.quantity_scale, 3);
    const remaining = await executor.getAllAsync<{ store_id: number; total: number }>(
      'SELECT store_id, count(*) AS total FROM catalog_products GROUP BY store_id ORDER BY store_id',
    );
    assert.deepEqual(remaining.map((row) => [row.store_id, row.total]), [[7, 1000], [8, 1]]);
    const aliases = await executor.getAllAsync<{ store_id: number; total: number }>(
      'SELECT store_id, count(*) AS total FROM catalog_product_barcodes GROUP BY store_id ORDER BY store_id',
    );
    assert.deepEqual(aliases.map((row) => [row.store_id, row.total]), [[7, 1000], [8, 2]]);

    await deleteCatalogProductsByIdsInExecutor(executor, 7, [1, 500, 1500]);
    const afterDelta = await executor.getAllAsync<{ store_id: number; total: number }>(
      'SELECT store_id, count(*) AS total FROM catalog_product_barcodes GROUP BY store_id ORDER BY store_id',
    );
    assert.deepEqual(afterDelta.map((row) => [row.store_id, row.total]), [[7, 998], [8, 2]]);
    assert.equal(
      await executor.getFirstAsync('SELECT id FROM catalog_products WHERE store_id = 7 AND id = 500'),
      null,
    );
  } finally {
    sqlite.close();
  }
});

test('os dois codigos localizam o produto 10818 sem multiplicar catalogo, coleta ou outbox', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      status TEXT NOT NULL
    );
    INSERT INTO auth_users (id) VALUES (1);
  `);
  const database = createDatabase(sqlite);
  const executor = database as unknown as DatabaseExecutor;

  await migration007CreateRuptureFoundation.up(database);
  await migration010CreateExchangeFoundation.up(database);
  await migration011CreateConsumptionFoundation.up(database);
  await migration012CreateProductionFoundation.up(database);
  await migration013CreateBalanceFoundation.up(database);
  await migration016AddCatalogProductQuantityScale.up(database);
  await migration034AddCatalogProductTemperature.up(database);
  await migration036CreateCatalogProductBarcodes.up(database);

  const syncedAt = '2026-08-12T12:00:00.000Z';
  const product = {
    id: 10818,
    storeId: 7,
    barcode: '7891203063311',
    barcodes: ['7891203063311', '7891203069702', '7891203069702'],
    description: 'Produto 10818',
    packageQuantity: 1,
    packagingTypeId: 2,
    packagingDescription: 'UN',
    shelfCode: 'A1',
    activeStatus: true,
    decimalAllowed: false,
    quantityScale: 0,
    salePrice: 10,
    stockQuantity: 5,
    exchangeQuantity: 0,
    averageCostWithTax: 8,
    grossWeight: 1,
    temperature: null,
    syncedAt,
    updatedAt: syncedAt,
  } as const;

  await executor.runAsync(
    `
      INSERT INTO catalog_products (
        id, store_id, barcode, description, package_quantity,
        packaging_type_id, packaging_description, shelf_code, active_status,
        decimal_allowed, quantity_scale, sale_price, stock_quantity,
        exchange_quantity, average_cost_with_tax, gross_weight, temperature,
        synced_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      product.id,
      product.storeId,
      product.barcode,
      product.description,
      product.packageQuantity,
      product.packagingTypeId,
      product.packagingDescription,
      product.shelfCode,
      1,
      0,
      product.quantityScale,
      product.salePrice,
      product.stockQuantity,
      product.exchangeQuantity,
      product.averageCostWithTax,
      product.grossWeight,
      product.temperature,
      product.syncedAt,
      product.updatedAt,
    ],
  );
  await replaceCatalogProductBarcodesInExecutor(executor, product.storeId, [product]);
  await replaceCatalogProductBarcodesInExecutor(executor, product.storeId, [{
    ...product,
    barcodes: [...product.barcodes].reverse(),
  }]);

  const lookups = new Map<string, CatalogProductRow>();
  for (const barcode of ['7891203063311', '7891203069702']) {
    const exactQuery = buildCatalogProductExactBarcodeQuery(7, barcode);
    const exactMatches = await executor.getAllAsync<CatalogProductRow>(
      exactQuery.sql,
      exactQuery.bindings,
    );
    assert.equal(exactMatches.length, 1);
    assert.equal(exactMatches[0]?.id, 10818);
    assert.equal(exactMatches[0]?.matched_barcode, barcode);
    lookups.set(barcode, exactMatches[0]!);

    const searchMatches = await searchCatalogProductsInExecutor(executor, {
      storeId: 7,
      query: barcode,
    });
    assert.deepEqual(searchMatches.map((item) => item.id), [10818]);
  }

  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM catalog_products').get() as { total: number }).total),
    1,
  );
  assert.equal(
    Number(
      (sqlite.prepare('SELECT COUNT(*) AS total FROM catalog_product_barcodes').get() as {
        total: number;
      }).total,
    ),
    2,
  );

  const aliasesQuery = buildCatalogProductBarcodesByProductIdsQuery(7, [10818, 10818]);
  assert.ok(aliasesQuery);
  const aliases = await executor.getAllAsync<CatalogProductBarcodeRow>(
    aliasesQuery.sql,
    aliasesQuery.bindings,
  );
  assert.deepEqual(
    aliases.map((item) => item.barcode),
    ['7891203063311', '7891203069702'],
  );

  await replaceCatalogProductBarcodesInExecutor(executor, product.storeId, [{
    ...product,
    barcodes: ['7891203063311'],
  }]);
  const removedAliasQuery = buildCatalogProductExactBarcodeQuery(7, '7891203069702');
  assert.deepEqual(
    await executor.getAllAsync<CatalogProductRow>(
      removedAliasQuery.sql,
      removedAliasQuery.bindings,
    ),
    [],
  );
  await replaceCatalogProductBarcodesInExecutor(executor, product.storeId, [product]);

  const storedBarcode = '70847033301';
  const cameraBarcode = '0070847033301';
  await replaceCatalogProductBarcodesInExecutor(executor, product.storeId, [{
    ...product,
    barcodes: [...product.barcodes, storedBarcode],
  }]);

  assert.deepEqual(buildBarcodeLookupCandidates(cameraBarcode), [
    cameraBarcode,
    storedBarcode,
  ]);
  assert.deepEqual(buildBarcodeLookupCandidates('0000'), ['0000', '0']);
  assert.deepEqual(buildBarcodeLookupCandidates('7891203063311'), [
    '7891203063311',
  ]);
  assert.deepEqual(buildBarcodeLookupCandidates('00012345678901234567890'), [
    '00012345678901234567890',
    '12345678901234567890',
  ]);

  const operationalCountsBeforeLookup = getOperationalCounts(sqlite);

  const cameraMatches = await listCatalogProductsByBarcodeLookupInExecutor(
    executor,
    7,
    cameraBarcode,
  );
  assert.equal(cameraMatches.length, 1);
  assert.equal(cameraMatches[0]?.id, 10818);
  assert.equal(cameraMatches[0]?.matched_barcode, storedBarcode);
  assert.equal(cameraBarcode, '0070847033301');

  const manualPaddedMatches = await searchCatalogProductsInExecutor(executor, {
    storeId: 7,
    query: cameraBarcode,
  });
  assert.deepEqual(manualPaddedMatches.map((item) => item.id), [10818]);
  assert.equal(manualPaddedMatches[0]?.matched_barcode, cameraBarcode);

  const manualStoredMatches = await searchCatalogProductsInExecutor(executor, {
    storeId: 7,
    query: storedBarcode,
  });
  assert.deepEqual(manualStoredMatches.map((item) => item.id), [10818]);
  assert.equal(manualStoredMatches[0]?.matched_barcode, storedBarcode);

  for (const equivalentCode of [`0${storedBarcode}`, `000${storedBarcode}`]) {
    const scannerEquivalentMatches =
      await listCatalogProductsByBarcodeLookupInExecutor(
        executor,
        7,
        equivalentCode,
      );
    assert.deepEqual(scannerEquivalentMatches.map((item) => item.id), [10818]);

    const manualEquivalentMatches = await searchCatalogProductsInExecutor(executor, {
      storeId: 7,
      query: equivalentCode,
    });
    assert.deepEqual(manualEquivalentMatches.map((item) => item.id), [10818]);
    assert.equal(manualEquivalentMatches[0]?.matched_barcode, equivalentCode);
  }

  const unchangedBarcodeMatches = await searchCatalogProductsInExecutor(executor, {
    storeId: 7,
    query: '7891203063311',
  });
  assert.deepEqual(unchangedBarcodeMatches.map((item) => item.id), [10818]);
  assert.equal(unchangedBarcodeMatches[0]?.matched_barcode, '7891203063311');

  for (const alias of product.barcodes) {
    const paddedAlias = `0${alias}`;
    const aliasCandidates = buildBarcodeLookupCandidates(paddedAlias);
    assert.deepEqual(aliasCandidates, [paddedAlias, alias]);

    const paddedAliasMatches = await searchCatalogProductsInExecutor(executor, {
      storeId: 7,
      query: paddedAlias,
    });
    assert.deepEqual(paddedAliasMatches.map((item) => item.id), [10818]);
  }

  assert.equal(cameraMatches[0]?.id, manualPaddedMatches[0]?.id);
  assert.equal(cameraMatches[0]?.id, manualStoredMatches[0]?.id);
  assert.deepEqual(getOperationalCounts(sqlite), operationalCountsBeforeLookup);

  const firstProduct = lookups.get('7891203063311');
  assert.ok(firstProduct);

  sqlite
    .prepare(`
      INSERT INTO rupture_entries (
        event_id, user_id, store_id, shelf_code, product_id, barcode,
        product_description, created_at, updated_at
      ) VALUES (?, 1, 7, 'A1', ?, ?, 'Produto 10818', 'now', 'now')
    `)
    .run(
      'event-10818',
      firstProduct.id,
      firstProduct.matched_barcode ?? firstProduct.barcode,
    );
  sqlite
    .prepare(`
      INSERT INTO sync_outbox_events (event_id, status)
      VALUES ('event-10818', 'pending')
    `)
    .run();

  for (const barcode of ['7891203063311', '7891203069702']) {
    const matchedProduct = lookups.get(barcode);
    assert.ok(matchedProduct);
    const pending = sqlite
      .prepare(`
        SELECT re.event_id
        FROM rupture_entries re
        JOIN sync_outbox_events soe ON soe.event_id = re.event_id
        WHERE re.user_id = 1
          AND re.store_id = 7
          AND re.shelf_code = 'A1'
          AND re.product_id = ?
          AND soe.status <> 'success'
      `)
      .get(matchedProduct.id) as { event_id: string } | undefined;
    assert.equal(pending?.event_id, 'event-10818');
  }
  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM rupture_entries').get() as { total: number }).total),
    1,
  );
  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as { total: number }).total),
    1,
  );

  const collectedAliases = ['7891203063311', '7891203069702'] as const;
  for (const [index, barcode] of collectedAliases.entries()) {
    const matchedProduct = lookups.get(barcode);
    assert.ok(matchedProduct);
    const suffix = index === 0 ? 'primary' : 'alias';

    sqlite.prepare(`
      INSERT INTO balance_entries (
        event_id, user_id, store_id, balance_id, balance_description,
        stock_label, product_id, barcode, product_description, movement_type,
        quantity_input, package_count, total_quantity, created_at, updated_at
      ) VALUES (?, 1, 7, 10, 'Balanço', 'ESTOQUE', ?, ?, 'Produto 10818',
        'add', 1, 1, ?, ?, ?)
    `).run(`balance-${suffix}`, matchedProduct.id, barcode, index + 2, `now-${index}`, `now-${index}`);
    sqlite.prepare(`
      INSERT INTO exchange_entries (
        event_id, user_id, store_id, reason_id, reason_description,
        product_id, barcode, product_description, movement_type,
        quantity_input, package_count, total_quantity, created_at, updated_at
      ) VALUES (?, 1, 7, 20, 'Motivo', ?, ?, 'Produto 10818',
        'add', 1, 1, ?, ?, ?)
    `).run(`exchange-${suffix}`, matchedProduct.id, barcode, index + 2, `now-${index}`, `now-${index}`);
    sqlite.prepare(`
      INSERT INTO consumption_entries (
        event_id, user_id, store_id, reason_id, reason_description,
        product_id, barcode, product_description, movement_type,
        quantity_input, package_count, total_quantity, created_at, updated_at
      ) VALUES (?, 1, 7, 30, 'Motivo', ?, ?, 'Produto 10818',
        'add', 1, 1, ?, ?, ?)
    `).run(`consumption-${suffix}`, matchedProduct.id, barcode, index + 2, `now-${index}`, `now-${index}`);
    sqlite.prepare(`
      INSERT INTO production_entries (
        event_id, user_id, store_id, recipe_id, recipe_description,
        product_id, product_description, quantity_input, created_at, updated_at
      ) VALUES (?, 1, 7, 40, 'Receita', ?, 'Produto 10818', ?, ?, ?)
    `).run(`production-${suffix}`, matchedProduct.id, index + 2, `now-${index}`, `now-${index}`);

    for (const eventType of ['balance', 'exchange', 'consumption', 'production']) {
      sqlite
        .prepare('INSERT INTO sync_outbox_events (event_id, status) VALUES (?, ?)')
        .run(`${eventType}-${suffix}`, 'pending');
    }
  }

  for (const table of ['balance_entries', 'exchange_entries', 'consumption_entries']) {
    const totals = sqlite.prepare(`
      SELECT COUNT(*) AS entries,
             COUNT(DISTINCT product_id) AS products,
             COUNT(DISTINCT barcode) AS collected_barcodes,
             SUM(total_quantity) AS total_quantity
      FROM ${table}
    `).get() as {
      entries: number;
      products: number;
      collected_barcodes: number;
      total_quantity: number;
    };
    assert.deepEqual(
      {
        entries: Number(totals.entries),
        products: Number(totals.products),
        collectedBarcodes: Number(totals.collected_barcodes),
        totalQuantity: Number(totals.total_quantity),
      },
      { entries: 2, products: 1, collectedBarcodes: 2, totalQuantity: 5 },
    );
  }

  const productionTotals = sqlite.prepare(`
    SELECT COUNT(*) AS entries,
           COUNT(DISTINCT product_id) AS products,
           SUM(quantity_input) AS quantity_input
    FROM production_entries
  `).get() as { entries: number; products: number; quantity_input: number };
  assert.deepEqual(
    {
      entries: Number(productionTotals.entries),
      products: Number(productionTotals.products),
      quantityInput: Number(productionTotals.quantity_input),
    },
    { entries: 2, products: 1, quantityInput: 5 },
  );
  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as { total: number }).total),
    9,
  );
  sqlite.close();
});

test('todas as rotinas implementadas usam o resolvedor compartilhado e preservam o codigo lido', () => {
  const scannerWrappers = [
    'features/balanco/components/balanco-barcode-scanner-screen.tsx',
    'features/rupture/components/rupture-barcode-scanner-screen.tsx',
    'features/troca/components/troca-barcode-scanner-screen.tsx',
    'features/consumo/components/consumo-barcode-scanner-screen.tsx',
    'features/nota-fiscal-entrada/components/nota-fiscal-entrada-barcode-scanner-screen.tsx',
    'features/nota-fiscal-saida/components/nota-fiscal-saida-barcode-scanner-screen.tsx',
  ];
  const collectionScreens = [
    'features/balanco/components/balanco-collect-screen.tsx',
    'features/rupture/components/rupture-collect-screen.tsx',
    'features/troca/components/troca-collect-screen.tsx',
    'features/consumo/components/consumo-collect-screen.tsx',
    'features/nota-fiscal-entrada/components/nota-fiscal-entrada-collect-screen.tsx',
    'features/nota-fiscal-saida/components/nota-fiscal-saida-collect-screen.tsx',
  ];

  for (const relativePath of scannerWrappers) {
    assert.match(readSource(relativePath), /<ProductBarcodeScannerScreen/);
  }

  const sharedScanner = readSource(
    'features/shared/products/components/product-barcode-scanner-screen.tsx',
  );
  assert.match(sharedScanner, /lookupLocalCatalogProductByScannedCode\(/);
  assert.match(sharedScanner, /scannedCode:\s*result\.data/);
  assert.match(sharedScanner, /scannedCode:\s*lookup\.scannedCode/);

  const productCatalogDatabase = readSource(
    'features/shared/products/data/product-catalog-db.ts',
  );
  assert.match(productCatalogDatabase, /listCatalogProductsByBarcodeLookup\(/);

  const barcodeLookup = readSource('features/shared/products/barcode-lookup.ts');
  assert.doesNotMatch(barcodeLookup, /\b(?:Number|parseInt|parseFloat)\s*\(/);

  const catalogSearch = readSource(
    'database/repositories/catalog-product-barcodes.operations.ts',
  );
  assert.match(catalogSearch, /buildBarcodeLookupCandidates\(barcode\)/);
  assert.match(catalogSearch, /searchCatalogProductsInExecutor\(/);

  for (const relativePath of collectionScreens) {
    const source = readSource(relativePath);
    assert.match(source, /ProductLookup(?:Field|Input)/);
    assert.match(
      source,
      /barcode:\s*(?:selection|resolvedSelection)\.scannedCode\.trim\(\)\s*\|\|\s*product\.barcode/,
    );
  }

  const ruptureRepository = readSource('database/repositories/rupture.repository.ts');
  assert.match(ruptureRepository, /re\.product_id = \?/);
  assert.match(ruptureRepository, /soe\.status != 'success'/);

  const identityProducers = [
    'features/balanco/data/balanco-db.ts',
    'features/rupture/data/rupture-db.ts',
    'features/troca/data/troca-db.ts',
    'features/consumo/data/consumo-db.ts',
    'features/producao/data/producao-db.ts',
    'features/nota-fiscal-entrada/data/nota-fiscal-entrada-db.ts',
    'features/nota-fiscal-saida/data/nota-fiscal-saida-db.ts',
  ];
  for (const relativePath of identityProducers) {
    assert.match(readSource(relativePath), /productId:\s*input\.product\.id/);
  }

  const catalogSync = readSource(
    'features/shared/products/services/product-catalog-sync.ts',
  );
  const catalogRepository = readSource(
    'database/repositories/catalog-products.repository.ts',
  );
  assert.match(catalogSync, /barcodes:\s*item\.barcodes/);
  assert.match(catalogRepository, /writeCatalogProductBatchInExecutor\(/);
});

test('producao pesquisa pelos aliases sem alterar a identidade da selecao ou do evento', () => {
  const productionDatabase = readSource('features/producao/data/producao-db.ts');
  const productionModal = readSource(
    'features/producao/components/producao-recipe-modal.tsx',
  );

  assert.match(productionDatabase, /listCatalogProductBarcodesByProductIds\(/);
  assert.match(productionDatabase, /barcodesByProductId\.get\(output\.productId\)/);
  assert.match(productionModal, /selection\.barcodes\.join\(["'] ["']\)/);
  assert.match(
    productionModal,
    /searchQueryCandidates=\{buildBarcodeLookupCandidates\}/,
  );
  const selectSource = readSource('components/ui/Select.tsx');
  assert.match(selectSource, /searchQueryCandidates\?\.\(searchQuery\)/);
  assert.match(selectSource, /normalizedQueryCandidates\.some\(/);
  assert.match(productionDatabase, /productId: input\.product\.id/);
  assert.doesNotMatch(productionDatabase, /payload\s*=\s*\{[^}]*barcodes?/s);
});
