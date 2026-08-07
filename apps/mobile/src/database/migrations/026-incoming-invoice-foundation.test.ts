import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 026 persiste o número da NF Entrada como texto numérico local', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
  `);
  await migration026CreateIncomingInvoiceFoundation.up(createAdapter(sqlite));

  sqlite.prepare(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_number, local_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'draft', ?, ?)
  `).run('incoming-1', 1, 7, '000123', '2026-08-06T10:00:00.000Z', '2026-08-06T10:00:00.000Z');

  const row = sqlite.prepare(`
    SELECT invoice_number, local_status
    FROM incoming_invoice_conferences
    WHERE id = 'incoming-1'
  `).get() as { invoice_number: string; local_status: string };
  assert.deepEqual(
    { invoiceNumber: row.invoice_number, localStatus: row.local_status },
    { invoiceNumber: '000123', localStatus: 'draft' },
  );
  assert.throws(() => {
    sqlite.prepare(`
      INSERT INTO incoming_invoice_conferences (
        id, user_id, store_id, invoice_number, created_at, updated_at
      ) VALUES ('invalid', 1, 7, '12A', 'now', 'now')
    `).run();
  });

  sqlite.close();
});
