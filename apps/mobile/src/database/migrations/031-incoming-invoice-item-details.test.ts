import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from './027-incoming-invoice-items';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';
import { migration031AddIncomingInvoiceItemDetails } from './031-incoming-invoice-item-details';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 031 preserva itens e adiciona os campos completos da coleta', async () => {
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
  sqlite.exec(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, created_at, updated_at
    ) VALUES ('incoming-1', 1, 7, '123', 'now', 'now');
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      product_description, quantity, package_quantity, total_quantity,
      created_at, updated_at
    ) VALUES ('item-1', 'incoming-1', 1, 7, 10, 'Produto legado', 2, 3, 6, 'now', 'now');
  `);

  await migration031AddIncomingInvoiceItemDetails.up(adapter);

  const legacy = sqlite.prepare(`
    SELECT movement_type, box_quantity, box_weight
    FROM incoming_invoice_items
    WHERE id = 'item-1'
  `).get() as {
    movement_type: string;
    box_quantity: number;
    box_weight: number;
  };
  assert.deepEqual(
    { ...legacy },
    { movement_type: 'add', box_quantity: 0, box_weight: 0 },
  );

  sqlite.exec(`
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id, barcode,
      product_description, packaging_description, movement_type,
      quantity, package_quantity, total_quantity, box_quantity, box_weight,
      stock_quantity, sale_price, average_cost_with_tax, created_at, updated_at
    ) VALUES (
      'item-2', 'incoming-1', 1, 7, 20, '789', 'Produto KG', 'KG', 'remove',
      1, 10, 9, 1, 1, 15, 20.50, 12.25, 'now', 'now'
    );
  `);
  const detailed = sqlite.prepare(`
    SELECT packaging_description, movement_type, box_quantity, box_weight,
           stock_quantity, sale_price, average_cost_with_tax
    FROM incoming_invoice_items
    WHERE id = 'item-2'
  `).get() as Record<string, unknown>;
  assert.deepEqual({ ...detailed }, {
    packaging_description: 'KG',
    movement_type: 'remove',
    box_quantity: 1,
    box_weight: 1,
    stock_quantity: 15,
    sale_price: 20.5,
    average_cost_with_tax: 12.25,
  });

  sqlite.close();
});
