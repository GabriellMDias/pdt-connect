import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration022CreateOutgoingInvoiceFoundation } from './022-outgoing-invoice-foundation';
import { migration023CreateOutgoingInvoiceItems } from './023-outgoing-invoice-items';
import { migration024AddOutgoingInvoiceTransmission } from './024-outgoing-invoice-transmission';
import { migration025AddOutgoingInvoiceTransmissionCycles } from './025-outgoing-invoice-transmission-cycles';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('migration 025 preserva o ciclo transmitido e acompanha somente o evento atual', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);
    INSERT INTO auth_users (id) VALUES (1);
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  const adapter = createAdapter(sqlite);
  await migration022CreateOutgoingInvoiceFoundation.up(adapter);
  await migration023CreateOutgoingInvoiceItems.up(adapter);
  await migration024AddOutgoingInvoiceTransmission.up(adapter);

  sqlite.exec(`
    INSERT INTO outgoing_invoice_conferences (
      id, user_id, store_id, invoice_password, transmission_status, created_at, updated_at
    ) VALUES
      ('conference-sent', 1, 7, '123', 'pending', '2026-08-05T10:00:00.000Z', '2026-08-05T10:00:00.000Z'),
      ('conference-pending', 1, 7, '456', 'pending', '2026-08-05T10:00:00.000Z', '2026-08-05T10:00:00.000Z');
    INSERT INTO outgoing_invoice_items (
      id, conference_id, user_id, store_id, product_id, product_description,
      movement_type, quantity_input, package_count, total_quantity,
      created_at, updated_at
    ) VALUES
      ('item-sent', 'conference-sent', 1, 7, 10, 'Produto 10',
       'add', 1, 1, 1, '2026-08-05T10:00:00.000Z', '2026-08-05T10:00:00.000Z'),
      ('item-pending', 'conference-pending', 1, 7, 20, 'Produto 20',
       'add', 1, 1, 1, '2026-08-05T10:00:00.000Z', '2026-08-05T10:00:00.000Z');
    INSERT INTO sync_outbox_events (event_id, event_type, status, updated_at)
    VALUES (
      'conference-sent', 'outgoing_invoice.conference.submitted', 'success',
      '2026-08-05T10:01:00.000Z'
    );
  `);

  await migration025AddOutgoingInvoiceTransmissionCycles.up(adapter);

  const conferences = (sqlite.prepare(`
      SELECT id, current_event_id
      FROM outgoing_invoice_conferences
      ORDER BY id
    `).all() as { id: string; current_event_id: string }[]).map((row) => ({
      id: row.id,
      current_event_id: row.current_event_id,
    }));
  assert.deepEqual(conferences, [
    { id: 'conference-pending', current_event_id: 'conference-pending' },
    { id: 'conference-sent', current_event_id: 'conference-sent' },
  ]);
  const items = (sqlite.prepare(`
      SELECT id, transmission_event_id
      FROM outgoing_invoice_items
      ORDER BY id
    `).all() as { id: string; transmission_event_id: string | null }[]).map((row) => ({
      id: row.id,
      transmission_event_id: row.transmission_event_id,
    }));
  assert.deepEqual(items, [
    { id: 'item-pending', transmission_event_id: null },
    { id: 'item-sent', transmission_event_id: 'conference-sent' },
  ]);

  sqlite.exec(`
    UPDATE outgoing_invoice_conferences
    SET current_event_id = 'event-cycle-2', transmission_status = 'pending'
    WHERE id = 'conference-sent';
    UPDATE sync_outbox_events
    SET status = 'failed', updated_at = '2026-08-05T10:02:00.000Z'
    WHERE event_id = 'conference-sent';
  `);
  const status = () =>
    (sqlite.prepare(`
      SELECT transmission_status
      FROM outgoing_invoice_conferences
      WHERE id = 'conference-sent'
    `).get() as { transmission_status: string }).transmission_status;
  assert.equal(status(), 'pending');

  sqlite.exec(`
    INSERT INTO sync_outbox_events (event_id, event_type, status, updated_at)
    VALUES (
      'event-cycle-2', 'outgoing_invoice.conference.submitted', 'pending',
      '2026-08-05T10:03:00.000Z'
    );
  `);
  assert.equal(status(), 'sending');
  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'success', updated_at = '2026-08-05T10:04:00.000Z'
    WHERE event_id = 'event-cycle-2';
  `);
  assert.equal(status(), 'sent');

  sqlite.close();
});
