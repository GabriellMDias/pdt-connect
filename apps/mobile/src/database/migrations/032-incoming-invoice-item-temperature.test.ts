import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from './027-incoming-invoice-items';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';
import { migration031AddIncomingInvoiceItemDetails } from './031-incoming-invoice-item-details';
import { migration032AddIncomingInvoiceItemTemperature } from './032-incoming-invoice-item-temperature';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 032 persiste temperatura positiva, negativa ou null no item', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
  `);
  const adapter = createAdapter(sqlite);
  await migration026CreateIncomingInvoiceFoundation.up(adapter);
  await migration027CreateIncomingInvoiceItems.up(adapter);
  await migration028RenameIncomingInvoicePassword.up(adapter);
  await migration031AddIncomingInvoiceItemDetails.up(adapter);
  await migration032AddIncomingInvoiceItemTemperature.up(adapter);

  sqlite.exec(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, created_at, updated_at
    ) VALUES ('incoming-1', 1, 7, '123', 'now', 'now');
  `);
  const insert = sqlite.prepare(`
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      product_description, quantity, package_quantity, total_quantity,
      temperature, created_at, updated_at
    ) VALUES (?, 'incoming-1', 1, 7, 10, 'Produto', 1, 1, 1, ?, 'now', 'now')
  `);
  insert.run('item-null', null);
  insert.run('item-negative', -18.5);
  insert.run('item-positive', 4.25);

  const rows = sqlite.prepare(`
    SELECT id, temperature
    FROM incoming_invoice_items
    ORDER BY id
  `).all() as { id: string; temperature: number | null }[];
  assert.deepEqual(rows.map((row) => ({ ...row })), [
    { id: 'item-negative', temperature: -18.5 },
    { id: 'item-null', temperature: null },
    { id: 'item-positive', temperature: 4.25 },
  ]);

  sqlite.close();
});
