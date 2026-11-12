import * as Crypto from 'expo-crypto';
import { runInTransaction } from '@/src/database/client';
import { insertSyncOutboxEvent, listConsumptionReasons } from '@/src/database/repositories';
import { buildOperationalEntrySearch } from '@/src/database/repositories/operational-entry-search';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import { deleteOperationalHistoryInExecutor } from '@/src/database/repositories/operational-history-removal';
import { currentWriteOffMovementDate } from '@/src/features/shared/stock-write-off/movement-date';
import type { ConsumptionEntryListRow } from '@/src/database/types';
import { mapConsumptionEntry, mapConsumptionReason } from '@/src/features/consumo/data/consumo-db';
import type { CreateConsumoEntryInput, LocalConsumoEntry } from '@/src/features/consumo/types';
import { buildSyncPayloadHash, ensureSyncDeviceId } from '@/src/features/mobile-sync/services/mobile-sync-service';
import { STOCK_WRITE_OFFS, type StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';

type StockWriteOffKey = {
  userId: number;
  storeId: number;
  productId: number;
  reasonId: number;
  movementDate: string;
};

export type LocalStockWriteOffEntry = LocalConsumoEntry & {
  movementDate: string;
  observation: string;
};

type WriteOffListScope = { userId: number; storeId: number; search?: string | null };

function listScopeSql(routine: StockWriteOffRoutine) {
  return `
  FROM ${routine}_entries b
  JOIN sync_outbox_events o ON o.event_id = b.event_id
  WHERE b.user_id = ? AND b.store_id = ?
    AND (? IS NULL OR CAST(b.product_id AS TEXT) LIKE ? OR COALESCE(b.barcode, '') LIKE ?
      OR LOWER(b.product_description) LIKE ? OR LOWER(b.reason_description) LIKE ?
      OR b.movement_date LIKE ?)
  `;
}

function listParameters(scope: WriteOffListScope) {
  const search = buildOperationalEntrySearch(scope.search);
  return [scope.userId, scope.storeId, search.value, ...Array<string | null>(5).fill(search.pattern)];
}

export async function listLocalWriteOffReasons(routine: StockWriteOffRoutine) {
  return (await listConsumptionReasons(undefined, `${routine}_reasons`)).map(mapConsumptionReason);
}

export async function hasLocalWriteOffOperator(routine: StockWriteOffRoutine, storeId: number): Promise<boolean> {
  const db = await getReadyDatabase();
  const result = await db.getFirstAsync<{ allowed: number }>(`
    SELECT 1 AS allowed FROM user_permission_scopes
    WHERE permission_code IN (?, '*')
      AND (global_access = 1 OR use_store_permission = 0 OR store_id = ?)
    LIMIT 1
  `, [STOCK_WRITE_OFFS[routine].permission, storeId]);
  return result != null;
}

export async function listLocalWriteOffEntries(
  routine: StockWriteOffRoutine,
  scope: WriteOffListScope & { limit?: number; offset?: number },
): Promise<LocalStockWriteOffEntry[]> {
  const db = await getReadyDatabase();
  const rows = await db.getAllAsync<ConsumptionEntryListRow & {
    movement_date: string;
    observation: string;
  }>(`
    SELECT b.*, o.status AS outbox_status, o.failure_class, o.attempt_count,
      o.last_attempt_at, o.last_error_code, o.last_error_message, o.server_ack_status,
      o.server_receipt_id, o.server_processed_at
    ${listScopeSql(routine)}
    ORDER BY (o.status = 'success'), b.created_at DESC, b.local_id DESC
    LIMIT ? OFFSET ?
  `, [...listParameters(scope), scope.limit ?? 100, scope.offset ?? 0]);
  return rows.map((row) => ({
    ...mapConsumptionEntry(row),
    movementDate: row.movement_date,
    observation: row.observation,
  }));
}

export async function countLocalWriteOffEntries(routine: StockWriteOffRoutine, scope: WriteOffListScope): Promise<number> {
  const db = await getReadyDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total ${listScopeSql(routine)}`, listParameters(scope),
  );
  return row?.total ?? 0;
}

function pendingScopeSql(routine: StockWriteOffRoutine) {
  // Retries remain part of the balance even after their visible history was removed.
  return `
  FROM sync_outbox_events o
  WHERE o.user_id = ? AND o.store_id = ?
    AND o.event_type = '${STOCK_WRITE_OFFS[routine].eventType}'
    AND json_extract(o.payload_json, '$.productId') = ?
    AND json_extract(o.payload_json, '$.reasonId') = ?
    AND json_extract(o.payload_json, '$.movementDate') = ?
    AND o.status <> 'success' AND o.failure_class <> 'permanent'
  `;
}

export async function getPendingWriteOffBalance(routine: StockWriteOffRoutine, key: StockWriteOffKey): Promise<number> {
  const db = await getReadyDatabase();
  const row = await db.getFirstAsync<{ total: number }>(`
    SELECT COALESCE(SUM(
      CASE json_extract(o.payload_json, '$.movementType')
        WHEN 'add' THEN json_extract(o.payload_json, '$.totalQuantity')
        ELSE -json_extract(o.payload_json, '$.totalQuantity')
      END
    ), 0) AS total
    ${pendingScopeSql(routine)}
  `, [key.userId, key.storeId, key.productId, key.reasonId, key.movementDate]);
  return row?.total ?? 0;
}

export async function createLocalWriteOffEntry(
  routine: StockWriteOffRoutine,
  input: CreateConsumoEntryInput & { autoTransmit: boolean },
) {
  const { storeId, userId, reason, product, movementType, quantityInput, packageCount } = input;
  const { label, eventType, observation } = STOCK_WRITE_OFFS[routine];
  const capturedDate = new Date();
  const capturedAt = capturedDate.toISOString();
  const movementDate = currentWriteOffMovementDate(capturedDate);
  const totalQuantity = quantityInput * packageCount;
  if (!Number.isFinite(totalQuantity) || totalQuantity <= 0 || totalQuantity >= 1_000_000_000 ||
      !Number.isSafeInteger(packageCount) || packageCount <= 0) {
    throw new Error(`Informe quantidade e embalagem válidas para salvar a ${label}.`);
  }
  const eventId = Crypto.randomUUID();
  const deviceId = await ensureSyncDeviceId();
  const db = await getReadyDatabase();
  const aggregateKey = `${routine}:${storeId}:${product.id}:${movementDate}:${reason.id}`;

  await runInTransaction(db, async (transaction) => {
    const additions = movementType === 'remove'
      ? await transaction.getAllAsync<{ event_id: string }>(`
          SELECT o.event_id ${pendingScopeSql(routine)}
            AND json_extract(o.payload_json, '$.movementType') = 'add'
          ORDER BY o.created_at, o.event_id LIMIT 501
        `, [userId, storeId, product.id, reason.id, movementDate])
      : [];
    if (additions.length > 500) {
      throw new Error('Transmita as adições pendentes antes de registrar esta remoção.');
    }
    const dependsOnEventIds = additions.map((addition) => addition.event_id);
    const payload = {
      productId: product.id,
      productDescription: product.description,
      barcode: product.barcode ?? null,
      reasonId: reason.id,
      reasonDescription: reason.description,
      movementDate,
      movementType,
      quantityInput,
      packageCount,
      totalQuantity,
      observation,
      capturedAt,
      dependsOnEventIds,
      manualTransmission: !input.autoTransmit,
    };
    const event = {
      eventId, eventType, aggregateType: `${routine}_entry`, aggregateKey,
      storeId, userId, deviceId, schemaVersion: 1,
    };
    const payloadHash = await buildSyncPayloadHash({ ...event, payload });

    await transaction.runAsync(`
      INSERT INTO ${routine}_entries (
        event_id, user_id, store_id, reason_id, reason_description, product_id, barcode,
        product_description, movement_date, observation, movement_type, quantity_input,
        package_count, total_quantity, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      eventId, userId, storeId, reason.id, reason.description, product.id, product.barcode ?? null,
      product.description, movementDate, observation, movementType, quantityInput,
      packageCount, totalQuantity, capturedAt, capturedAt,
    ]);
    if (dependsOnEventIds.length > 0) {
      await transaction.runAsync(`
        INSERT INTO ${routine}_entry_dependencies (removal_event_id, addition_event_id)
        SELECT ?, value FROM json_each(?)
        WHERE value IN (SELECT event_id FROM ${routine}_entries)
      `, [eventId, JSON.stringify(dependsOnEventIds)]);
    }
    await insertSyncOutboxEvent({
      ...event, payloadJson: JSON.stringify(payload), payloadHash, status: 'pending',
      failureClass: 'none', createdAt: capturedAt, updatedAt: capturedAt,
    }, transaction);
  });
}

export async function removeLocalWriteOffEntry(routine: StockWriteOffRoutine, eventId: string): Promise<void> {
  const db = await getReadyDatabase();
  await runInTransaction(db, (transaction) =>
    deleteOperationalHistoryInExecutor(transaction, `${routine}_entries`, [eventId]),
  );
}
