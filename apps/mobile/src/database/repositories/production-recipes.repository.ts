import { runInTransaction } from '@/src/database/client';
import type {
  DatabaseExecutor,
  ProductionRecipeInputRow,
  ProductionRecipeOutputRow,
  ProductionRecipeRow,
  ProductionRecipeUpsertInput,
} from '@/src/database/types';
import { replaceProductionRecipesInExecutor } from '@/src/database/repositories/catalog-replacement.operations';
import { getReadyDatabase } from '@/src/database/repositories/shared';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

export async function replaceProductionRecipesForStore(
  storeId: number,
  recipes: readonly ProductionRecipeUpsertInput[],
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);

  const persist = (target: DatabaseExecutor = executor) =>
    replaceProductionRecipesInExecutor(target, storeId, recipes);

  if (db) {
    await persist();
    return;
  }

  await runInTransaction(executor, persist);
}

export async function listProductionRecipesByStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<ProductionRecipeRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<ProductionRecipeRow>(
    `
      SELECT *
      FROM production_recipes
      WHERE store_id = ?
        AND active_status = 1
      ORDER BY description COLLATE NOCASE ASC, id ASC
    `,
    [storeId],
  );
}

export async function listProductionRecipeOutputsByStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<ProductionRecipeOutputRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<ProductionRecipeOutputRow>(
    `
      SELECT *
      FROM production_recipe_outputs
      WHERE store_id = ?
      ORDER BY recipe_id ASC, product_id ASC, recipe_output_id ASC
    `,
    [storeId],
  );
}

export async function listProductionRecipeInputsByStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<ProductionRecipeInputRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<ProductionRecipeInputRow>(
    `
      SELECT *
      FROM production_recipe_inputs
      WHERE store_id = ?
      ORDER BY recipe_id ASC, product_id ASC, recipe_input_id ASC
    `,
    [storeId],
  );
}

export async function getProductionRecipeById(payload: {
  recipeId: number;
  storeId: number;
  db?: DatabaseExecutor;
}): Promise<ProductionRecipeRow | null> {
  const executor = await resolveExecutor(payload.db);
  return executor.getFirstAsync<ProductionRecipeRow>(
    `
      SELECT *
      FROM production_recipes
      WHERE id = ?
        AND store_id = ?
      LIMIT 1
    `,
    [payload.recipeId, payload.storeId],
  );
}

export async function hasProductionRecipeOutput(payload: {
  recipeId: number;
  storeId: number;
  productId: number;
  db?: DatabaseExecutor;
}): Promise<boolean> {
  const executor = await resolveExecutor(payload.db);
  const row = await executor.getFirstAsync<{ exists_flag: number }>(
    `
      SELECT 1 AS exists_flag
      FROM production_recipe_outputs
      WHERE recipe_id = ?
        AND store_id = ?
        AND product_id = ?
      LIMIT 1
    `,
    [payload.recipeId, payload.storeId, payload.productId],
  );

  return Number(row?.exists_flag ?? 0) === 1;
}
