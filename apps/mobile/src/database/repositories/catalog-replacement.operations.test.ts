import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration001CreateAppMeta } from '@/src/database/migrations/001-app-meta';
import { migration012CreateProductionFoundation } from '@/src/database/migrations/012-production-foundation';
import { migration013CreateBalanceFoundation } from '@/src/database/migrations/013-balance-foundation';
import {
  replaceBalanceHeadersInExecutor,
  replaceProductionRecipesInExecutor,
} from '@/src/database/repositories/catalog-replacement.operations';

test('substitui receitas com vínculos e cabeçalhos em lotes limitados por loja', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    let statements = 0;
    const executor = {
      execAsync: async (sql: string) => sqlite.exec(sql),
      runAsync: async (sql: string, bindings: SQLInputValue[]) => {
        assert.ok(bindings.length <= 999);
        statements++;
        const result = sqlite.prepare(sql).run(...bindings);
        return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
      },
    } as unknown as SQLiteDatabase;
    sqlite.exec('PRAGMA foreign_keys = ON; CREATE TABLE auth_users (id INTEGER PRIMARY KEY);');
    await migration001CreateAppMeta.up(executor);
    await migration012CreateProductionFoundation.up(executor);
    await migration013CreateBalanceFoundation.up(executor);

    const timestamp = { syncedAt: '2026-11-12T12:00:00.000Z', updatedAt: '2026-11-12T12:00:00.000Z' };
    const recipes = Array.from({ length: 250 }, (_, index) => {
      const id = index + 1;
      const relation = { recipeId: id, storeId: 7, productId: id + 500, ...timestamp };
      return {
        id, storeId: 7, description: 'Receita', activeStatus: true, ...timestamp,
        outputs: [{ recipeOutputId: id, yieldQuantity: null, ...relation }],
        inputs: [{
          recipeInputId: id, recipePackageQuantity: null, productPackageQuantity: 1,
          deductStock: false, conversionFactor: 0.5, ...relation,
        }],
      };
    });
    const headers = recipes.map(({ id }) => ({
      id, storeId: 7, description: 'Balanço', stockLabel: 'Loja', statusCode: 0, ...timestamp,
    }));

    await replaceProductionRecipesInExecutor(executor, 7, recipes);
    await replaceBalanceHeadersInExecutor(executor, 7, headers);
    assert.ok(statements <= 15);
    const output = sqlite.prepare('SELECT recipe_id, product_id, yield_quantity FROM production_recipe_outputs WHERE recipe_output_id = 250').get();
    assert.deepEqual({ ...output }, { recipe_id: 250, product_id: 750, yield_quantity: null });
    const input = sqlite.prepare('SELECT recipe_id, deduct_stock, conversion_factor FROM production_recipe_inputs WHERE recipe_input_id = 250').get();
    assert.deepEqual({ ...input }, { recipe_id: 250, deduct_stock: 0, conversion_factor: 0.5 });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM balance_headers WHERE store_id = 7').get()?.n, 250);
    assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);

    await replaceBalanceHeadersInExecutor(executor, 8, [{ ...headers[0]!, storeId: 8 }]);
    await replaceProductionRecipesInExecutor(executor, 7, []);
    await replaceBalanceHeadersInExecutor(executor, 7, []);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM production_recipe_inputs').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM production_recipe_outputs').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM production_recipes').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT store_id FROM balance_headers').get()?.store_id, 8);
  } finally {
    sqlite.close();
  }
});
