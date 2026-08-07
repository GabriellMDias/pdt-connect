import type { Migration } from '@/src/database/types';

type TableColumnRow = {
  name: string;
};

const INCOMING_INVOICE_EVENT_TYPE = 'incoming_invoice.conference.submitted';

export const migration035AddIncomingInvoiceTransmission: Migration = {
  version: 35,
  name: 'add_incoming_invoice_transmission',
  up: async (db) => {
    const conferenceColumns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_conferences)',
    );
    if (!conferenceColumns.some((column) => column.name === 'current_event_id')) {
      await db.execAsync(`
        ALTER TABLE incoming_invoice_conferences
        ADD COLUMN current_event_id TEXT;
      `);
    }
    if (!conferenceColumns.some((column) => column.name === 'transmission_status')) {
      await db.execAsync(`
        ALTER TABLE incoming_invoice_conferences
        ADD COLUMN transmission_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (transmission_status IN ('pending', 'sending', 'sent', 'failed'));
      `);
    }

    const itemColumns = await db.getAllAsync<TableColumnRow>(
      'PRAGMA table_info(incoming_invoice_items)',
    );
    if (!itemColumns.some((column) => column.name === 'transmission_event_id')) {
      await db.execAsync(`
        ALTER TABLE incoming_invoice_items
        ADD COLUMN transmission_event_id TEXT;
      `);
    }

    await db.execAsync(`
      UPDATE incoming_invoice_conferences
      SET current_event_id = id
      WHERE current_event_id IS NULL OR current_event_id = '';

      CREATE INDEX IF NOT EXISTS idx_incoming_invoice_items_transmission_event
        ON incoming_invoice_items (conference_id, transmission_event_id);

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_outbox_insert
      AFTER INSERT ON sync_outbox_events
      WHEN NEW.event_type = '${INCOMING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE incoming_invoice_conferences
        SET
          transmission_status = CASE NEW.status
            WHEN 'success' THEN 'sent'
            WHEN 'failed' THEN 'failed'
            ELSE 'sending'
          END,
          updated_at = NEW.updated_at
        WHERE current_event_id = NEW.event_id;
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_outbox_update
      AFTER UPDATE OF status ON sync_outbox_events
      WHEN NEW.event_type = '${INCOMING_INVOICE_EVENT_TYPE}'
      BEGIN
        UPDATE incoming_invoice_conferences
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
