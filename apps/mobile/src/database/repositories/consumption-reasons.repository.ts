import { runInTransaction } from '@/src/database/client';
import type {
  ConsumptionReasonRow,
  ConsumptionReasonUpsertInput,
  DatabaseExecutor,
} from '@/src/database/types';
import { insertCatalogRows } from '@/src/database/repositories/catalog-replacement.operations';
import { getReadyDatabase } from '@/src/database/repositories/shared';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

type MovementReasonTable = 'consumption_reasons' | 'breakage_reasons' | 'loss_reasons';

export async function replaceConsumptionReasons(
  reasons: readonly ConsumptionReasonUpsertInput[],
  db?: DatabaseExecutor,
  table: MovementReasonTable = 'consumption_reasons',
): Promise<void> {
  const executor = await resolveExecutor(db);

  const persist = async (target: DatabaseExecutor = executor) => {
    await target.runAsync(`DELETE FROM ${table}`, []);

    await insertCatalogRows(
      target,
      `INSERT INTO ${table} (id, description, active_status, synced_at, updated_at)`,
      5,
      reasons.map((reason) => [
        reason.id,
        reason.description,
        reason.activeStatus ? 1 : 0,
        reason.syncedAt,
        reason.updatedAt,
      ]),
    );
  };

  if (db) {
    await persist();
    return;
  }

  await runInTransaction(executor, persist);
}

export async function listConsumptionReasons(
  db?: DatabaseExecutor,
  table: MovementReasonTable = 'consumption_reasons',
): Promise<ConsumptionReasonRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<ConsumptionReasonRow>(
    `
      SELECT *
      FROM ${table}
      WHERE active_status = 1
      ORDER BY description COLLATE NOCASE ASC, id ASC
    `,
    [],
  );
}

export async function getConsumptionReasonById(
  reasonId: number,
  db?: DatabaseExecutor,
  table: MovementReasonTable = 'consumption_reasons',
): Promise<ConsumptionReasonRow | null> {
  const executor = await resolveExecutor(db);
  return executor.getFirstAsync<ConsumptionReasonRow>(
    `
      SELECT *
      FROM ${table}
      WHERE id = ?
      LIMIT 1
    `,
    [reasonId],
  );
}
