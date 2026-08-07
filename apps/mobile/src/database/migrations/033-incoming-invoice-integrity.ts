import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v33]';

export const migration033EnforceIncomingInvoiceIntegrity: Migration = {
  version: 33,
  name: 'enforce_incoming_invoice_integrity',
  up: async (db) => {
    console.log(`${MIGRATION_LOG_PREFIX} reforçando integridade da NF Entrada`);
    await db.execAsync(`
      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_items_context_insert
      BEFORE INSERT ON incoming_invoice_items
      FOR EACH ROW
      WHEN NOT EXISTS (
        SELECT 1
        FROM incoming_invoice_conferences AS conference
        WHERE conference.id = NEW.conference_id
          AND conference.user_id = NEW.user_id
          AND conference.store_id = NEW.store_id
      )
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice item context mismatch');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_items_context_update
      BEFORE UPDATE OF conference_id, user_id, store_id ON incoming_invoice_items
      FOR EACH ROW
      WHEN NOT EXISTS (
        SELECT 1
        FROM incoming_invoice_conferences AS conference
        WHERE conference.id = NEW.conference_id
          AND conference.user_id = NEW.user_id
          AND conference.store_id = NEW.store_id
      )
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice item context mismatch');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_conferences_context_update
      BEFORE UPDATE OF user_id, store_id ON incoming_invoice_conferences
      FOR EACH ROW
      WHEN EXISTS (
        SELECT 1
        FROM incoming_invoice_items AS item
        WHERE item.conference_id = NEW.id
          AND (
            item.user_id <> NEW.user_id
            OR item.store_id <> NEW.store_id
          )
      )
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice conference context mismatch');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_validities_context_insert
      BEFORE INSERT ON incoming_invoice_item_validities
      FOR EACH ROW
      WHEN NOT EXISTS (
        SELECT 1
        FROM incoming_invoice_items AS item
        INNER JOIN incoming_invoice_conferences AS conference
          ON conference.id = item.conference_id
          AND conference.user_id = item.user_id
          AND conference.store_id = item.store_id
        WHERE item.id = NEW.item_id
          AND item.conference_id = NEW.conference_id
          AND item.user_id = NEW.user_id
          AND item.store_id = NEW.store_id
      )
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice validity context mismatch');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_validities_context_update
      BEFORE UPDATE OF conference_id, item_id, user_id, store_id
      ON incoming_invoice_item_validities
      FOR EACH ROW
      WHEN NOT EXISTS (
        SELECT 1
        FROM incoming_invoice_items AS item
        INNER JOIN incoming_invoice_conferences AS conference
          ON conference.id = item.conference_id
          AND conference.user_id = item.user_id
          AND conference.store_id = item.store_id
        WHERE item.id = NEW.item_id
          AND item.conference_id = NEW.conference_id
          AND item.user_id = NEW.user_id
          AND item.store_id = NEW.store_id
      )
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice validity context mismatch');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_validities_quantity_insert
      BEFORE INSERT ON incoming_invoice_item_validities
      FOR EACH ROW
      WHEN NEW.quantity <= 0
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice validity quantity must be positive');
      END;

      CREATE TRIGGER IF NOT EXISTS trg_incoming_invoice_validities_quantity_update
      BEFORE UPDATE OF quantity ON incoming_invoice_item_validities
      FOR EACH ROW
      WHEN NEW.quantity <= 0
      BEGIN
        SELECT RAISE(ABORT, 'incoming invoice validity quantity must be positive');
      END;
    `);
  },
};
