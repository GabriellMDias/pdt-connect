import * as Crypto from 'expo-crypto';
import { runInTransaction, runSerializedDatabaseWrite } from '@/src/database/client';
import { ENV } from '@/src/config/env';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import type { SyncFailureClass, SyncOutboxEventStatus } from '@/src/database/types';
import type {
  CreateNotaFiscalSaidaConferenceInput,
  CreateNotaFiscalSaidaItemInput,
  LocalNotaFiscalSaidaConference,
  LocalNotaFiscalSaidaItem,
  UpdateNotaFiscalSaidaItemInput,
} from '@/src/features/nota-fiscal-saida/types';
import { isKgPackagingDescription } from '@/src/features/nota-fiscal-saida/calculation';
import {
  prepareNotaFiscalSaidaOutboxEventsInTransaction,
  type PrepareNotaFiscalSaidaOutboxResult,
} from '@/src/features/nota-fiscal-saida/data/nota-fiscal-saida-outbox';
import { isValidInvoicePassword } from '@/src/features/nota-fiscal-saida/utils';
import {
  buildSyncPayloadHash,
  ensureSyncDeviceId,
} from '@/src/features/mobile-sync/services/mobile-sync-service';

type NotaFiscalSaidaConferenceRow = {
  id: string;
  user_id: number;
  store_id: number;
  invoice_password: string;
  current_event_id: string;
  transmission_status: string;
  outbox_status: SyncOutboxEventStatus | null;
  failure_class: SyncFailureClass | null;
  server_ack_status: string | null;
  last_error_message: string | null;
  item_count: number;
  pending_item_count: number;
  created_at: string;
  updated_at: string;
};

function resolveConferenceSyncStatus(
  row: NotaFiscalSaidaConferenceRow,
): LocalNotaFiscalSaidaConference['syncStatus'] {
  if (row.outbox_status === 'success' || row.transmission_status === 'sent') {
    return 'sent';
  }

  if (
    row.outbox_status === 'pending' ||
    row.outbox_status === 'sending' ||
    row.transmission_status === 'sending'
  ) {
    return 'sending';
  }

  if (row.outbox_status === 'failed' || row.transmission_status === 'failed') {
    return row.failure_class === 'permanent' || row.server_ack_status === 'permanent_error'
      ? 'error_permanent'
      : 'error_temporary';
  }

  return 'pending';
}

type NotaFiscalSaidaItemRow = {
  local_id: number;
  id: string;
  conference_id: string;
  user_id: number;
  store_id: number;
  product_id: number;
  barcode: string | null;
  product_description: string;
  packaging_description: string | null;
  movement_type: 'add' | 'remove';
  quantity_input: number;
  package_count: number;
  total_quantity: number;
  box_quantity: number;
  box_weight: number;
  stock_quantity: number | null;
  sale_price: number | null;
  average_cost_with_tax: number | null;
  transmission_event_id: string | null;
  created_at: string;
  updated_at: string;
};

function mapConference(row: NotaFiscalSaidaConferenceRow): LocalNotaFiscalSaidaConference {
  const transmissionStatus = ['pending', 'sending', 'sent', 'failed'].includes(
    row.transmission_status,
  )
    ? (row.transmission_status as LocalNotaFiscalSaidaConference['transmissionStatus'])
    : 'pending';

  return {
    id: row.id,
    userId: row.user_id,
    storeId: row.store_id,
    invoicePassword: row.invoice_password,
    currentEventId: row.current_event_id,
    transmissionStatus,
    syncStatus: resolveConferenceSyncStatus(row),
    serverAckStatus: row.server_ack_status,
    lastErrorMessage: row.last_error_message,
    itemCount: Number(row.item_count),
    pendingItemCount: Number(row.pending_item_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItem(row: NotaFiscalSaidaItemRow): LocalNotaFiscalSaidaItem {
  return {
    localId: row.local_id,
    id: row.id,
    conferenceId: row.conference_id,
    userId: row.user_id,
    storeId: row.store_id,
    productId: row.product_id,
    barcode: row.barcode,
    productDescription: row.product_description,
    packagingDescription: row.packaging_description,
    movementType: row.movement_type,
    quantityInput: row.quantity_input,
    packageCount: row.package_count,
    totalQuantity: row.total_quantity,
    boxQuantity: row.box_quantity,
    boxWeight: row.box_weight,
    stockQuantity: row.stock_quantity,
    salePrice: row.sale_price,
    averageCostWithTax: row.average_cost_with_tax,
    transmissionEventId: row.transmission_event_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateNotaFiscalSaidaItemInput(input: CreateNotaFiscalSaidaItemInput): void {
  const hasUnexpectedBoxValues =
    !isKgPackagingDescription(input.product.packagingDescription) &&
    (input.boxQuantity !== 0 || input.boxWeight !== 0);

  if (
    !Number.isFinite(input.quantityInput) ||
    input.quantityInput <= 0 ||
    !Number.isFinite(input.packageCount) ||
    input.packageCount <= 0 ||
    !Number.isFinite(input.totalQuantity) ||
    input.totalQuantity < 0 ||
    input.boxQuantity < 0 ||
    !Number.isInteger(input.boxQuantity) ||
    !Number.isFinite(input.boxWeight) ||
    input.boxWeight < 0 ||
    hasUnexpectedBoxValues
  ) {
    throw new Error('Informe quantidade e embalagem válidas antes de salvar o item.');
  }
}

export async function createLocalNotaFiscalSaidaConference(
  input: CreateNotaFiscalSaidaConferenceInput,
): Promise<LocalNotaFiscalSaidaConference> {
  if (!isValidInvoicePassword(input.invoicePassword)) {
    throw new Error('A senha da Nota Fiscal deve conter somente dígitos.');
  }

  const db = await getReadyDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  await runSerializedDatabaseWrite(db, async (executor) => {
    await executor.runAsync(
      `
        INSERT INTO outgoing_invoice_conferences (
          id,
          user_id,
          store_id,
          invoice_password,
          current_event_id,
          transmission_status,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `,
      [id, input.userId, input.storeId, input.invoicePassword, id, now, now],
    );
  });

  return {
    id,
    userId: input.userId,
    storeId: input.storeId,
    invoicePassword: input.invoicePassword,
    currentEventId: id,
    transmissionStatus: 'pending',
    syncStatus: 'pending',
    serverAckStatus: null,
    lastErrorMessage: null,
    itemCount: 0,
    pendingItemCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listLocalNotaFiscalSaidaConferences(payload: {
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalSaidaConference[]> {
  const db = await getReadyDatabase();
  const rows = await db.getAllAsync<NotaFiscalSaidaConferenceRow>(
    `
      SELECT
        conference.id,
        conference.user_id,
        conference.store_id,
        conference.invoice_password,
        conference.current_event_id,
        conference.transmission_status,
        outbox.status AS outbox_status,
        outbox.failure_class,
        outbox.server_ack_status,
        outbox.last_error_message,
        (
          SELECT COUNT(*)
          FROM outgoing_invoice_items AS item
          WHERE item.conference_id = conference.id
        ) AS item_count,
        (
          SELECT COUNT(*)
          FROM outgoing_invoice_items AS item
          WHERE item.conference_id = conference.id
            AND item.transmission_event_id IS NULL
        ) AS pending_item_count,
        conference.created_at,
        conference.updated_at
      FROM outgoing_invoice_conferences AS conference
      LEFT JOIN sync_outbox_events AS outbox
        ON outbox.event_id = conference.current_event_id
        AND outbox.event_type = 'outgoing_invoice.conference.submitted'
      WHERE conference.user_id = ?
        AND conference.store_id = ?
      ORDER BY conference.updated_at DESC, conference.created_at DESC, conference.id DESC
    `,
    [payload.userId, payload.storeId],
  );

  return rows.map(mapConference);
}

export async function getLocalNotaFiscalSaidaConference(payload: {
  id: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalSaidaConference | null> {
  const db = await getReadyDatabase();
  const row = await db.getFirstAsync<NotaFiscalSaidaConferenceRow>(
    `
      SELECT
        conference.id,
        conference.user_id,
        conference.store_id,
        conference.invoice_password,
        conference.current_event_id,
        conference.transmission_status,
        outbox.status AS outbox_status,
        outbox.failure_class,
        outbox.server_ack_status,
        outbox.last_error_message,
        (
          SELECT COUNT(*)
          FROM outgoing_invoice_items AS item
          WHERE item.conference_id = conference.id
        ) AS item_count,
        (
          SELECT COUNT(*)
          FROM outgoing_invoice_items AS item
          WHERE item.conference_id = conference.id
            AND item.transmission_event_id IS NULL
        ) AS pending_item_count,
        conference.created_at,
        conference.updated_at
      FROM outgoing_invoice_conferences AS conference
      LEFT JOIN sync_outbox_events AS outbox
        ON outbox.event_id = conference.current_event_id
        AND outbox.event_type = 'outgoing_invoice.conference.submitted'
      WHERE conference.id = ?
        AND conference.user_id = ?
        AND conference.store_id = ?
      LIMIT 1
    `,
    [payload.id, payload.userId, payload.storeId],
  );

  return row ? mapConference(row) : null;
}

export async function prepareLocalNotaFiscalSaidaTransmission(payload: {
  userId: number;
  storeId: number;
  conferenceId?: string | null;
}): Promise<PrepareNotaFiscalSaidaOutboxResult> {
  const appVersion = ENV.APP_VERSION_NAME.trim();
  if (!appVersion) {
    throw new Error('Não foi possível identificar a versão do aplicativo.');
  }

  const [db, deviceId] = await Promise.all([
    getReadyDatabase(),
    ensureSyncDeviceId(),
  ]);
  const now = new Date().toISOString();

  return runInTransaction(db, (transaction) =>
    prepareNotaFiscalSaidaOutboxEventsInTransaction(transaction, {
      userId: payload.userId,
      storeId: payload.storeId,
      deviceId,
      appVersion,
      now,
      conferenceId: payload.conferenceId ?? null,
      buildPayloadHash: buildSyncPayloadHash,
    }),
  );
}

export async function createLocalNotaFiscalSaidaItem(
  input: CreateNotaFiscalSaidaItemInput,
): Promise<LocalNotaFiscalSaidaItem> {
  validateNotaFiscalSaidaItemInput(input);

  const db = await getReadyDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  let localId = 0;

  await runInTransaction(db, async (executor) => {
    const conference = await executor.getFirstAsync<{
      transmission_status: LocalNotaFiscalSaidaConference['transmissionStatus'];
      current_event_id: string;
    }>(
      `
        SELECT transmission_status, current_event_id
        FROM outgoing_invoice_conferences
        WHERE id = ?
          AND user_id = ?
          AND store_id = ?
        LIMIT 1
      `,
      [input.conferenceId, input.userId, input.storeId],
    );
    if (!conference) {
      throw new Error('A conferência de NF Saída não está disponível para coleta.');
    }

    const nextEventId =
      conference.transmission_status === 'pending'
        ? conference.current_event_id
        : Crypto.randomUUID();
    const conferenceUpdate = await executor.runAsync(
      `
        UPDATE outgoing_invoice_conferences
        SET
          current_event_id = ?,
          transmission_status = 'pending',
          updated_at = ?
        WHERE id = ?
          AND user_id = ?
          AND store_id = ?
      `,
      [nextEventId, now, input.conferenceId, input.userId, input.storeId],
    );

    if (conferenceUpdate.changes !== 1) {
      throw new Error('A conferência de NF Saída não está disponível para coleta.');
    }

    const result = await executor.runAsync(
      `
        INSERT INTO outgoing_invoice_items (
          id,
          conference_id,
          user_id,
          store_id,
          product_id,
          barcode,
          product_description,
          packaging_description,
          movement_type,
          quantity_input,
          package_count,
          total_quantity,
          box_quantity,
          box_weight,
          stock_quantity,
          sale_price,
          average_cost_with_tax,
          transmission_event_id,
          created_at,
          updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
      `,
      [
        id,
        input.conferenceId,
        input.userId,
        input.storeId,
        input.product.id,
        input.product.barcode ?? null,
        input.product.description,
        input.product.packagingDescription ?? null,
        input.movementType,
        input.quantityInput,
        input.packageCount,
        input.totalQuantity,
        input.boxQuantity,
        input.boxWeight,
        input.product.stockQuantity ?? null,
        input.product.salePrice ?? null,
        input.product.averageCostWithTax ?? null,
        now,
        now,
      ],
    );
    localId = result.lastInsertRowId;
  });

  return {
    localId,
    id,
    conferenceId: input.conferenceId,
    userId: input.userId,
    storeId: input.storeId,
    productId: input.product.id,
    barcode: input.product.barcode ?? null,
    productDescription: input.product.description,
    packagingDescription: input.product.packagingDescription ?? null,
    movementType: input.movementType,
    quantityInput: input.quantityInput,
    packageCount: input.packageCount,
    totalQuantity: input.totalQuantity,
    boxQuantity: input.boxQuantity,
    boxWeight: input.boxWeight,
    stockQuantity: input.product.stockQuantity ?? null,
    salePrice: input.product.salePrice ?? null,
    averageCostWithTax: input.product.averageCostWithTax ?? null,
    transmissionEventId: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function listLocalNotaFiscalSaidaItems(payload: {
  conferenceId: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalSaidaItem[]> {
  const db = await getReadyDatabase();
  const rows = await db.getAllAsync<NotaFiscalSaidaItemRow>(
    `
      SELECT *
      FROM outgoing_invoice_items
      WHERE conference_id = ?
        AND user_id = ?
        AND store_id = ?
      ORDER BY created_at DESC, local_id DESC
    `,
    [payload.conferenceId, payload.userId, payload.storeId],
  );

  return rows.map(mapItem);
}

export async function getLocalNotaFiscalSaidaItem(payload: {
  id: string;
  conferenceId: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalSaidaItem | null> {
  const db = await getReadyDatabase();
  const row = await db.getFirstAsync<NotaFiscalSaidaItemRow>(
    `
      SELECT *
      FROM outgoing_invoice_items
      WHERE id = ?
        AND conference_id = ?
        AND user_id = ?
        AND store_id = ?
      LIMIT 1
    `,
    [payload.id, payload.conferenceId, payload.userId, payload.storeId],
  );

  return row ? mapItem(row) : null;
}

export async function updateLocalNotaFiscalSaidaItem(
  input: UpdateNotaFiscalSaidaItemInput,
): Promise<LocalNotaFiscalSaidaItem> {
  validateNotaFiscalSaidaItemInput(input);

  const db = await getReadyDatabase();
  const now = new Date().toISOString();

  const existingItem = await runInTransaction(db, async (executor) => {
    const existingRow = await executor.getFirstAsync<NotaFiscalSaidaItemRow>(
      `
        SELECT *
        FROM outgoing_invoice_items
        WHERE id = ?
          AND conference_id = ?
          AND user_id = ?
          AND store_id = ?
        LIMIT 1
      `,
      [input.id, input.conferenceId, input.userId, input.storeId],
    );

    if (!existingRow) {
      throw new Error('O item da NF Saída não foi encontrado para edição.');
    }
    if (existingRow.transmission_event_id) {
      throw new Error('Um item já transmitido está disponível somente para consulta.');
    }

    const conferenceUpdate = await executor.runAsync(
      `
        UPDATE outgoing_invoice_conferences
        SET updated_at = ?
        WHERE id = ?
          AND user_id = ?
          AND store_id = ?
          AND transmission_status = 'pending'
      `,
      [now, input.conferenceId, input.userId, input.storeId],
    );

    if (conferenceUpdate.changes !== 1) {
      throw new Error('A conferência de NF Saída não está disponível para edição.');
    }

    const result = await executor.runAsync(
      `
        UPDATE outgoing_invoice_items
        SET
          product_id = ?,
          barcode = ?,
          product_description = ?,
          packaging_description = ?,
          movement_type = ?,
          quantity_input = ?,
          package_count = ?,
          total_quantity = ?,
          box_quantity = ?,
          box_weight = ?,
          stock_quantity = ?,
          sale_price = ?,
          average_cost_with_tax = ?,
          updated_at = ?
        WHERE id = ?
          AND conference_id = ?
          AND user_id = ?
          AND store_id = ?
          AND transmission_event_id IS NULL
      `,
      [
        input.product.id,
        input.product.barcode ?? null,
        input.product.description,
        input.product.packagingDescription ?? null,
        input.movementType,
        input.quantityInput,
        input.packageCount,
        input.totalQuantity,
        input.boxQuantity,
        input.boxWeight,
        input.product.stockQuantity ?? null,
        input.product.salePrice ?? null,
        input.product.averageCostWithTax ?? null,
        now,
        input.id,
        input.conferenceId,
        input.userId,
        input.storeId,
      ],
    );

    if (result.changes !== 1) {
      throw new Error('Não foi possível atualizar o item da NF Saída.');
    }

    return mapItem(existingRow);
  });

  return {
    ...existingItem,
    productId: input.product.id,
    barcode: input.product.barcode ?? null,
    productDescription: input.product.description,
    packagingDescription: input.product.packagingDescription ?? null,
    movementType: input.movementType,
    quantityInput: input.quantityInput,
    packageCount: input.packageCount,
    totalQuantity: input.totalQuantity,
    boxQuantity: input.boxQuantity,
    boxWeight: input.boxWeight,
    stockQuantity: input.product.stockQuantity ?? null,
    salePrice: input.product.salePrice ?? null,
    averageCostWithTax: input.product.averageCostWithTax ?? null,
    transmissionEventId: null,
    updatedAt: now,
  };
}

export async function deleteLocalNotaFiscalSaidaConference(payload: {
  id: string;
  userId: number;
  storeId: number;
}): Promise<void> {
  const db = await getReadyDatabase();

  await runInTransaction(db, async (executor) => {
    const result = await executor.runAsync(
      `
        DELETE FROM outgoing_invoice_conferences
        WHERE id = ?
          AND user_id = ?
          AND store_id = ?
      `,
      [payload.id, payload.userId, payload.storeId],
    );

    if (result.changes !== 1) {
      throw new Error('A NF Saída não foi encontrada para exclusão.');
    }
  });
}

export async function deleteLocalNotaFiscalSaidaItem(payload: {
  id: string;
  conferenceId: string;
  userId: number;
  storeId: number;
}): Promise<void> {
  const db = await getReadyDatabase();
  const now = new Date().toISOString();

  await runInTransaction(db, async (executor) => {
    const result = await executor.runAsync(
      `
        DELETE FROM outgoing_invoice_items
        WHERE id = ?
          AND conference_id = ?
          AND user_id = ?
          AND store_id = ?
      `,
      [payload.id, payload.conferenceId, payload.userId, payload.storeId],
    );

    if (result.changes !== 1) {
      throw new Error('O item da NF Saída não foi encontrado para exclusão.');
    }

    await executor.runAsync(
      `
        UPDATE outgoing_invoice_conferences
        SET updated_at = ?
        WHERE id = ?
          AND user_id = ?
          AND store_id = ?
      `,
      [now, payload.conferenceId, payload.userId, payload.storeId],
    );
  });
}
