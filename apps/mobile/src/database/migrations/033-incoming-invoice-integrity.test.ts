import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration026CreateIncomingInvoiceFoundation } from './026-incoming-invoice-foundation';
import { migration027CreateIncomingInvoiceItems } from './027-incoming-invoice-items';
import { migration028RenameIncomingInvoicePassword } from './028-rename-incoming-invoice-password';
import { migration029CreateIncomingInvoiceItemValidities } from './029-incoming-invoice-item-validities';
import { migration030AddIncomingInvoicePalletQuantity } from './030-incoming-invoice-pallet-quantity';
import { migration031AddIncomingInvoiceItemDetails } from './031-incoming-invoice-item-details';
import { migration032AddIncomingInvoiceItemTemperature } from './032-incoming-invoice-item-temperature';
import { migration033EnforceIncomingInvoiceIntegrity } from './033-incoming-invoice-integrity';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

async function prepareIncomingInvoiceSchema(sqlite: DatabaseSync) {
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1), (2);
  `);
  const adapter = createAdapter(sqlite);
  await migration026CreateIncomingInvoiceFoundation.up(adapter);
  await migration027CreateIncomingInvoiceItems.up(adapter);
  await migration028RenameIncomingInvoicePassword.up(adapter);
  await migration029CreateIncomingInvoiceItemValidities.up(adapter);
  await migration030AddIncomingInvoicePalletQuantity.up(adapter);
  await migration031AddIncomingInvoiceItemDetails.up(adapter);
  await migration032AddIncomingInvoiceItemTemperature.up(adapter);
  await migration033EnforceIncomingInvoiceIntegrity.up(adapter);
}

function insertConference(
  sqlite: DatabaseSync,
  id: string,
  storeId: number,
  password: string,
) {
  sqlite.prepare(`
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, pallet_quantity,
      local_status, created_at, updated_at
    ) VALUES (?, 1, ?, ?, 2, 'draft', 'created', 'updated')
  `).run(id, storeId, password);
}

function insertItem(
  sqlite: DatabaseSync,
  id: string,
  conferenceId: string,
  storeId: number,
) {
  sqlite.prepare(`
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id, barcode,
      product_description, packaging_description, movement_type,
      quantity, package_quantity, total_quantity, box_quantity, box_weight,
      temperature, created_at, updated_at
    ) VALUES (?, ?, 1, ?, 10, '789', 'Produto KG', 'KG', 'add',
              2, 5, 9, 1, 1, -18.5, 'created', 'updated')
  `).run(id, conferenceId, storeId);
}

function insertValidity(
  sqlite: DatabaseSync,
  id: string,
  conferenceId: string,
  itemId: string,
  storeId: number,
  expirationDate: string,
  quantity: number,
) {
  sqlite.prepare(`
    INSERT INTO incoming_invoice_item_validities (
      id, conference_id, item_id, user_id, store_id,
      expiration_date, quantity, created_at, updated_at
    ) VALUES (?, ?, ?, 1, ?, ?, ?, 'created', 'updated')
  `).run(id, conferenceId, itemId, storeId, expirationDate, quantity);
}

test('migration 033 protege o vínculo e a cascata entre NF, itens e validades', async () => {
  const sqlite = new DatabaseSync(':memory:');
  await prepareIncomingInvoiceSchema(sqlite);
  insertConference(sqlite, 'conference-1', 7, '000123');
  insertConference(sqlite, 'conference-2', 8, '000124');
  insertItem(sqlite, 'item-1', 'conference-1', 7);
  insertValidity(
    sqlite,
    'validity-1',
    'conference-1',
    'item-1',
    7,
    '2027-12-31',
    1.25,
  );

  assert.throws(
    () => insertItem(sqlite, 'item-wrong-store', 'conference-1', 8),
    /item context mismatch/,
  );
  assert.throws(
    () =>
      insertValidity(
        sqlite,
        'validity-wrong-store',
        'conference-1',
        'item-1',
        8,
        '2028-01-31',
        1,
      ),
    /validity context mismatch/,
  );
  assert.throws(
    () =>
      insertValidity(
        sqlite,
        'validity-zero',
        'conference-1',
        'item-1',
        7,
        '2028-01-31',
        0,
      ),
    /quantity must be positive/,
  );
  assert.throws(
    () =>
      sqlite
        .prepare(`UPDATE incoming_invoice_conferences SET store_id = 9 WHERE id = 'conference-1'`)
        .run(),
    /conference context mismatch/,
  );

  sqlite.prepare(`DELETE FROM incoming_invoice_items WHERE id = 'item-1'`).run();
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total FROM incoming_invoice_item_validities
    `).get() as { total: number }).total,
    0,
  );

  insertItem(sqlite, 'item-2', 'conference-1', 7);
  insertValidity(
    sqlite,
    'validity-2',
    'conference-1',
    'item-2',
    7,
    '2028-02-29',
    2,
  );
  sqlite.prepare(`DELETE FROM incoming_invoice_conferences WHERE id = 'conference-1'`).run();
  assert.equal(
    (sqlite.prepare(`SELECT COUNT(*) AS total FROM incoming_invoice_items`).get() as {
      total: number;
    }).total,
    0,
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total FROM incoming_invoice_item_validities
    `).get() as { total: number }).total,
    0,
  );
  sqlite.close();
});

test('NF Entrada permanece completa após reabrir e editar sem duplicar', async () => {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'pdt-incoming-invoice-'));
  const databasePath = join(temporaryDirectory, 'persistence.db');
  let sqlite: DatabaseSync | null = new DatabaseSync(databasePath);

  try {
    await prepareIncomingInvoiceSchema(sqlite);
    insertConference(sqlite, 'conference-1', 7, '000123');
    insertItem(sqlite, 'item-1', 'conference-1', 7);
    insertValidity(
      sqlite,
      'validity-1',
      'conference-1',
      'item-1',
      7,
      '2027-12-31',
      1.25,
    );
    insertValidity(
      sqlite,
      'validity-2',
      'conference-1',
      'item-1',
      7,
      '2028-02-29',
      2.5,
    );
    sqlite.close();

    sqlite = new DatabaseSync(databasePath);
    sqlite.exec('PRAGMA foreign_keys = ON');
    const persisted = sqlite.prepare(`
      SELECT conference.invoice_password, conference.pallet_quantity,
             conference.local_status, item.quantity, item.package_quantity,
             item.box_quantity, item.box_weight, item.total_quantity,
             item.temperature, COUNT(validity.id) AS validity_count
      FROM incoming_invoice_conferences AS conference
      INNER JOIN incoming_invoice_items AS item
        ON item.conference_id = conference.id
      LEFT JOIN incoming_invoice_item_validities AS validity
        ON validity.item_id = item.id
      WHERE conference.id = 'conference-1' AND item.id = 'item-1'
      GROUP BY conference.id, item.id
    `).get() as Record<string, string | number | null>;
    assert.deepEqual({ ...persisted }, {
      invoice_password: '000123',
      pallet_quantity: 2,
      local_status: 'draft',
      quantity: 2,
      package_quantity: 5,
      box_quantity: 1,
      box_weight: 1,
      total_quantity: 9,
      temperature: -18.5,
      validity_count: 2,
    });

    const editItem = () => {
      sqlite!.exec('BEGIN IMMEDIATE');
      try {
        sqlite!.prepare(`
          UPDATE incoming_invoice_items
          SET quantity = 3, total_quantity = 14, temperature = NULL,
              updated_at = 'edited'
          WHERE id = 'item-1' AND conference_id = 'conference-1'
        `).run();
        sqlite!.prepare(`
          DELETE FROM incoming_invoice_item_validities
          WHERE item_id = 'item-1' AND conference_id = 'conference-1'
        `).run();
        insertValidity(
          sqlite!,
          'validity-edited',
          'conference-1',
          'item-1',
          7,
          '2029-01-31',
          3.125,
        );
        sqlite!.exec('COMMIT');
      } catch (error) {
        sqlite!.exec('ROLLBACK');
        throw error;
      }
    };

    editItem();
    editItem();
    const edited = sqlite.prepare(`
        SELECT item.quantity, item.total_quantity, item.temperature,
               COUNT(validity.id) AS validity_count,
               MAX(validity.quantity) AS validity_quantity
        FROM incoming_invoice_items AS item
        LEFT JOIN incoming_invoice_item_validities AS validity
          ON validity.item_id = item.id
        WHERE item.id = 'item-1'
        GROUP BY item.id
      `).get() as Record<string, number | null>;
    assert.deepEqual(
      { ...edited },
      {
        quantity: 3,
        total_quantity: 14,
        temperature: null,
        validity_count: 1,
        validity_quantity: 3.125,
      },
    );
  } finally {
    sqlite?.close();
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
