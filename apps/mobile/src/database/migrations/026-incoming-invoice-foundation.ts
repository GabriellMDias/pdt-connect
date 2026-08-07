import type { SQLiteDatabase } from 'expo-sqlite';
import type { Migration } from '@/src/database/types';

const MIGRATION_LOG_PREFIX = '[mobile-db:migration:v26]';

async function runStatement(db: SQLiteDatabase, label: string, sql: string): Promise<void> {
  console.log(`${MIGRATION_LOG_PREFIX} ${label}`);
  await db.execAsync(sql);
}

export const migration026CreateIncomingInvoiceFoundation: Migration = {
  version: 26,
  name: 'create_incoming_invoice_foundation',
  up: async (db) => {
    await runStatement(
      db,
      'criando tabela incoming_invoice_conferences',
      `
        CREATE TABLE IF NOT EXISTS incoming_invoice_conferences (
          id TEXT PRIMARY KEY NOT NULL,
          user_id INTEGER NOT NULL,
          store_id INTEGER NOT NULL,
          invoice_number TEXT NOT NULL
            CHECK (
              length(invoice_number) > 0
              AND invoice_number NOT GLOB '*[^0-9]*'
            ),
          local_status TEXT NOT NULL DEFAULT 'draft'
            CHECK (local_status IN ('draft')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES auth_users (id) ON DELETE CASCADE
        );
      `,
    );

    await runStatement(
      db,
      'criando indice idx_incoming_invoice_conferences_store_created',
      `
        CREATE INDEX IF NOT EXISTS idx_incoming_invoice_conferences_store_created
          ON incoming_invoice_conferences (user_id, store_id, created_at DESC);
      `,
    );
  },
};
