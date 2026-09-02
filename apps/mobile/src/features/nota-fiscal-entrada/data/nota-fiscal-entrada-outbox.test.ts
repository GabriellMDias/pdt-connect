import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import type { SQLiteDatabase } from "expo-sqlite";
import type { DatabaseExecutor } from "@/src/database/types";
import { migration035AddIncomingInvoiceTransmission } from "@/src/database/migrations/035-incoming-invoice-transmission";
import {
  buildNotaFiscalEntradaOutboxPayload,
  INCOMING_INVOICE_EVENT_TYPE,
  prepareNotaFiscalEntradaOutboxEventsInTransaction,
} from "./nota-fiscal-entrada-outbox";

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

test("transmite quantidade, total e embalagem sem inverter os campos", () => {
  assert.deepEqual(
    buildNotaFiscalEntradaOutboxPayload({
      invoicePassword: "00007",
      palletQuantity: null,
      appVersion: "2.7.0",
      items: [
        {
          id: "item-without-validity",
          product_id: 20,
          barcode: null,
          packaging_description: "UNIDADE",
          quantity: 4,
          total_quantity: 120,
          package_quantity: 30,
          box_weight: 0,
          temperature: null,
          validities: [],
        },
      ],
    }),
    {
      senha: "00007",
      quantidadePaletes: null,
      appVersion: "2.7.0",
      items: [
        {
          id_produto: 20,
          codigobarras: null,
          tipoEmbalagem: "UNIDADE",
          quantidade: 4,
          total: 120,
          qtdembalagem: 30,
          pesoCaixa: 0,
          temperatura: null,
          validades: [],
        },
      ],
    },
  );
});

test("transmite o total líquido e o código de barras associado à coleta", () => {
  const payload = buildNotaFiscalEntradaOutboxPayload({
    invoicePassword: "00007",
    palletQuantity: null,
    appVersion: "2.7.0",
    items: [
      {
        id: "net-item",
        product_id: 20,
        barcode: "7891203069702",
        packaging_description: "KG",
        quantity: 1,
        total_quantity: 9,
        package_quantity: 10,
        box_weight: 0.5,
        temperature: null,
        validities: [],
      },
    ],
  });

  assert.equal(payload.items[0]?.quantidade, 1);
  assert.equal(payload.items[0]?.codigobarras, "7891203069702");
  assert.equal(payload.items[0]?.tipoEmbalagem, "KG");
  assert.equal(payload.items[0]?.total, 9);
  assert.equal(payload.items[0]?.pesoCaixa, 0.5);
  assert.equal(payload.items[0]?.qtdembalagem, 10);
});

test("mantém duas coletas do produto 10818 com os respectivos códigos lidos", () => {
  const payload = buildNotaFiscalEntradaOutboxPayload({
    invoicePassword: "00007",
    palletQuantity: null,
    appVersion: "2.7.0",
    items: [
      {
        id: "item-primary",
        product_id: 10818,
        barcode: "7891203063311",
        packaging_description: "UN",
        quantity: 2,
        total_quantity: 4,
        package_quantity: 2,
        box_weight: 0,
        temperature: null,
        validities: [],
      },
      {
        id: "item-alias",
        product_id: 10818,
        barcode: "7891203069702",
        packaging_description: "UN",
        quantity: 5,
        total_quantity: 15,
        package_quantity: 3,
        box_weight: 0,
        temperature: null,
        validities: [],
      },
    ],
  });

  assert.equal(payload.items.length, 2);
  assert.deepEqual(
    payload.items.map((item) => ({
      id_produto: item.id_produto,
      codigobarras: item.codigobarras,
      tipoEmbalagem: item.tipoEmbalagem,
      quantidade: item.quantidade,
      total: item.total,
      qtdembalagem: item.qtdembalagem,
    })),
    [
      {
        id_produto: 10818,
        codigobarras: "7891203063311",
        tipoEmbalagem: "UN",
        quantidade: 2,
        total: 4,
        qtdembalagem: 2,
      },
      {
        id_produto: 10818,
        codigobarras: "7891203069702",
        tipoEmbalagem: "UN",
        quantidade: 5,
        total: 15,
        qtdembalagem: 3,
      },
    ],
  );
});

test("cria um evento imutável por NF Entrada com itens, temperatura e validades", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE device_auth_state (
      id INTEGER PRIMARY KEY NOT NULL,
      authorization_revision INTEGER NOT NULL
    );
    INSERT INTO device_auth_state (id, authorization_revision) VALUES (1, 9);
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
      barcode TEXT,
      packaging_description TEXT,
      quantity REAL NOT NULL,
      total_quantity REAL NOT NULL,
      package_quantity REAL NOT NULL,
      box_weight REAL NOT NULL,
      temperature REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE incoming_invoice_item_validities (
      local_id INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      conference_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      expiration_date TEXT NOT NULL,
      quantity REAL NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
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
    INSERT INTO incoming_invoice_conferences (
      id, user_id, store_id, invoice_password, pallet_quantity,
      local_status, created_at, updated_at
    ) VALUES (
      'event-incoming-1', 11, 7, '00123', 4,
      'draft', '2026-08-07T10:00:00.000Z', '2026-08-07T10:00:00.000Z'
    );
    INSERT INTO incoming_invoice_items (
      id, conference_id, user_id, store_id, product_id, barcode,
      packaging_description, quantity, total_quantity, package_quantity,
      box_weight, temperature,
      created_at, updated_at
    ) VALUES
      ('item-1', 'event-incoming-1', 11, 7, 20, '07891234567890',
       'KG', 1, 9, 10, 1, -2.5,
       '2026-08-07T10:00:01.000Z', '2026-08-07T10:00:01.000Z'),
      ('item-2', 'event-incoming-1', 11, 7, 30, NULL,
       'UNIDADE', 2, 2, 1, 0, NULL,
       '2026-08-07T10:00:02.000Z', '2026-08-07T10:00:02.000Z');
    INSERT INTO incoming_invoice_item_validities (
      id, conference_id, item_id, user_id, store_id,
      expiration_date, quantity, created_at, updated_at
    ) VALUES
      ('validity-1', 'event-incoming-1', 'item-1', 11, 7,
       '2027-12-31', 4, '2026-08-07T10:00:03.000Z', '2026-08-07T10:00:03.000Z'),
      ('validity-2', 'event-incoming-1', 'item-1', 11, 7,
       '2028-01-31', 5, '2026-08-07T10:00:04.000Z', '2026-08-07T10:00:04.000Z');
  `);
  await migration035AddIncomingInvoiceTransmission.up(
    createMigrationAdapter(sqlite),
  );
  const executor = createExecutor(sqlite);

  const first = await prepareNotaFiscalEntradaOutboxEventsInTransaction(
    executor,
    {
      userId: 11,
      storeId: 7,
      deviceId: "device-1",
      appVersion: "2.7.0",
      now: "2026-08-07T10:01:00.000Z",
      buildPayloadHash: async () => "hash-incoming-1",
    },
  );
  assert.deepEqual(first, {
    eventCount: 1,
    createdEvents: 1,
    retriedEvents: 0,
    skippedWithoutItems: 0,
  });

  const outbox = sqlite
    .prepare(
      `
    SELECT event_id, event_type, store_id, user_id, schema_version, payload_json, status
    FROM sync_outbox_events
  `,
    )
    .get() as {
    event_id: string;
    event_type: string;
    store_id: number;
    user_id: number;
    schema_version: number;
    payload_json: string;
    status: string;
  };
  assert.equal(outbox.event_id, "event-incoming-1");
  assert.equal(outbox.event_type, INCOMING_INVOICE_EVENT_TYPE);
  assert.equal(outbox.store_id, 7);
  assert.equal(outbox.user_id, 11);
  assert.equal(outbox.schema_version, 4);
  assert.deepEqual(JSON.parse(outbox.payload_json), {
    senha: "00123",
    quantidadePaletes: 4,
    appVersion: "2.7.0",
    items: [
      {
        id_produto: 20,
        codigobarras: "07891234567890",
        tipoEmbalagem: "KG",
        quantidade: 1,
        total: 9,
        qtdembalagem: 10,
        pesoCaixa: 1,
        temperatura: -2.5,
        validades: [
          { dataValidade: "2027-12-31", quantidade: 4 },
          { dataValidade: "2028-01-31", quantidade: 5 },
        ],
      },
      {
        id_produto: 30,
        codigobarras: null,
        tipoEmbalagem: "UNIDADE",
        quantidade: 2,
        total: 2,
        qtdembalagem: 1,
        pesoCaixa: 0,
        temperatura: null,
        validades: [],
      },
    ],
  });
  assert.equal("id_loja" in JSON.parse(outbox.payload_json), false);
  assert.equal("id_usuario" in JSON.parse(outbox.payload_json), false);
  assert.equal(
    (
      sqlite
        .prepare(
          `
      SELECT COUNT(*) AS total
      FROM incoming_invoice_items
      WHERE transmission_event_id = 'event-incoming-1'
    `,
        )
        .get() as { total: number }
    ).total,
    2,
  );

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'failed', failure_class = 'temporary',
        last_error_message = 'falha temporária',
        updated_at = '2026-08-07T10:02:00.000Z'
    WHERE event_id = 'event-incoming-1';
  `);
  const retry = await prepareNotaFiscalEntradaOutboxEventsInTransaction(
    executor,
    {
      userId: 11,
      storeId: 7,
      deviceId: "device-1",
      appVersion: "9.9.9",
      now: "2026-08-07T10:03:00.000Z",
      buildPayloadHash: async () => "must-not-rebuild",
    },
  );
  assert.deepEqual(retry, {
    eventCount: 1,
    createdEvents: 0,
    retriedEvents: 1,
    skippedWithoutItems: 0,
  });
  const retried = sqlite
    .prepare(
      `
    SELECT status, payload_json
    FROM sync_outbox_events
    WHERE event_id = 'event-incoming-1'
  `,
    )
    .get() as { status: string; payload_json: string };
  assert.equal(retried.status, "pending");
  assert.equal(retried.payload_json, outbox.payload_json);
  assert.equal(
    (
      sqlite
        .prepare("SELECT COUNT(*) AS total FROM sync_outbox_events")
        .get() as {
        total: number;
      }
    ).total,
    1,
  );

  sqlite.exec(`
    UPDATE sync_outbox_events
    SET status = 'failed', failure_class = 'permanent',
        last_error_message = 'regra rejeitada',
        updated_at = '2026-08-07T10:04:00.000Z'
    WHERE event_id = 'event-incoming-1';
  `);
  const permanentRetry =
    await prepareNotaFiscalEntradaOutboxEventsInTransaction(executor, {
      userId: 11,
      storeId: 7,
      deviceId: "device-1",
      appVersion: "10.0.0",
      now: "2026-08-07T10:05:00.000Z",
      buildPayloadHash: async () => {
        throw new Error("retry não deve recriar o payload");
      },
    });
  assert.deepEqual(permanentRetry, {
    eventCount: 1,
    createdEvents: 0,
    retriedEvents: 1,
    skippedWithoutItems: 0,
  });
  const afterPermanentRetry = sqlite
    .prepare(
      `
    SELECT event_id, status, failure_class, payload_json
    FROM sync_outbox_events
  `,
    )
    .get() as {
    event_id: string;
    status: string;
    failure_class: string;
    payload_json: string;
  };
  assert.equal(afterPermanentRetry.event_id, "event-incoming-1");
  assert.equal(afterPermanentRetry.status, "pending");
  assert.equal(afterPermanentRetry.failure_class, "none");
  assert.equal(afterPermanentRetry.payload_json, outbox.payload_json);
  sqlite.close();
});
