import { runInTransaction } from '@/src/database/client';
import type {
  BalanceHeaderRow,
  BalanceHeaderUpsertInput,
  DatabaseExecutor,
} from '@/src/database/types';
import { replaceBalanceHeadersInExecutor } from '@/src/database/repositories/catalog-replacement.operations';
import { getReadyDatabase } from '@/src/database/repositories/shared';

async function resolveExecutor(db?: DatabaseExecutor): Promise<DatabaseExecutor> {
  return db ?? (await getReadyDatabase());
}

export async function replaceBalanceHeadersForStore(
  storeId: number,
  headers: readonly BalanceHeaderUpsertInput[],
  db?: DatabaseExecutor,
): Promise<void> {
  const executor = await resolveExecutor(db);

  const persist = (target: DatabaseExecutor = executor) =>
    replaceBalanceHeadersInExecutor(target, storeId, headers);

  if (db) {
    await persist();
    return;
  }

  await runInTransaction(executor, persist);
}

export async function listBalanceHeadersByStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<BalanceHeaderRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<BalanceHeaderRow>(
    `
      SELECT *
      FROM balance_headers
      WHERE store_id = ?
      ORDER BY
        CASE
          WHEN status_code = 0 THEN 0
          ELSE 1
        END ASC,
        description COLLATE NOCASE ASC,
        id ASC
    `,
    [storeId],
  );
}

export async function listOpenBalanceHeadersByStore(
  storeId: number,
  db?: DatabaseExecutor,
): Promise<BalanceHeaderRow[]> {
  const executor = await resolveExecutor(db);
  return executor.getAllAsync<BalanceHeaderRow>(
    `
      SELECT *
      FROM balance_headers
      WHERE store_id = ?
        AND status_code = 0
      ORDER BY description COLLATE NOCASE ASC, id ASC
    `,
    [storeId],
  );
}

export async function getBalanceHeaderById(payload: {
  balanceId: number;
  storeId: number;
  db?: DatabaseExecutor;
}): Promise<BalanceHeaderRow | null> {
  const executor = await resolveExecutor(payload.db);
  return executor.getFirstAsync<BalanceHeaderRow>(
    `
      SELECT *
      FROM balance_headers
      WHERE id = ?
        AND store_id = ?
      LIMIT 1
    `,
    [payload.balanceId, payload.storeId],
  );
}
