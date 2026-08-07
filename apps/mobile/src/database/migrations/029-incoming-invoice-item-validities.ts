import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v29]';

async function runStatement(
  db: SQLiteDatabase,
  label: string,
  sql: string,
): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration029CreateIncomingInvoiceItemValidities: Migration = {
  version: 29,
  name: 'create_incoming_invoice_item_validities',
  up: async (db) => {
    await runStatement(
      db,
      'criando tabela incoming_invoice_item_validities',
      `
        CREATE TABLE IF NOT EXISTS incoming_invoice_item_validities (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          item_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          expiration_date TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (conference_id)
            REFERENCES incoming_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (item_id)
            REFERENCES incoming_invoice_items (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        );
      `,
    );

    await runStatement(
      db,
      'criando indice idx_incoming_invoice_item_validities_conference',
      `
        CREATE INDEX IF NOT EXISTS idx_incoming_invoice_item_validities_conference
          ON incoming_invoice_item_validities (
            user_id, store_id, conference_id, item_id, expiration_date
          );
      `,
    );
  },
};
