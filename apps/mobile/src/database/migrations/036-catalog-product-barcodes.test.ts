import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration007CreateRuptureFoundation } from './007-rupture-foundation';
import { migration036CreateCatalogProductBarcodes } from './036-catalog-product-barcodes';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 036 cria aliases sem duplicar o produto e preserva o codigo legado', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const adapter = createAdapter(sqlite);
  await migration007CreateRuptureFoundation.up(adapter);

  sqlite.exec(`
    INSERT INTO catalog_products (
      id, store_id, barcode, description, active_status, synced_at, updated_at
    ) VALUES (
      10818, 7, '7891203063311', 'Produto com aliases', 1, 'now', 'now'
    );
  `);

  await migration036CreateCatalogProductBarcodes.up(adapter);
  await migration036CreateCatalogProductBarcodes.up(adapter);

  assert.equal(
    Number(
      (sqlite.prepare('SELECT COUNT(*) AS total FROM catalog_products').get() as {
        total: number;
      }).total,
    ),
    1,
  );
  assert.deepEqual(
    sqlite
      .prepare(`
        SELECT product_id, barcode
        FROM catalog_product_barcodes
        WHERE store_id = 7
        ORDER BY barcode
      `)
      .all()
      .map((row) => ({ ...row })),
    [{ product_id: 10818, barcode: '7891203063311' }],
  );

  sqlite.exec('DELETE FROM catalog_products WHERE store_id = 7 AND id = 10818;');
  assert.equal(
    Number(
      (sqlite.prepare('SELECT COUNT(*) AS total FROM catalog_product_barcodes').get() as {
        total: number;
      }).total,
    ),
    0,
  );
  sqlite.close();
});
