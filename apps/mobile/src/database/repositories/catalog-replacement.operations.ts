import type { SQLiteBindValue } from 'expo-sqlite';
import type {
  BalanceHeaderUpsertInput,
  DatabaseExecutor,
  ProductionRecipeUpsertInput,
} from '@/src/database/types';

export async function insertCatalogRows(
  target: DatabaseExecutor,
  insert: string,
  columns: number,
  rows: readonly SQLiteBindValue[][],
): Promise<void> {
  // Use the conservative variable limit supported by older SQLite builds.
  const rowsPerStatement = Math.floor(999 / columns);
  const placeholders = '(' + Array(columns).fill('?').join(', ') + ')';
  for (let offset = 0; offset < rows.length; offset += rowsPerStatement) {
    const batch = rows.slice(offset, offset + rowsPerStatement);
    const values = batch.map(() => placeholders).join(', ');
    await target.runAsync(`${insert} VALUES ${values}`, batch.flat());
  }
}

export async function replaceProductionRecipesInExecutor(
  target: DatabaseExecutor,
  storeId: number,
  recipes: readonly ProductionRecipeUpsertInput[],
): Promise<void> {
  await target.runAsync('DELETE FROM production_recipe_inputs WHERE store_id = ?', [storeId]);
  await target.runAsync('DELETE FROM production_recipe_outputs WHERE store_id = ?', [storeId]);
  await target.runAsync('DELETE FROM production_recipes WHERE store_id = ?', [storeId]);

  await insertCatalogRows(
    target,
    `INSERT INTO production_recipes (id, store_id, description, active_status, synced_at, updated_at)`,
    6,
    recipes.map((recipe) => [
      recipe.id,
      recipe.storeId,
      recipe.description,
      recipe.activeStatus ? 1 : 0,
      recipe.syncedAt,
      recipe.updatedAt,
    ]),
  );
  await insertCatalogRows(
    target,
    `INSERT INTO production_recipe_outputs (
      recipe_output_id, recipe_id, store_id, product_id, yield_quantity, synced_at, updated_at
    )`,
    7,
    recipes.flatMap((recipe) => recipe.outputs.map((output) => [
      output.recipeOutputId,
      output.recipeId,
      output.storeId,
      output.productId,
      output.yieldQuantity,
      output.syncedAt,
      output.updatedAt,
    ])),
  );
  await insertCatalogRows(
    target,
    `INSERT INTO production_recipe_inputs (
      recipe_input_id, recipe_id, store_id, product_id, recipe_package_quantity,
      product_package_quantity, deduct_stock, conversion_factor, synced_at, updated_at
    )`,
    10,
    recipes.flatMap((recipe) => recipe.inputs.map((input) => [
      input.recipeInputId,
      input.recipeId,
      input.storeId,
      input.productId,
      input.recipePackageQuantity,
      input.productPackageQuantity,
      input.deductStock ? 1 : 0,
      input.conversionFactor,
      input.syncedAt,
      input.updatedAt,
    ])),
  );
}

export async function replaceBalanceHeadersInExecutor(
  target: DatabaseExecutor,
  storeId: number,
  headers: readonly BalanceHeaderUpsertInput[],
): Promise<void> {
  await target.runAsync('DELETE FROM balance_headers WHERE store_id = ?', [storeId]);
  await insertCatalogRows(
    target,
    `INSERT INTO balance_headers (
      id, store_id, description, stock_label, status_code, synced_at, updated_at
    )`,
    7,
    headers.map((header) => [
      header.id,
      header.storeId,
      header.description,
      header.stockLabel,
      header.statusCode,
      header.syncedAt,
      header.updatedAt,
    ]),
  );
}
