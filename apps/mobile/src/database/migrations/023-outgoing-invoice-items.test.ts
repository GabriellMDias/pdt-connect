import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration022CreateOutgoingInvoiceFoundation } from './022-outgoing-invoice-foundation';
import { migration023CreateOutgoingInvoiceItems } from './023-outgoing-invoice-items';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 023 persiste o item apenas localmente e o vincula à conferência', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);');
  sqlite.exec('INSERT INTO auth_users (id) VALUES (1);');
  await migration022CreateOutgoingInvoiceFoundation.up(createAdapter(sqlite));
  await migration023CreateOutgoingInvoiceItems.up(createAdapter(sqlite));

  sqlite.prepare(`
    INSERT INTO outgoing_invoice_conferences (
      id, user_id, store_id, invoice_password, transmission_status, created_at, updated_at
    )
    VALUES ('conference-1', 1, 7, '00123', 'pending', '2026-08-03T00:00:00.000Z', '2026-08-03T00:00:00.000Z')
  `).run();

  sqlite.prepare(`
    INSERT INTO outgoing_invoice_items (
      id,
      conference_id,
      user_id,
      store_id,
      product_id,
      barcode,
      product_description,
      packaging_description,
      movement_type,
      quantity_input,
      package_count,
      total_quantity,
      box_quantity,
      box_weight,
      stock_quantity,
      sale_price,
      average_cost_with_tax,
      created_at,
      updated_at
    )
    VALUES (
      'item-1', 'conference-1', 1, 7, 99, '7890000000000', 'Produto teste', 'KG',
      'add', 2, 3, 3.5, 2, 1.25, 20, 10.5, 8.75,
      '2026-08-03T00:00:00.000Z', '2026-08-03T00:00:00.000Z'
    )
  `).run();

  sqlite.prepare(`
    INSERT INTO outgoing_invoice_items (
      id,
      conference_id,
      user_id,
      store_id,
      product_id,
      barcode,
      product_description,
      packaging_description,
      movement_type,
      quantity_input,
      package_count,
      total_quantity,
      box_quantity,
      box_weight,
      stock_quantity,
      sale_price,
      average_cost_with_tax,
      created_at,
      updated_at
    )
    VALUES (
      'item-2', 'conference-1', 1, 7, 100, NULL, 'Produto removido', 'UN',
      'remove', 1, 2, 2, 0, 0, 10, 5.5, 4.25,
      '2026-08-03T00:01:00.000Z', '2026-08-03T00:01:00.000Z'
    )
  `).run();

  const row = sqlite.prepare(`
    SELECT
      conference_id,
      movement_type,
      quantity_input,
      package_count,
      total_quantity,
      box_quantity,
      box_weight
    FROM outgoing_invoice_items
    WHERE id = 'item-1'
  `).get() as {
    conference_id: string;
    movement_type: string;
    quantity_input: number;
    package_count: number;
    total_quantity: number;
    box_quantity: number;
    box_weight: number;
  };

  assert.deepEqual({ ...row }, {
    conference_id: 'conference-1',
    movement_type: 'add',
    quantity_input: 2,
    package_count: 3,
    total_quantity: 3.5,
    box_quantity: 2,
    box_weight: 1.25,
  });

  assert.deepEqual(
    {
      ...(sqlite.prepare(`
          SELECT movement_type, total_quantity, box_quantity, box_weight
          FROM outgoing_invoice_items
          WHERE id = 'item-2'
        `).get() as {
          movement_type: string;
          total_quantity: number;
          box_quantity: number;
          box_weight: number;
        }),
    },
    {
      movement_type: 'remove',
      total_quantity: 2,
      box_quantity: 0,
      box_weight: 0,
    },
  );

  const conference = sqlite.prepare(`
    SELECT
      conference.id,
      conference.invoice_password,
      conference.transmission_status,
      conference.created_at,
      conference.updated_at,
      (
        SELECT COUNT(*)
        FROM outgoing_invoice_items AS collected_item
        WHERE collected_item.conference_id = conference.id
      ) AS item_count
    FROM outgoing_invoice_conferences AS conference
    WHERE conference.id = 'conference-1'
  `).get() as {
    id: string;
    invoice_password: string;
    transmission_status: string;
    created_at: string;
    updated_at: string;
    item_count: number;
  };

  assert.deepEqual({ ...conference }, {
    id: 'conference-1',
    invoice_password: '00123',
    transmission_status: 'pending',
    created_at: '2026-08-03T00:00:00.000Z',
    updated_at: '2026-08-03T00:00:00.000Z',
    item_count: 2,
  });

  sqlite.prepare(`
    UPDATE outgoing_invoice_items
    SET
      movement_type = 'remove',
      quantity_input = 3,
      package_count = 2,
      total_quantity = 5,
      box_quantity = 1,
      box_weight = 1,
      updated_at = '2026-08-03T00:02:00.000Z'
    WHERE id = 'item-1'
  `).run();

  assert.deepEqual(
    {
      ...(sqlite.prepare(`
          SELECT movement_type, quantity_input, total_quantity, box_quantity, box_weight, updated_at
          FROM outgoing_invoice_items
          WHERE id = 'item-1'
        `).get() as {
          movement_type: string;
          quantity_input: number;
          total_quantity: number;
          box_quantity: number;
          box_weight: number;
          updated_at: string;
        }),
    },
    {
      movement_type: 'remove',
      quantity_input: 3,
      total_quantity: 5,
      box_quantity: 1,
      box_weight: 1,
      updated_at: '2026-08-03T00:02:00.000Z',
    },
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM outgoing_invoice_items
      WHERE conference_id = 'conference-1'
    `).get() as { total: number }).total,
    2,
  );

  sqlite.prepare(`DELETE FROM outgoing_invoice_items WHERE id = 'item-2'`).run();
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM outgoing_invoice_items
      WHERE conference_id = 'conference-1'
    `).get() as { total: number }).total,
    1,
  );
  assert.equal(
    sqlite.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name = 'sync_outbox_events'
    `).get(),
    undefined,
  );

  sqlite.prepare(`DELETE FROM outgoing_invoice_conferences WHERE id = 'conference-1'`).run();
  assert.equal(
    (sqlite.prepare('SELECT COUNT(*) AS total FROM outgoing_invoice_items').get() as {
      total: number;
    }).total,
    0,
  );

  sqlite.close();
});
