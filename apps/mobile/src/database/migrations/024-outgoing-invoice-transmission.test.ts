import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration022CreateOutgoingInvoiceFoundation } from './022-outgoing-invoice-foundation';
import { migration024AddOutgoingInvoiceTransmission } from './024-outgoing-invoice-transmission';

function createAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
}

test('migration 024 acompanha somente o ACK do outbox para confirmar a NF Saida', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE auth_users (id INTEGER PRIMARY KEY NOT NULL);');
  sqlite.exec('INSERT INTO auth_users (id) VALUES (1);');
  sqlite.exec(`
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  await migration022CreateOutgoingInvoiceFoundation.up(createAdapter(sqlite));
  await migration024AddOutgoingInvoiceTransmission.up(createAdapter(sqlite));

  sqlite.exec(`
    INSERT INTO outgoing_invoice_conferences (
      id, user_id, store_id, invoice_password, transmission_status, created_at, updated_at
    ) VALUES (
      'event-nf-1', 1, 7, '00123', 'pending',
      '2026-08-04T10:00:00.000Z', '2026-08-04T10:00:00.000Z'
    );
    INSERT INTO sync_outbox_events (event_id, event_type, status, updated_at)
    VALUES (
      'event-nf-1', 'outgoing_invoice.conference.submitted', 'pending',
      '2026-08-04T10:01:00.000Z'
    );
  `);

  const status = () =>
    (sqlite.prepare(`
      SELECT transmission_status
      FROM outgoing_invoice_conferences
      WHERE id = 'event-nf-1'
    `).get() as { transmission_status: string }).transmission_status;

  assert.equal(status(), 'sending');
  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'failed', updated_at = '2026-08-04T10:02:00.000Z'
    WHERE event_id = 'event-nf-1';
  `);
  assert.equal(status(), 'failed');
  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'success', updated_at = '2026-08-04T10:03:00.000Z'
    WHERE event_id = 'event-nf-1';
  `);
  assert.equal(status(), 'sent');
  assert.equal(
    (sqlite.prepare('SELECT COUNT(*) AS total FROM outgoing_invoice_conferences').get() as {
      total: number;
    }).total,
    1,
  );

  sqlite.close();
});
