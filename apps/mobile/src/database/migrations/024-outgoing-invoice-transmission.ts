import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v24]';
const OUTGOING_INVOICE_EVENT_TYPE = 'outgoing_invoice.conference.submitted';

async function runStatement(db: SQLiteDatabase, label: string, sql: string): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration024AddOutgoingInvoiceTransmission: Migration = {
  version: 24,
  name: 'add_outgoing_invoice_transmission',
  up: async (db) => {
    await runStatement(
      db,
      'sincronizando status da NF Saida no insert da outbox',
      `
        CREATE TRIGGER IF NOT EXISTS trg_outgoing_invoice_outbox_insert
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
          WHERE id = NEW.event_id;
        END;
      `,
    );

    await runStatement(
      db,
      'sincronizando status da NF Saida nas atualizacoes da outbox',
      `
        CREATE TRIGGER IF NOT EXISTS trg_outgoing_invoice_outbox_update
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
          WHERE id = NEW.event_id;
        END;
      `,
    );

    await runStatement(
      db,
      'conciliando eventos de NF Saida ja existentes',
      `
        UPDATE outgoing_invoice_conferences
        SET
          transmission_status = CASE (
            SELECT outbox.status
            FROM sync_outbox_events AS outbox
            WHERE outbox.event_id = outgoing_invoice_conferences.id
              AND outbox.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
            LIMIT 1
          )
            WHEN 'success' THEN 'sent'
            WHEN 'failed' THEN 'failed'
            ELSE 'sending'
          END,
          updated_at = COALESCE(
            (
              SELECT outbox.updated_at
              FROM sync_outbox_events AS outbox
              WHERE outbox.event_id = outgoing_invoice_conferences.id
                AND outbox.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
              LIMIT 1
            ),
            updated_at
          )
        WHERE EXISTS (
          SELECT 1
          FROM sync_outbox_events AS outbox
          WHERE outbox.event_id = outgoing_invoice_conferences.id
            AND outbox.event_type = '${OUTGOING_INVOICE_EVENT_TYPE}'
        );
      `,
    );
  },
};
