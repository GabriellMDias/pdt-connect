import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from './027-incoming-invoice-items';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';
import { migration029CreateIncomingInvoiceItemValidities } from './029-incoming-invoice-item-validities';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 029 exclui itens e validades quando a NF Entrada é excluída', async () => {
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
  await migration029CreateIncomingInvoiceItemValidities.up(adapter);

  sqlite.exec(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, created_at, updated_at
    ) VALUES ('incoming-1', 1, 7, '000123', 'now', 'now');
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      product_description, quantity, package_quantity, total_quantity,
      created_at, updated_at
    ) VALUES ('item-1', 'incoming-1', 1, 7, 10, 'Produto 10', 2, 3, 6, 'now', 'now');
    INSERT INTO incoming_invoice_item_validities (
      id, conference_id, item_id, user_id, store_id,
      expiration_date, quantity, created_at, updated_at
    ) VALUES ('validity-1', 'incoming-1', 'item-1', 1, 7, '2026-12-31', 6, 'now', 'now');
  `);

  sqlite.prepare(
    `DELETE FROM incoming_invoice_conferences WHERE id = 'incoming-1'`,
  ).run();

  assert.equal(
    (sqlite.prepare('SELECT COUNT(*) AS total FROM incoming_invoice_items').get() as {
      total: number;
    }).total,
    0,
  );
  assert.equal(
    (sqlite.prepare(
      'SELECT COUNT(*) AS total FROM incoming_invoice_item_validities',
    ).get() as { total: number }).total,
    0,
  );

  sqlite.close();
});
