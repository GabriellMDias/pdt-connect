import * as Crypto from 'expo-crypto';
import { ENV } from '@/src/config/env';
import { runInTransaction, runSerializedDatabaseWrite } from '@/src/database/client';
import { getReadyDatabase } from '@/src/database/repositories/shared';
import type { SyncFailureClass, SyncOutboxEventStatus } from '@/src/database/types';
import { isIncomingInvoiceKgPackaging } from '@/src/features/nota-fiscal-entrada/calculation';
import type {
  CreateNotaFiscalEntradaItemInput,
  LocalNotaFiscalEntradaConference,
  LocalNotaFiscalEntradaItem,
  LocalNotaFiscalEntradaItemValidity,
  UpdateNotaFiscalEntradaItemInput,
} from '@/src/features/nota-fiscal-entrada/types';
import { isValidIncomingInvoicePassword } from '@/src/features/nota-fiscal-entrada/utils';
import { isValidIncomingInvoiceValidityInput } from '@/src/features/nota-fiscal-entrada/validities';
import {
  prepareNotaFiscalEntradaOutboxEventsInTransaction,
  type PrepareNotaFiscalEntradaOutboxResult,
} from '@/src/features/nota-fiscal-entrada/data/nota-fiscal-entrada-outbox';
import {
  buildSyncPayloadHash,
  ensureSyncDeviceId,
} from '@/src/features/mobile-sync/services/mobile-sync-service';

type IncomingInvoiceConferenceRow = {
  id: string;
  user_id: number;
  store_id: number;
  invoice_password: string;
  pallet_quantity: number | null;
  local_status: string;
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

type IncomingInvoiceItemRow = {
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
  quantity: number;
  package_quantity: number;
  total_quantity: number;
  box_quantity: number;
  box_weight: number;
  stock_quantity: number | null;
  sale_price: number | null;
  average_cost_with_tax: number | null;
  temperature: number | null;
  transmission_event_id: string | null;
  created_at: string;
  updated_at: string;
};

function resolveConferenceSyncStatus(
  row: IncomingInvoiceConferenceRow,
): LocalNotaFiscalEntradaConference['syncStatus'] {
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

type IncomingInvoiceItemValidityRow = {
  id: string;
  conference_id: string;
  item_id: string;
  user_id: number;
  store_id: number;
  expiration_date: string;
  quantity: number;
  created_at: string;
  updated_at: string;
};

function mapConference(
  row: IncomingInvoiceConferenceRow,
): LocalNotaFiscalEntradaConference {
  return {
    id: row.id,
    userId: row.user_id,
    storeId: row.store_id,
    invoicePassword: row.invoice_password,
    palletQuantity: row.pallet_quantity == null ? null : Number(row.pallet_quantity),
    localStatus: 'draft',
    currentEventId: row.current_event_id,
    transmissionStatus: ['pending', 'sending', 'sent', 'failed'].includes(
      row.transmission_status,
    )
      ? (row.transmission_status as LocalNotaFiscalEntradaConference['transmissionStatus'])
      : 'pending',
    syncStatus: resolveConferenceSyncStatus(row),
    serverAckStatus: row.server_ack_status,
    lastErrorMessage: row.last_error_message,
    itemCount: Number(row.item_count),
    pendingItemCount: Number(row.pending_item_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapValidity(
  row: IncomingInvoiceItemValidityRow,
): LocalNotaFiscalEntradaItemValidity {
  return {
    id: row.id,
    conferenceId: row.conference_id,
    itemId: row.item_id,
    userId: row.user_id,
    storeId: row.store_id,
    expirationDate: row.expiration_date,
    quantity: Number(row.quantity),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItem(
  row: IncomingInvoiceItemRow,
  validities: LocalNotaFiscalEntradaItemValidity[] = [],
): LocalNotaFiscalEntradaItem {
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
    quantityInput: Number(row.quantity),
    packageCount: Number(row.package_quantity),
    totalQuantity: Number(row.total_quantity),
    boxQuantity: Number(row.box_quantity),
    boxWeight: Number(row.box_weight),
    stockQuantity: row.stock_quantity == null ? null : Number(row.stock_quantity),
    salePrice: row.sale_price == null ? null : Number(row.sale_price),
    averageCostWithTax:
      row.average_cost_with_tax == null ? null : Number(row.average_cost_with_tax),
    temperature: row.temperature == null ? null : Number(row.temperature),
    transmissionEventId: row.transmission_event_id,
    validities,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateNotaFiscalEntradaItemInput(
  input: CreateNotaFiscalEntradaItemInput,
): void {
  const hasUnexpectedBoxValues =
    !isIncomingInvoiceKgPackaging(input.product.packagingDescription) &&
    (input.boxQuantity !== 0 || input.boxWeight !== 0);

  if (
    !Number.isFinite(input.quantityInput) ||
    input.quantityInput <= 0 ||
    !Number.isFinite(input.packageCount) ||
    input.packageCount <= 0 ||
    !Number.isFinite(input.totalQuantity) ||
    input.totalQuantity < 0 ||
    !Number.isInteger(input.boxQuantity) ||
    input.boxQuantity < 0 ||
    !Number.isFinite(input.boxWeight) ||
    input.boxWeight < 0 ||
    (input.temperature !== null && !Number.isFinite(input.temperature)) ||
    input.validities.some(
      (validity) =>
        !isValidIncomingInvoiceValidityInput(validity, {
          allowDecimal: input.product.decimalAllowed,
          decimalScale: input.product.quantityScale,
        }),
    ) ||
    hasUnexpectedBoxValues
  ) {
    throw new Error('Informe quantidade e embalagem válidas antes de salvar o item.');
  }
}

const conferenceSelect = `
  SELECT
    conference.id,
    conference.user_id,
    conference.store_id,
    conference.invoice_password,
    conference.pallet_quantity,
    conference.local_status,
    conference.current_event_id,
    conference.transmission_status,
    outbox.status AS outbox_status,
    outbox.failure_class,
    outbox.server_ack_status,
    outbox.last_error_message,
    (
      SELECT COUNT(*)
      FROM incoming_invoice_items AS item
      WHERE item.conference_id = conference.id
    ) AS item_count,
    (
      SELECT COUNT(*)
      FROM incoming_invoice_items AS item
      WHERE item.conference_id = conference.id
        AND item.transmission_event_id IS NULL
    ) AS pending_item_count,
    conference.created_at,
    conference.updated_at
  FROM incoming_invoice_conferences AS conference
  LEFT JOIN sync_outbox_events AS outbox
    ON outbox.event_id = conference.current_event_id
    AND outbox.event_type = 'incoming_invoice.conference.submitted'
`;

export async function createLocalNotaFiscalEntradaConference(payload: {
  userId: number;
  storeId: number;
  invoicePassword: string;
  palletQuantity: number | null;
}): Promise<LocalNotaFiscalEntradaConference> {
  if (!isValidIncomingInvoicePassword(payload.invoicePassword)) {
    throw new Error('A senha da Nota Fiscal deve conter somente dígitos.');
  }
  if (
    payload.palletQuantity !== null &&
    (!Number.isSafeInteger(payload.palletQuantity) || payload.palletQuantity < 0)
  ) {
    throw new Error('A quantidade de paletes deve ser um inteiro não negativo.');
  }

  const db = await getReadyDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await runSerializedDatabaseWrite(db, (executor) =>
    executor.runAsync(
      `
        INSERT INTO incoming_invoice_conferences (
          id, user_id, store_id, invoice_password, pallet_quantity,
          local_status, current_event_id, transmission_status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'draft', ?, 'pending', ?, ?)
      `,
      [
        id,
        payload.userId,
        payload.storeId,
        payload.invoicePassword,
        payload.palletQuantity,
        id,
        now,
        now,
      ],
    ),
  );

  return {
    id,
    userId: payload.userId,
    storeId: payload.storeId,
    invoicePassword: payload.invoicePassword,
    palletQuantity: payload.palletQuantity,
    localStatus: 'draft',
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

export async function listLocalNotaFiscalEntradaConferences(payload: {
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalEntradaConference[]> {
  const db = await getReadyDatabase();
  const rows = await db.getAllAsync<IncomingInvoiceConferenceRow>(
    `
      ${conferenceSelect}
      WHERE conference.user_id = ? AND conference.store_id = ?
      ORDER BY conference.updated_at DESC, conference.created_at DESC, conference.id DESC
    `,
    [payload.userId, payload.storeId],
  );
  return rows.map(mapConference);
}

export async function getLocalNotaFiscalEntradaConference(payload: {
  id: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalEntradaConference | null> {
  const db = await getReadyDatabase();
  const row = await db.getFirstAsync<IncomingInvoiceConferenceRow>(
    `
      ${conferenceSelect}
      WHERE conference.id = ? AND conference.user_id = ? AND conference.store_id = ?
      LIMIT 1
    `,
    [payload.id, payload.userId, payload.storeId],
  );
  return row ? mapConference(row) : null;
}

export async function prepareLocalNotaFiscalEntradaTransmission(payload: {
  userId: number;
  storeId: number;
  conferenceId?: string | null;
}): Promise<PrepareNotaFiscalEntradaOutboxResult> {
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
    prepareNotaFiscalEntradaOutboxEventsInTransaction(transaction, {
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

export async function deleteLocalNotaFiscalEntradaConference(payload: {
  id: string;
  userId: number;
  storeId: number;
}): Promise<void> {
  const db = await getReadyDatabase();
  await runInTransaction(db, async (executor) => {
    const result = await executor.runAsync(
      `
        DELETE FROM incoming_invoice_conferences
        WHERE id = ? AND user_id = ? AND store_id = ?
      `,
      [payload.id, payload.userId, payload.storeId],
    );
    if (result.changes !== 1) {
      throw new Error('A NF Entrada não foi encontrada para exclusão.');
    }
  });
}

export async function listLocalNotaFiscalEntradaItems(payload: {
  conferenceId: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalEntradaItem[]> {
  const db = await getReadyDatabase();
  const [rows, validityRows] = await Promise.all([
    db.getAllAsync<IncomingInvoiceItemRow>(
      `
        SELECT *
        FROM incoming_invoice_items
        WHERE conference_id = ? AND user_id = ? AND store_id = ?
        ORDER BY created_at DESC, local_id DESC
      `,
      [payload.conferenceId, payload.userId, payload.storeId],
    ),
    db.getAllAsync<IncomingInvoiceItemValidityRow>(
      `
        SELECT *
        FROM incoming_invoice_item_validities
        WHERE conference_id = ? AND user_id = ? AND store_id = ?
        ORDER BY expiration_date, local_id
      `,
      [payload.conferenceId, payload.userId, payload.storeId],
    ),
  ]);
  const validitiesByItem = new Map<
    string,
    LocalNotaFiscalEntradaItemValidity[]
  >();
  for (const validityRow of validityRows) {
    const validity = mapValidity(validityRow);
    const itemValidities = validitiesByItem.get(validity.itemId) ?? [];
    itemValidities.push(validity);
    validitiesByItem.set(validity.itemId, itemValidities);
  }
  return rows.map((row) => mapItem(row, validitiesByItem.get(row.id) ?? []));
}

export async function getLocalNotaFiscalEntradaItem(payload: {
  id: string;
  conferenceId: string;
  userId: number;
  storeId: number;
}): Promise<LocalNotaFiscalEntradaItem | null> {
  const db = await getReadyDatabase();
  const [row, validityRows] = await Promise.all([
    db.getFirstAsync<IncomingInvoiceItemRow>(
      `
        SELECT *
        FROM incoming_invoice_items
        WHERE id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
        LIMIT 1
      `,
      [payload.id, payload.conferenceId, payload.userId, payload.storeId],
    ),
    db.getAllAsync<IncomingInvoiceItemValidityRow>(
      `
        SELECT *
        FROM incoming_invoice_item_validities
        WHERE item_id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
        ORDER BY expiration_date, local_id
      `,
      [payload.id, payload.conferenceId, payload.userId, payload.storeId],
    ),
  ]);
  return row ? mapItem(row, validityRows.map(mapValidity)) : null;
}

export async function createLocalNotaFiscalEntradaItem(
  input: CreateNotaFiscalEntradaItemInput,
): Promise<LocalNotaFiscalEntradaItem> {
  validateNotaFiscalEntradaItemInput(input);
  const db = await getReadyDatabase();
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  let localId = 0;
  const validities: LocalNotaFiscalEntradaItemValidity[] = input.validities.map(
    (validity) => ({
      id: Crypto.randomUUID(),
      conferenceId: input.conferenceId,
      itemId: id,
      userId: input.userId,
      storeId: input.storeId,
      expirationDate: validity.expirationDate,
      quantity: validity.quantity,
      createdAt: now,
      updatedAt: now,
    }),
  );

  await runInTransaction(db, async (executor) => {
    const conference = await executor.getFirstAsync<{
      transmission_status: LocalNotaFiscalEntradaConference['transmissionStatus'];
      current_event_id: string;
    }>(
      `
        SELECT transmission_status, current_event_id
        FROM incoming_invoice_conferences
        WHERE id = ? AND user_id = ? AND store_id = ?
        LIMIT 1
      `,
      [input.conferenceId, input.userId, input.storeId],
    );
    if (!conference) {
      throw new Error('A conferência de NF Entrada não está disponível para coleta.');
    }

    const nextEventId =
      conference.transmission_status === 'pending'
        ? conference.current_event_id
        : Crypto.randomUUID();
    const conferenceUpdate = await executor.runAsync(
      `
        UPDATE incoming_invoice_conferences
        SET current_event_id = ?, transmission_status = 'pending', updated_at = ?
        WHERE id = ? AND user_id = ? AND store_id = ?
      `,
      [nextEventId, now, input.conferenceId, input.userId, input.storeId],
    );
    if (conferenceUpdate.changes !== 1) {
      throw new Error('A conferência de NF Entrada não está disponível para coleta.');
    }

    const result = await executor.runAsync(
      `
        INSERT INTO incoming_invoice_items (
          id, conference_id, user_id, store_id, product_id, barcode,
          product_description, packaging_description, movement_type,
          quantity, package_quantity, total_quantity, box_quantity, box_weight,
          stock_quantity, sale_price, average_cost_with_tax, temperature,
          transmission_event_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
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
        input.temperature,
        now,
        now,
      ],
    );
    localId = result.lastInsertRowId;

    for (const validity of validities) {
      await executor.runAsync(
        `
          INSERT INTO incoming_invoice_item_validities (
            id, conference_id, item_id, user_id, store_id,
            expiration_date, quantity, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          validity.id,
          validity.conferenceId,
          validity.itemId,
          validity.userId,
          validity.storeId,
          validity.expirationDate,
          validity.quantity,
          validity.createdAt,
          validity.updatedAt,
        ],
      );
    }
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
    temperature: input.temperature,
    transmissionEventId: null,
    validities,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateLocalNotaFiscalEntradaItem(
  input: UpdateNotaFiscalEntradaItemInput,
): Promise<LocalNotaFiscalEntradaItem> {
  validateNotaFiscalEntradaItemInput(input);
  const db = await getReadyDatabase();
  const now = new Date().toISOString();
  const validities: LocalNotaFiscalEntradaItemValidity[] = input.validities.map(
    (validity) => ({
      id: Crypto.randomUUID(),
      conferenceId: input.conferenceId,
      itemId: input.id,
      userId: input.userId,
      storeId: input.storeId,
      expirationDate: validity.expirationDate,
      quantity: validity.quantity,
      createdAt: now,
      updatedAt: now,
    }),
  );

  const existingItem = await runInTransaction(db, async (executor) => {
    const existingRow = await executor.getFirstAsync<IncomingInvoiceItemRow>(
      `
        SELECT *
        FROM incoming_invoice_items
        WHERE id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
        LIMIT 1
      `,
      [input.id, input.conferenceId, input.userId, input.storeId],
    );
    if (!existingRow) {
      throw new Error('O item da NF Entrada não foi encontrado para edição.');
    }

    if (existingRow.transmission_event_id) {
      throw new Error('Um item já transmitido está disponível somente para consulta.');
    }

    const conferenceUpdate = await executor.runAsync(
      `
        UPDATE incoming_invoice_conferences
        SET updated_at = ?
        WHERE id = ? AND user_id = ? AND store_id = ?
          AND transmission_status = 'pending'
      `,
      [now, input.conferenceId, input.userId, input.storeId],
    );
    if (conferenceUpdate.changes !== 1) {
      throw new Error('A conferência de NF Entrada não está disponível para edição.');
    }

    const result = await executor.runAsync(
      `
        UPDATE incoming_invoice_items
        SET product_id = ?, barcode = ?, product_description = ?,
            packaging_description = ?, movement_type = ?, quantity = ?,
            package_quantity = ?, total_quantity = ?, box_quantity = ?,
            box_weight = ?, stock_quantity = ?, sale_price = ?,
            average_cost_with_tax = ?, temperature = ?, updated_at = ?
        WHERE id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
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
        input.temperature,
        now,
        input.id,
        input.conferenceId,
        input.userId,
        input.storeId,
      ],
    );
    if (result.changes !== 1) {
      throw new Error('Não foi possível atualizar o item da NF Entrada.');
    }
    await executor.runAsync(
      `
        DELETE FROM incoming_invoice_item_validities
        WHERE item_id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
      `,
      [input.id, input.conferenceId, input.userId, input.storeId],
    );
    for (const validity of validities) {
      await executor.runAsync(
        `
          INSERT INTO incoming_invoice_item_validities (
            id, conference_id, item_id, user_id, store_id,
            expiration_date, quantity, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          validity.id,
          validity.conferenceId,
          validity.itemId,
          validity.userId,
          validity.storeId,
          validity.expirationDate,
          validity.quantity,
          validity.createdAt,
          validity.updatedAt,
        ],
      );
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
    temperature: input.temperature,
    transmissionEventId: null,
    validities,
    updatedAt: now,
  };
}

export async function deleteLocalNotaFiscalEntradaItem(payload: {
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
        DELETE FROM incoming_invoice_items
        WHERE id = ? AND conference_id = ? AND user_id = ? AND store_id = ?
      `,
      [payload.id, payload.conferenceId, payload.userId, payload.storeId],
    );
    if (result.changes !== 1) {
      throw new Error('O item da NF Entrada não foi encontrado para exclusão.');
    }
    await executor.runAsync(
      `
        UPDATE incoming_invoice_conferences
        SET updated_at = ?
        WHERE id = ? AND user_id = ? AND store_id = ?
      `,
      [now, payload.conferenceId, payload.userId, payload.storeId],
    );
  });
}
