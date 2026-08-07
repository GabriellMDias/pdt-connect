import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';
import { migration030AddIncomingInvoicePalletQuantity } from './030-incoming-invoice-pallet-quantity';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 030 persiste paletes como inteiro não negativo ou null', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
  `);
  const adapter = createAdapter(sqlite);
  await migration026CreateIncomingInvoiceFoundation.up(adapter);
  await migration028RenameIncomingInvoicePassword.up(adapter);
  await migration030AddIncomingInvoicePalletQuantity.up(adapter);

  const insert = sqlite.prepare(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, pallet_quantity, created_at, updated_at
    ) VALUES (?, 1, 7, ?, ?, 'now', 'now')
  `);
  insert.run('incoming-null', '123', null);
  insert.run('incoming-zero', '124', 0);
  insert.run('incoming-two', '125', 2);

  const rows = sqlite.prepare(`
    SELECT id, pallet_quantity
    FROM incoming_invoice_conferences
    ORDER BY id
  `).all() as { id: string; pallet_quantity: number | null }[];
  assert.deepEqual(rows.map((row) => ({ ...row })), [
    { id: 'incoming-null', pallet_quantity: null },
    { id: 'incoming-two', pallet_quantity: 2 },
    { id: 'incoming-zero', pallet_quantity: 0 },
  ]);
  assert.throws(() => insert.run('incoming-negative', '126', -1));
  assert.throws(() => insert.run('incoming-decimal', '127', 1.5));

  sqlite.close();
});
