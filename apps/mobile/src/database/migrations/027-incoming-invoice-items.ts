import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v27]';

async function runStatement(db: SQLiteDatabase, label: string, sql: string): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration027CreateIncomingInvoiceItems: Migration = {
  version: 27,
  name: 'create_incoming_invoice_items',
  up: async (db) => {
    await runStatement(
      db,
      'criando tabela incoming_invoice_items',
      `
        CREATE TABLE IF NOT EXISTS incoming_invoice_items (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          quantity REAL NOT NULL CHECK (quantity >= 0),
          package_quantity REAL NOT NULL CHECK (package_quantity > 0),
          total_quantity REAL NOT NULL CHECK (total_quantity >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (conference_id)
            REFERENCES incoming_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        );
      `,
    );

    await runStatement(
      db,
      'criando indice idx_incoming_invoice_items_conference_created',
      `
        CREATE INDEX IF NOT EXISTS idx_incoming_invoice_items_conference_created
          ON incoming_invoice_items (conference_id, created_at DESC, local_id DESC);
      `,
    );

    await runStatement(
      db,
      'criando indice idx_incoming_invoice_items_product',
      `
        CREATE INDEX IF NOT EXISTS idx_incoming_invoice_items_product
          ON incoming_invoice_items (user_id, store_id, conference_id, product_id);
      `,
    );
  },
};
