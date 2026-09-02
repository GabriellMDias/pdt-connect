import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { DatabaseExecutor } from '@/src/database/types';
import { migration024AddOutgoingInvoiceTransmission } from '@/src/database/migrations/024-outgoing-invoice-transmission';
import { migration025AddOutgoingInvoiceTransmissionCycles } from '@/src/database/migrations/025-outgoing-invoice-transmission-cycles';
import {
  buildNotaFiscalSaidaOutboxPayload,
  OUTGOING_INVOICE_EVENT_TYPE,
  prepareNotaFiscalSaidaOutboxEventsInTransaction,
} from './nota-fiscal-saida-outbox';

function createExecutor(sqlite: DatabaseSync): DatabaseExecutor {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, params: unknown[] = []) => {
      const result = sqlite.prepare(sql).run(...(params as never[]));
      return {
        lastInsertRowId: Number(result.lastInsertRowid),
        changes: Number(result.changes),
      };
    },
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      (sqlite.prepare(sql).get(...(params as never[])) ?? null) as never,
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      sqlite.prepare(sql).all(...(params as never[])) as never,
  } as unknown as DatabaseExecutor;
}

function createMigrationAdapter(sqlite: DatabaseSync): SQLiteDatabase {
  return {
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string) => sqlite.prepare(sql).all() as never,
  } as unknown as SQLiteDatabase;
}

test('mantem duas coletas do produto 10818 como dois itens do mesmo produto', () => {
  const payload = buildNotaFiscalSaidaOutboxPayload({
    invoicePassword: '00007',
    appVersion: '2.7.0',
    items: [
      {
        product_id: 10818,
        packaging_description: 'UNIDADE',
        quantity_input: 2,
        total_quantity: 4,
        package_count: 2,
      },
      {
        product_id: 10818,
        packaging_description: 'UNIDADE',
        quantity_input: 5,
        total_quantity: 15,
        package_count: 3,
      },
    ],
  });

  assert.deepEqual(payload.items, [
    {
      id_produto: 10818,
      tipoEmbalagem: 'UNIDADE',
      quantidade: 2,
      total: 4,
      qtdembalagem: 2,
    },
    {
      id_produto: 10818,
      tipoEmbalagem: 'UNIDADE',
      quantidade: 5,
      total: 15,
      qtdembalagem: 3,
    },
  ]);
});

test('mantem a NF com erro e reutiliza o mesmo evento em qualquer retry', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    CREATE TABLE device_auth_state (
      id INTEGER PRIMARY KEY NOT NULL,
      authorization_revision INTEGER NOT NULL
    );
    INSERT INTO device_auth_state (id, authorization_revision) VALUES (1, 9);

    CREATE TABLE outgoing_invoice_conferences (
      id TEXT PRIMARY KEY NOT NULL,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      invoice_password TEXT NOT NULL,
      transmission_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE outgoing_invoice_items (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
      id TEXT NOT NULL UNIQUE,
      conference_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      packaging_description TEXT,
      quantity_input REAL NOT NULL,
      total_quantity REAL NOT NULL,
      package_count REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      batch_id TEXT,
      event_type TEXT NOT NULL,
      aggregate_type TEXT NOT NULL,
      aggregate_key TEXT NOT NULL,
      store_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      device_id TEXT NOT NULL,
      authorization_revision INTEGER NOT NULL DEFAULT 0,
      schema_version INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL,
      attempt_count INTEGER NOT NULL,
      last_attempt_at TEXT,
      next_attempt_at TEXT,
      locked_at TEXT,
      locked_by TEXT,
      lease_expires_at TEXT,
      last_http_status INTEGER,
      last_error_code TEXT,
      last_error_message TEXT,
      server_ack_status TEXT,
      server_receipt_id TEXT,
      server_processed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    INSERT INTO outgoing_invoice_conferences (
      id, user_id, store_id, invoice_password, transmission_status, created_at, updated_at
    ) VALUES
      ('event-nf-1', 11, 7, '00123', 'pending', '2026-08-04T10:00:00.000Z', '2026-08-04T10:00:00.000Z'),
      ('event-nf-empty', 11, 7, '999', 'pending', '2026-08-04T10:00:01.000Z', '2026-08-04T10:00:01.000Z');
    INSERT INTO outgoing_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      packaging_description, quantity_input, total_quantity, package_count,
      created_at
    ) VALUES
      ('item-1', 'event-nf-1', 11, 7, 20, 'UNIDADE', 4, 120, 30, '2026-08-04T10:00:02.000Z'),
      ('item-2', 'event-nf-1', 11, 7, 30, 'KG', 1, 2.5, 1, '2026-08-04T10:00:03.000Z');
  `);
  await migration024AddOutgoingInvoiceTransmission.up(createMigrationAdapter(sqlite));
  await migration025AddOutgoingInvoiceTransmissionCycles.up(createMigrationAdapter(sqlite));
  const executor = createExecutor(sqlite);
  const hashInputs: unknown[] = [];

  const first = await prepareNotaFiscalSaidaOutboxEventsInTransaction(executor, {
    userId: 11,
    storeId: 7,
    deviceId: 'device-1',
    appVersion: '2.7.0',
    now: '2026-08-04T10:01:00.000Z',
    buildPayloadHash: async (value) => {
      hashInputs.push(value);
      return 'hash-nf-1';
    },
  });

  assert.deepEqual(first, {
    eventCount: 1,
    createdEvents: 1,
    retriedEvents: 0,
    skippedWithoutItems: 1,
  });
  const outbox = sqlite.prepare(`
    SELECT event_id, event_type, store_id, user_id, authorization_revision,
           schema_version, payload_json, payload_hash, status
    FROM sync_outbox_events
  `).get() as {
    event_id: string;
    event_type: string;
    store_id: number;
    user_id: number;
    authorization_revision: number;
    schema_version: number;
    payload_json: string;
    payload_hash: string;
    status: string;
  };
  assert.equal(outbox.event_id, 'event-nf-1');
  assert.equal(outbox.event_type, OUTGOING_INVOICE_EVENT_TYPE);
  assert.equal(outbox.store_id, 7);
  assert.equal(outbox.user_id, 11);
  assert.equal(outbox.authorization_revision, 9);
  assert.equal(outbox.schema_version, 4);
  assert.equal(outbox.payload_hash, 'hash-nf-1');
  assert.deepEqual(JSON.parse(outbox.payload_json), {
    senha: '00123',
    appVersion: '2.7.0',
    items: [
      {
        id_produto: 20,
        tipoEmbalagem: 'UNIDADE',
        quantidade: 4,
        total: 120,
        qtdembalagem: 30,
      },
      {
        id_produto: 30,
        tipoEmbalagem: 'KG',
        quantidade: 1,
        total: 2.5,
        qtdembalagem: 1,
      },
    ],
  });
  assert.equal('id_loja' in JSON.parse(outbox.payload_json), false);
  assert.equal('id_usuario' in JSON.parse(outbox.payload_json), false);
  assert.equal((hashInputs[0] as { eventId: string }).eventId, 'event-nf-1');
  assert.deepEqual(
    (sqlite.prepare(`
        SELECT id, transmission_event_id
        FROM outgoing_invoice_items
        WHERE conference_id = 'event-nf-1'
        ORDER BY id
      `).all() as { id: string; transmission_event_id: string | null }[]).map((row) => ({
        id: row.id,
        transmission_event_id: row.transmission_event_id,
      })),
    [
      { id: 'item-1', transmission_event_id: 'event-nf-1' },
      { id: 'item-2', transmission_event_id: 'event-nf-1' },
    ],
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT transmission_status FROM outgoing_invoice_conferences WHERE id = 'event-nf-1'
    `).get() as { transmission_status: string }).transmission_status,
    'sending',
  );

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'failed', failure_class = 'permanent',
        next_attempt_at = '2099-01-01T00:00:00.000Z',
        last_error_message = 'rejeitado', updated_at = '2026-08-04T10:02:00.000Z'
    WHERE event_id = 'event-nf-1';
  `);
  const failedConference = sqlite.prepare(`
    SELECT transmission_status
    FROM outgoing_invoice_conferences
    WHERE id = 'event-nf-1'
  `).get() as { transmission_status: string };
  assert.equal(failedConference.transmission_status, 'failed');
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM outgoing_invoice_items
      WHERE conference_id = 'event-nf-1'
    `).get() as { total: number }).total,
    2,
  );

  const retry = await prepareNotaFiscalSaidaOutboxEventsInTransaction(executor, {
    userId: 11,
    storeId: 7,
    deviceId: 'device-1',
    appVersion: '9.9.9',
    now: '2026-08-04T10:03:00.000Z',
    buildPayloadHash: async () => 'should-not-rebuild',
  });
  assert.deepEqual(retry, {
    eventCount: 1,
    createdEvents: 0,
    retriedEvents: 1,
    skippedWithoutItems: 1,
  });
  const retried = sqlite.prepare(`
    SELECT status, next_attempt_at, payload_json
    FROM sync_outbox_events WHERE event_id = 'event-nf-1'
  `).get() as { status: string; next_attempt_at: string | null; payload_json: string };
  assert.equal(retried.status, 'pending');
  assert.equal(retried.next_attempt_at, null);
  assert.equal(retried.payload_json, outbox.payload_json);
  assert.equal(
    (sqlite.prepare(`
      SELECT transmission_status
      FROM outgoing_invoice_conferences
      WHERE id = 'event-nf-1'
    `).get() as { transmission_status: string }).transmission_status,
    'sending',
  );
  assert.equal(
    (sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as {
      total: number;
    }).total,
    1,
  );

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'success', updated_at = '2026-08-04T10:04:00.000Z'
    WHERE event_id = 'event-nf-1';
  `);
  const afterSuccess = await prepareNotaFiscalSaidaOutboxEventsInTransaction(executor, {
    userId: 11,
    storeId: 7,
    deviceId: 'device-1',
    appVersion: '2.7.0',
    now: '2026-08-04T10:05:00.000Z',
    buildPayloadHash: async () => 'unused',
  });
  assert.equal(afterSuccess.eventCount, 0);
  assert.equal(
    (sqlite.prepare('SELECT COUNT(*) AS total FROM outgoing_invoice_items').get() as {
      total: number;
    }).total,
    2,
  );

  sqlite.exec(`
    UPDATE outgoing_invoice_conferences
    SET current_event_id = 'event-nf-1-cycle-2', transmission_status = 'pending'
    WHERE id = 'event-nf-1';
    INSERT INTO outgoing_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      quantity_input, total_quantity, package_count, transmission_event_id, created_at
    ) VALUES (
      'item-new-cycle', 'event-nf-1', 11, 7, 60,
      1, 5, 1, NULL, '2026-08-04T10:05:01.000Z'
    );
  `);
  const nextCycle = await prepareNotaFiscalSaidaOutboxEventsInTransaction(executor, {
    userId: 11,
    storeId: 7,
    deviceId: 'device-1',
    appVersion: '2.7.0',
    now: '2026-08-04T10:05:02.000Z',
    conferenceId: 'event-nf-1',
    buildPayloadHash: async () => 'hash-nf-1-cycle-2',
  });
  assert.equal(nextCycle.createdEvents, 1);
  const nextCycleOutbox = sqlite.prepare(`
    SELECT event_id, payload_json
    FROM sync_outbox_events
    WHERE event_id = 'event-nf-1-cycle-2'
  `).get() as { event_id: string; payload_json: string };
  assert.equal(nextCycleOutbox.event_id, 'event-nf-1-cycle-2');
  assert.deepEqual(JSON.parse(nextCycleOutbox.payload_json), {
    senha: '00123',
    appVersion: '2.7.0',
    items: [
      {
        id_produto: 60,
        tipoEmbalagem: null,
        quantidade: 1,
        total: 5,
        qtdembalagem: 1,
      },
    ],
  });
  assert.equal(
    (sqlite.prepare(`
      SELECT transmission_event_id
      FROM outgoing_invoice_items
      WHERE id = 'item-new-cycle'
    `).get() as { transmission_event_id: string }).transmission_event_id,
    'event-nf-1-cycle-2',
  );

  sqlite.exec(`
    INSERT INTO outgoing_invoice_conferences (
      id, user_id, store_id, invoice_password, current_event_id,
      transmission_status, created_at, updated_at
    ) VALUES
      ('event-nf-2', 11, 7, '222', 'event-nf-2', 'pending', '2026-08-04T10:06:00.000Z', '2026-08-04T10:06:00.000Z'),
      ('event-nf-3', 11, 7, '333', 'event-nf-3', 'pending', '2026-08-04T10:07:00.000Z', '2026-08-04T10:07:00.000Z');
    INSERT INTO outgoing_invoice_items (
      id, conference_id, user_id, store_id, product_id,
      quantity_input, total_quantity, package_count, created_at
    ) VALUES
      ('item-3', 'event-nf-2', 11, 7, 40, 1, 3, 1, '2026-08-04T10:06:01.000Z'),
      ('item-4', 'event-nf-3', 11, 7, 50, 1, 4, 1, '2026-08-04T10:07:01.000Z');
  `);

  const scoped = await prepareNotaFiscalSaidaOutboxEventsInTransaction(executor, {
    userId: 11,
    storeId: 7,
    deviceId: 'device-1',
    appVersion: '2.7.0',
    now: '2026-08-04T10:08:00.000Z',
    conferenceId: 'event-nf-2',
    buildPayloadHash: async () => 'hash-nf-2',
  });
  assert.deepEqual(scoped, {
    eventCount: 1,
    createdEvents: 1,
    retriedEvents: 0,
    skippedWithoutItems: 0,
  });
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE event_id = 'event-nf-2'
    `).get() as { total: number }).total,
    1,
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total
      FROM sync_outbox_events
      WHERE event_id = 'event-nf-3'
    `).get() as { total: number }).total,
    0,
  );

  sqlite.close();
});
