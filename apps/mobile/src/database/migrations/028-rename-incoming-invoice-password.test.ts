import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 028 preserva a senha da NF Entrada ao renomear a coluna', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
  `);
  const adapter = createAdapter(sqlite);
  await migration026CreateIncomingInvoiceFoundation.up(adapter);
  sqlite.prepare(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_number, created_at, updated_at
    ) VALUES ('incoming-1', 1, 7, '000123', 'now', 'now')
  `).run();

  await migration028RenameIncomingInvoicePassword.up(adapter);

  const columns = sqlite.prepare(
    'PRAGMA table_info(incoming_invoice_conferences)',
  ).all() as { name: string }[];
  assert.ok(columns.some((column) => column.name === 'invoice_password'));
  assert.ok(!columns.some((column) => column.name === 'invoice_number'));
  assert.equal(
    (sqlite.prepare(`
      SELECT invoice_password
      FROM incoming_invoice_conferences
      WHERE id = 'incoming-1'
    `).get() as { invoice_password: string }).invoice_password,
    '000123',
  );

  sqlite.close();
});
