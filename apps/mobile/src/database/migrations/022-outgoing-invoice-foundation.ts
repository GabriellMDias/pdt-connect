import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v22]';

async function runStatement(db: SQLiteDatabase, label: string, sql: string): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration022CreateOutgoingInvoiceFoundation: Migration = {
  version: 22,
  name: 'create_outgoing_invoice_foundation',
  up: async (db) => {
    await runStatement(
      db,
      'criando tabela outgoing_invoice_conferences',
      `
        CREATE TABLE IF NOT EXISTS outgoing_invoice_conferences (
          id TEXT PRIMARY KEY NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          invoice_password TEXT NOT NULL
            CHECK (
              length(invoice_password) > 0
              AND invoice_password NOT GLOB '*[^0-9]*'
            ),
          transmission_status TEXT NOT NULL DEFAULT 'pending'
            CHECK (transmission_status IN ('pending', 'sending', 'sent', 'failed')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        );
      `,
    );

    await runStatement(
      db,
      'criando indice idx_outgoing_invoice_conferences_store_created',
      `
        CREATE INDEX IF NOT EXISTS idx_outgoing_invoice_conferences_store_created
          ON outgoing_invoice_conferences (user_id, store_id, created_at DESC);
      `,
    );
  },
};
