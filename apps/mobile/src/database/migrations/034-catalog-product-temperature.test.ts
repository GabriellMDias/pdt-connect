import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration007CreateRuptureFoundation } from './007-rupture-foundation';
import { migration034AddCatalogProductTemperature } from './034-catalog-product-temperature';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 034 adiciona o limite opcional de temperatura ao catálogo local', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const adapter = createAdapter(sqlite);
  await migration007CreateRuptureFoundation.up(adapter);

  sqlite.exec(`
    INSERT INTO catalog_products (
      id, store_id, description, active_status, synced_at, updated_at
    ) VALUES (10, 7, 'Produto legado', 1, 'now', 'now');
  `);

  await migration034AddCatalogProductTemperature.up(adapter);
  await migration034AddCatalogProductTemperature.up(adapter);

  const columns = sqlite
    .prepare('PRAGMA table_info(catalog_products)')
    .all() as { name: string }[];
  assert.equal(
    columns.filter((column) => column.name === 'temperature').length,
    1,
  );
  assert.equal(
    (
      sqlite
        .prepare('SELECT temperature FROM catalog_products WHERE id = 10')
        .get() as { temperature: number | null }
    ).temperature,
    null,
  );

  sqlite
    .prepare('UPDATE catalog_products SET temperature = ? WHERE id = 10')
    .run(4.5);
  assert.equal(
    (
      sqlite
        .prepare('SELECT temperature FROM catalog_products WHERE id = 10')
        .get() as { temperature: number | null }
    ).temperature,
    4.5,
  );
  sqlite.close();
});
