import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import type { SQLiteDatabase } from "expo-sqlite";
import { migration035AddIncomingInvoiceTransmission } from "./035-incoming-invoice-transmission";

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test("migration 035 acompanha o evento atual e atualiza o status da NF Entrada", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE incoming_invoice_conferences (
      id TEXT PRIMARY KEY NOT NULL,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      invoice_password TEXT NOT NULL,
      pallet_quantity INTEGER,
      local_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE incoming_invoice_items (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      conference_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE incoming_invoice_item_validities (
      id TEXT PRIMARY KEY NOT NULL,
      conference_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      quantity REAL NOT NULL
    );
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, pallet_quantity,
      local_status, created_at, updated_at
    ) VALUES (
      'conference-1', 11, 7, '00123', NULL,
      'draft', '2026-08-07T10:00:00.000Z', '2026-08-07T10:00:00.000Z'
    );
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id, created_at, updated_at
    ) VALUES (
      'item-1', 'conference-1', 11, 7, 20,
      '2026-08-07T10:00:01.000Z', '2026-08-07T10:00:01.000Z'
    );
    INSERT INTO incoming_invoice_item_validities (
      id, conference_id, item_id, expiration_date, quantity
    ) VALUES ('validity-1', 'conference-1', 'item-1', '2027-12-31', 9);
  `);

  await migration035AddIncomingInvoiceTransmission.up(createAdapter(sqlite));

  const initial = sqlite
    .prepare(
      `
    SELECT current_event_id, transmission_status
    FROM incoming_invoice_conferences
    WHERE id = 'conference-1'
  `,
    )
    .get() as { current_event_id: string; transmission_status: string };
  assert.equal(initial.current_event_id, "conference-1");
  assert.equal(initial.transmission_status, "pending");

  sqlite.exec(`
    INSERT INTO sync_outbox_events (event_id, event_type, status, updated_at)
    VALUES (
      'conference-1', 'incoming_invoice.conference.submitted', 'pending',
      '2026-08-07T10:01:00.000Z'
    );
  `);
  const status = () =>
    (
      sqlite
        .prepare(
          `
      SELECT transmission_status
      FROM incoming_invoice_conferences
      WHERE id = 'conference-1'
    `,
        )
        .get() as { transmission_status: string }
    ).transmission_status;
  assert.equal(status(), "sending");

  const localRowCounts = () => ({
    items: Number(
      (
        sqlite
          .prepare(
            `
        SELECT COUNT(*) AS total FROM incoming_invoice_items
        WHERE conference_id = 'conference-1'
      `,
          )
          .get() as { total: number }
      ).total,
    ),
    validities: Number(
      (
        sqlite
          .prepare(
            `
        SELECT COUNT(*) AS total FROM incoming_invoice_item_validities
        WHERE conference_id = 'conference-1'
      `,
          )
          .get() as { total: number }
      ).total,
    ),
  });

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'failed', updated_at = '2026-08-07T10:01:30.000Z'
    WHERE event_id = 'conference-1';
  `);
  assert.equal(status(), "failed");
  assert.deepEqual(localRowCounts(), { items: 1, validities: 1 });

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'pending', updated_at = '2026-08-07T10:01:45.000Z'
    WHERE event_id = 'conference-1';
  `);
  assert.equal(status(), "sending");

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'success', updated_at = '2026-08-07T10:02:00.000Z'
    WHERE event_id = 'conference-1';
  `);
  assert.equal(status(), "sent");
  assert.deepEqual(localRowCounts(), { items: 1, validities: 1 });

  sqlite.exec(`
    UPDATE incoming_invoice_conferences
    SET current_event_id = 'conference-1-cycle-2', transmission_status = 'pending'
    WHERE id = 'conference-1';
    UPDATE sync_outbox_events
    SET status = 'failed', updated_at = '2026-08-07T10:03:00.000Z'
    WHERE event_id = 'conference-1';
  `);
  assert.equal(status(), "pending");
  sqlite.close();
});
