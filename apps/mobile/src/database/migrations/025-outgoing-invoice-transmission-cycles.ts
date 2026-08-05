import type { Migration } from '@/src/database/types';

type TableInfoRow = {
  name: string;
};

const OUTGOING_INVOICE_EVENT_TYPE = 'outgoing_invoice.conference.submitted';

export const migration025AddOutgoingInvoiceTransmissionCycles: Migration = {
  version: 25,
  name: 'add_outgoing_invoice_transmission_cycles',
  up: async (db) => {
    const conferenceColumns = await db.getAllAsync<TableInfoRow>(
      'PRAGMA table_info(outgoing_invoice_conferences)',
    );
    if (!conferenceColumns.some((column) => column.name === 'current_event_id')) {
      await db.execAsync(`
        ALTER TABLE outgoing_invoice_conferences
        ADD COLUMN current_event_id TEXT;
      `);
    }

    const itemColumns = await db.getAllAsync<TableInfoRow>(
      'PRAGMA table_info(outgoing_invoice_items)',
    );
    if (!itemColumns.some((column) => column.name === 'transmission_event_id')) {
      await db.execAsync(`
        ALTER TABLE outgoing_invoice_items
        ADD COLUMN transmission_event_id TEXT;
      `);
    }

    await db.execAsync(`
      UPDATE outgoing_invoice_conferences
      SET current_event_id = id
      WHERE current_event_id IS NULL OR current_event_id = '';

      UPDATE outgoing_invoice_items
      SET transmission_event_id = (
        SELECT conference.current_event_id
        FROM outgoing_invoice_conferences AS conference
        WHERE conference.id = outgoing_invoice_items.conference_id
      )
      WHERE transmission_event_id IS NULL
        AND EXISTS (
          SELECT 1
          FROM outgoing_invoice_conferences AS conference
          INNER JOIN sync_outbox_events AS outbox
            ON outbox.event_id = conference.current_event_id
            AND outbox.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
          WHERE conference.id = outgoing_invoice_items.conference_id
        );

      CREATE INDEX IF NOT EXISTS idx_outgoing_invoice_items_transmission_event
        ON outgoing_invoice_items (conference_id, transmission_event_id);

      DROP TRIGGER IF EXISTS trg_outgoing_invoice_outbox_insert;
      DROP TRIGGER IF EXISTS trg_outgoing_invoice_outbox_update;

      CREATE TRIGGER trg_outgoing_invoice_outbox_insert
      AFTER INSERT ON sync_outbox_events
      WHEN NEW.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE outgoing_invoice_conferences
        SET
          transmission_status = CASE NEW.status
            WHEN 'success' THEN 'sent'
            WHEN 'failed' THEN 'failed'
            ELSE 'sending'
          END,
          updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      CREATE TRIGGER trg_outgoing_invoice_outbox_update
      AFTER UPDATE OF status ON sync_outbox_events
      WHEN NEW.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE outgoing_invoice_conferences
        SET
          transmission_status = CASE NEW.status
            WHEN 'success' THEN 'sent'
            WHEN 'failed' THEN 'failed'
            ELSE 'sending'
          END,
          updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;
    `);
  },
};
