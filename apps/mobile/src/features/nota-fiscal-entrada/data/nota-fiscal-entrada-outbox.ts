import { insertSyncOutboxEventInExecutor } from '@/src/database/repositories/sync-outbox-operations';
import type { DatabaseExecutor, SyncOutboxEventStatus } from '@/src/database/types';
import { calculateInvoiceCollectorQuantity } from '@/src/features/shared/invoice-conference/transmission-values';

export const INCOMING_INVOICE_EVENT_TYPE = 'incoming_invoice.conference.submitted';
export const INCOMING_INVOICE_SCHEMA_VERSION = 2;
const INCOMING_INVOICE_AGGREGATE_TYPE = 'incoming_invoice_conference';

type ConferenceCandidateRow = {
  id: string;
  invoice_password: string;
  pallet_quantity: number | null;
  current_event_id: string;
  outbox_status: SyncOutboxEventStatus | null;
};

type ConferenceItemRow = {
  id: string;
  product_id: number;
  barcode: string | null;
  quantity: number;
  total_quantity: number;
  package_quantity: number;
  box_weight: number;
  temperature: number | null;
};

type ConferenceItemValidityRow = {
  expiration_date: string;
  quantity: number;
};

export type NotaFiscalEntradaOutboxPayload = {
  senha: string;
  quantidadePaletes: number | null;
  appVersion: string;
  items: {
    id_produto: number;
    codigobarras: string | null;
    quantidade: number;
    total: number;
    qtdembalagem: number;
    pesoCaixa: number;
    temperatura: number | null;
    validades: {
      dataValidade: string;
      quantidade: number;
    }[];
  }[];
};

export type PrepareNotaFiscalEntradaOutboxResult = {
  eventCount: number;
  createdEvents: number;
  retriedEvents: number;
  skippedWithoutItems: number;
};

type PayloadItem = ConferenceItemRow & {
  validities: readonly ConferenceItemValidityRow[];
};

export function buildNotaFiscalEntradaAggregateKey(conferenceId: string): string {
  return `incoming-invoice:${conferenceId}`;
}

export function buildNotaFiscalEntradaOutboxPayload(input: {
  invoicePassword: string;
  palletQuantity: number | null;
  appVersion: string;
  items: readonly PayloadItem[];
}): NotaFiscalEntradaOutboxPayload {
  return {
    senha: input.invoicePassword,
    quantidadePaletes: input.palletQuantity,
    appVersion: input.appVersion,
    items: input.items.map((item) => ({
      id_produto: Number(item.product_id),
      codigobarras: item.barcode?.trim() || null,
      quantidade: calculateInvoiceCollectorQuantity({
        totalQuantity: Number(item.total_quantity),
        collectedQuantity: Number(item.quantity),
      }),
      total: Number(item.total_quantity),
      qtdembalagem: Number(item.quantity),
      pesoCaixa: Number(item.box_weight),
      temperatura: item.temperature == null ? null : Number(item.temperature),
      validades: item.validities.map((validity) => ({
        dataValidade: validity.expiration_date,
        quantidade: Number(validity.quantity),
      })),
    })),
  };
}

export async function prepareNotaFiscalEntradaOutboxEventsInTransaction(
  transaction: DatabaseExecutor,
  input: {
    userId: number;
    storeId: number;
    deviceId: string;
    appVersion: string;
    now: string;
    conferenceId?: string | null;
    buildPayloadHash: (value: unknown) => Promise<string>;
  },
): Promise<PrepareNotaFiscalEntradaOutboxResult> {
  const candidates = await transaction.getAllAsync<ConferenceCandidateRow>(
    `
      SELECT
        conference.id,
        conference.invoice_password,
        conference.pallet_quantity,
        conference.current_event_id,
        outbox.status AS outbox_status
      FROM incoming_invoice_conferences AS conference
      LEFT JOIN sync_outbox_events AS outbox
        ON outbox.event_id = conference.current_event_id
        AND outbox.event_type = ?
      WHERE conference.user_id = ?
        AND conference.store_id = ?
        AND (? IS NULL OR conference.id = ?)
        AND conference.transmission_status IN ('pending', 'failed')
      ORDER BY conference.created_at ASC, conference.id ASC
    `,
    [
      INCOMING_INVOICE_EVENT_TYPE,
      input.userId,
      input.storeId,
      input.conferenceId ?? null,
      input.conferenceId ?? null,
    ],
  );

  let createdEvents = 0;
  let retriedEvents = 0;
  let skippedWithoutItems = 0;

  for (const conference of candidates) {
    if (conference.outbox_status) {
      if (conference.outbox_status === 'failed') {
        const retry = await transaction.runAsync(
          `
            UPDATE sync_outbox_events
            SET
              status = 'pending',
              failure_class = 'none',
              batch_id = NULL,
              next_attempt_at = NULL,
              locked_at = NULL,
              locked_by = NULL,
              lease_expires_at = NULL,
              updated_at = ?
            WHERE event_id = ?
              AND event_type = ?
              AND status = 'failed'
          `,
          [input.now, conference.current_event_id, INCOMING_INVOICE_EVENT_TYPE],
        );
        retriedEvents += retry.changes;
      }
      continue;
    }

    const itemRows = await transaction.getAllAsync<ConferenceItemRow>(
      `
        SELECT
          id,
          product_id,
          barcode,
          quantity,
          total_quantity,
          package_quantity,
          box_weight,
          temperature
        FROM incoming_invoice_items
        WHERE conference_id = ?
          AND user_id = ?
          AND store_id = ?
          AND transmission_event_id IS NULL
        ORDER BY created_at ASC, local_id ASC
      `,
      [conference.id, input.userId, input.storeId],
    );

    if (itemRows.length === 0) {
      skippedWithoutItems += 1;
      continue;
    }

    const items: PayloadItem[] = [];
    for (const item of itemRows) {
      const validities = await transaction.getAllAsync<ConferenceItemValidityRow>(
        `
          SELECT expiration_date, quantity
          FROM incoming_invoice_item_validities
          WHERE item_id = ?
            AND conference_id = ?
            AND user_id = ?
            AND store_id = ?
          ORDER BY expiration_date ASC, local_id ASC
        `,
        [item.id, conference.id, input.userId, input.storeId],
      );
      items.push({ ...item, validities });
    }

    const eventId = conference.current_event_id;
    const aggregateKey = buildNotaFiscalEntradaAggregateKey(conference.id);
    const payload = buildNotaFiscalEntradaOutboxPayload({
      invoicePassword: conference.invoice_password,
      palletQuantity:
        conference.pallet_quantity == null
          ? null
          : Number(conference.pallet_quantity),
      appVersion: input.appVersion,
      items,
    });
    const payloadHash = await input.buildPayloadHash({
      eventId,
      eventType: INCOMING_INVOICE_EVENT_TYPE,
      aggregateType: INCOMING_INVOICE_AGGREGATE_TYPE,
      aggregateKey,
      storeId: input.storeId,
      deviceId: input.deviceId,
      schemaVersion: INCOMING_INVOICE_SCHEMA_VERSION,
      payload,
    });

    await insertSyncOutboxEventInExecutor(transaction, {
      eventId,
      eventType: INCOMING_INVOICE_EVENT_TYPE,
      aggregateType: INCOMING_INVOICE_AGGREGATE_TYPE,
      aggregateKey,
      storeId: input.storeId,
      userId: input.userId,
      deviceId: input.deviceId,
      schemaVersion: INCOMING_INVOICE_SCHEMA_VERSION,
      payloadJson: JSON.stringify(payload),
      payloadHash,
      status: 'pending',
      failureClass: 'none',
      createdAt: input.now,
      updatedAt: input.now,
    });
    await transaction.runAsync(
      `
        UPDATE incoming_invoice_items
        SET transmission_event_id = ?
        WHERE conference_id = ?
          AND user_id = ?
          AND store_id = ?
          AND transmission_event_id IS NULL
      `,
      [eventId, conference.id, input.userId, input.storeId],
    );
    createdEvents += 1;
  }

  return {
    eventCount: createdEvents + retriedEvents,
    createdEvents,
    retriedEvents,
    skippedWithoutItems,
  };
}
