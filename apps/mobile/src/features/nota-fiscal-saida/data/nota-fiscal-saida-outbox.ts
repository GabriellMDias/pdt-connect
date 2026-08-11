import { insertSyncOutboxEventInExecutor } from '@/src/database/repositories/sync-outbox-operations';
import type { DatabaseExecutor, SyncOutboxEventStatus } from '@/src/database/types';
import { calculateInvoiceCollectorQuantity } from '@/src/features/shared/invoice-conference/transmission-values';

export const OUTGOING_INVOICE_EVENT_TYPE = 'outgoing_invoice.conference.submitted';
export const OUTGOING_INVOICE_SCHEMA_VERSION = 2;
const OUTGOING_INVOICE_AGGREGATE_TYPE = 'outgoing_invoice_conference';

type ConferenceCandidateRow = {
  id: string;
  invoice_password: string;
  current_event_id: string;
  outbox_status: SyncOutboxEventStatus | null;
};

type ConferenceItemRow = {
  product_id: number;
  quantity_input: number;
  total_quantity: number;
  package_count: number;
};

export type NotaFiscalSaidaOutboxPayload = {
  senha: string;
  appVersion: string;
  items: {
    id_produto: number;
    quantidade: number;
    total: number;
    qtdembalagem: number;
  }[];
};

export type PrepareNotaFiscalSaidaOutboxResult = {
  eventCount: number;
  createdEvents: number;
  retriedEvents: number;
  skippedWithoutItems: number;
};

export function buildNotaFiscalSaidaAggregateKey(conferenceId: string): string {
  return `outgoing-invoice:${conferenceId}`;
}

export function buildNotaFiscalSaidaOutboxPayload(input: {
  invoicePassword: string;
  appVersion: string;
  items: readonly ConferenceItemRow[];
}): NotaFiscalSaidaOutboxPayload {
  return {
    senha: input.invoicePassword,
    appVersion: input.appVersion,
    items: input.items.map((item) => ({
      id_produto: Number(item.product_id),
      quantidade: calculateInvoiceCollectorQuantity({
        totalQuantity: Number(item.total_quantity),
        collectedQuantity: Number(item.quantity_input),
      }),
      total: Number(item.total_quantity),
      qtdembalagem: Number(item.quantity_input),
    })),
  };
}

export async function prepareNotaFiscalSaidaOutboxEventsInTransaction(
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
): Promise<PrepareNotaFiscalSaidaOutboxResult> {
  const candidates = await transaction.getAllAsync<ConferenceCandidateRow>(
    `
      SELECT
        conference.id,
        conference.invoice_password,
        conference.current_event_id,
        outbox.status AS outbox_status
      FROM outgoing_invoice_conferences AS conference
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
      OUTGOING_INVOICE_EVENT_TYPE,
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
          [input.now, conference.current_event_id, OUTGOING_INVOICE_EVENT_TYPE],
        );
        retriedEvents += retry.changes;
      }
      continue;
    }

    const items = await transaction.getAllAsync<ConferenceItemRow>(
      `
        SELECT product_id, quantity_input, total_quantity, package_count
        FROM outgoing_invoice_items
        WHERE conference_id = ?
          AND user_id = ?
          AND store_id = ?
          AND transmission_event_id IS NULL
        ORDER BY created_at ASC, local_id ASC
      `,
      [conference.id, input.userId, input.storeId],
    );

    if (items.length === 0) {
      skippedWithoutItems += 1;
      continue;
    }

    const eventId = conference.current_event_id;
    const aggregateKey = buildNotaFiscalSaidaAggregateKey(conference.id);
    const payload = buildNotaFiscalSaidaOutboxPayload({
      invoicePassword: conference.invoice_password,
      appVersion: input.appVersion,
      items,
    });
    const payloadHash = await input.buildPayloadHash({
      eventId,
      eventType: OUTGOING_INVOICE_EVENT_TYPE,
      aggregateType: OUTGOING_INVOICE_AGGREGATE_TYPE,
      aggregateKey,
      storeId: input.storeId,
      deviceId: input.deviceId,
      schemaVersion: OUTGOING_INVOICE_SCHEMA_VERSION,
      payload,
    });

    await insertSyncOutboxEventInExecutor(transaction, {
      eventId,
      eventType: OUTGOING_INVOICE_EVENT_TYPE,
      aggregateType: OUTGOING_INVOICE_AGGREGATE_TYPE,
      aggregateKey,
      storeId: input.storeId,
      userId: input.userId,
      deviceId: input.deviceId,
      schemaVersion: OUTGOING_INVOICE_SCHEMA_VERSION,
      payloadJson: JSON.stringify(payload),
      payloadHash,
      status: 'pending',
      failureClass: 'none',
      createdAt: input.now,
      updatedAt: input.now,
    });
    await transaction.runAsync(
      `
        UPDATE outgoing_invoice_items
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
