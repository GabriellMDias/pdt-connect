import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from './027-incoming-invoice-items';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 027 vincula, lista e exclui itens locais da NF Entrada', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
  `);
  const adapter = createAdapter(sqlite);
  await migration026CreateIncomingInvoiceFoundation.up(adapter);
  await migration027CreateIncomingInvoiceItems.up(adapter);

  sqlite.exec(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_number, created_at, updated_at
    ) VALUES ('incoming-1', 1, 7, '123', '2026-08-06T10:00:00.000Z', '2026-08-06T10:00:00.000Z');
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id, barcode,
      product_description, quantity, package_quantity, total_quantity,
      created_at, updated_at
    ) VALUES
      ('item-1', 'incoming-1', 1, 7, 10, '789', 'Produto 10', 2, 3, 6,
       '2026-08-06T10:01:00.000Z', '2026-08-06T10:01:00.000Z'),
      ('item-2', 'incoming-1', 1, 7, 20, NULL, 'Produto 20', 1, 1, 1,
       '2026-08-06T10:02:00.000Z', '2026-08-06T10:02:00.000Z');
  `);

  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM incoming_invoice_items
      WHERE conference_id = 'incoming-1'
    `).get() as { total: number }).total,
    2,
  );
  sqlite.prepare(`DELETE FROM incoming_invoice_items WHERE id = 'item-1'`).run();
  assert.equal(
    (sqlite.prepare(`SELECT COUNT(*) AS total FROM incoming_invoice_items`).get() as {
      total: number;
    }).total,
    1,
  );
  sqlite.prepare(`DELETE FROM incoming_invoice_conferences WHERE id = 'incoming-1'`).run();
  assert.equal(
    (sqlite.prepare(`SELECT COUNT(*) AS total FROM incoming_invoice_items`).get() as {
      total: number;
    }).total,
    0,
  );

  sqlite.close();
});
