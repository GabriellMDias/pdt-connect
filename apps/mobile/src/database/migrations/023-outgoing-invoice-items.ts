import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v23]';

async function runStatement(db: SQLiteDatabase, label: string, sql: string): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration023CreateOutgoingInvoiceItems: Migration = {
  version: 23,
  name: 'create_outgoing_invoice_items',
  up: async (db) => {
    await runStatement(
      db,
      'criando tabela outgoing_invoice_items',
      `
        CREATE TABLE IF NOT EXISTS outgoing_invoice_items (
          local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          id TEXT NOT NULL UNIQUE,
          conference_id TEXT NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          barcode TEXT,
          product_description TEXT NOT NULL,
          packaging_description TEXT,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'remove')),
          quantity_input REAL NOT NULL CHECK (quantity_input > 0),
          package_count REAL NOT NULL CHECK (package_count > 0),
          total_quantity REAL NOT NULL CHECK (total_quantity >= 0),
          box_quantity INTEGER NOT NULL DEFAULT 0 CHECK (box_quantity >= 0),
          box_weight REAL NOT NULL DEFAULT 0 CHECK (box_weight >= 0),
          stock_quantity REAL,
          sale_price REAL,
          average_cost_with_tax REAL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (conference_id)
            REFERENCES outgoing_invoice_conferences (id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        );
      `,
    );

    await runStatement(
      db,
      'criando indice idx_outgoing_invoice_items_conference_created',
      `
        CREATE INDEX IF NOT EXISTS idx_outgoing_invoice_items_conference_created
          ON outgoing_invoice_items (conference_id, created_at DESC, local_id DESC);
      `,
    );

    await runStatement(
      db,
      'criando indice idx_outgoing_invoice_items_product',
      `
        CREATE INDEX IF NOT EXISTS idx_outgoing_invoice_items_product
          ON outgoing_invoice_items (user_id, store_id, conference_id, product_id);
      `,
    );
  },
};
