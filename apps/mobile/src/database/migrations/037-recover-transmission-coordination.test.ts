import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration020CreateTransmissionJobs } from './020-transmission-jobs';
import { migration037RecoverTransmissionCoordination } from './037-recover-transmission-coordination';

function createDatabase(): {
  sqlite: DatabaseSync;
  db: SQLiteDatabase;
} {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      batch_id TEXT,
      event_type TEXT NOT NULL,
      aggregate_key TEXT NOT NULL,
      store_id INTEGER NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      payload_hash TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL DEFAULT 'none',
      next_attempt_at TEXT,
      locked_at TEXT,
      locked_by TEXT,
      lease_expires_at TEXT,
      last_error_code TEXT,
      last_error_message TEXT,
      server_receipt_id TEXT,
      server_processed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE incoming_invoice_conferences (
      id TEXT PRIMARY KEY,
      current_event_id TEXT,
      transmission_status TEXT NOT NULL DEFAULT 'pending',
      updated_at TEXT NOT NULL
    );
    CREATE TABLE outgoing_invoice_conferences (
      id TEXT PRIMARY KEY,
      current_event_id TEXT,
      transmission_status TEXT NOT NULL DEFAULT 'pending',
      updated_at TEXT NOT NULL
    );
  `);
  const db = {
    execAsync: async (sql: string) => sqlite.exec(sql),
  } as unknown as SQLiteDatabase;
  return { sqlite, db };
}

test('migration 037 recupera sending e job órfão sem produzir confirmação falsa', async () => {
  const { sqlite, db } = createDatabase();
  await migration020CreateTransmissionJobs.up(db);
  const now = '2026-08-19T10:00:00.000Z';
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, status, failure_class,
      locked_at, locked_by, lease_expires_at, created_at, updated_at
    ) VALUES (
      'event-uncertain', 'incoming_invoice.conference.submitted',
      'incoming-invoice:nf-1', 1, 'sending', 'none', ?, 'execution-old', ?, ?, ?
    )
  `).run(now, now, now, now);
  sqlite.prepare(`
    INSERT INTO incoming_invoice_conferences (
      id, current_event_id, transmission_status, updated_at
    ) VALUES ('nf-1', 'event-uncertain', 'sending', ?)
  `).run(now);
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at, execution_id,
      lock_owner, lock_expires_at
    ) VALUES (
      'job-orphan', 'balance', 'Balanço', 'balance.', 'running', 1,
      1, 1, ?, ?, 'execution-old', 'execution-old', ?
    )
  `).run(now, now, now);

  await migration037RecoverTransmissionCoordination.up(db);
  await migration037RecoverTransmissionCoordination.up(db);

  const outbox = sqlite.prepare(`
    SELECT status, failure_class, locked_by, lease_expires_at,
           server_receipt_id, server_processed_at
    FROM sync_outbox_events WHERE event_id = 'event-uncertain'
  `).get() as Record<string, unknown>;
  assert.deepEqual({ ...outbox }, {
    status: 'failed',
    failure_class: 'temporary',
    locked_by: null,
    lease_expires_at: null,
    server_receipt_id: null,
    server_processed_at: null,
  });
  const job = sqlite.prepare(`
    SELECT status, total_items, pending_items, execution_id, lock_expires_at
    FROM transmission_jobs WHERE job_id = 'job-orphan'
  `).get() as Record<string, unknown>;
  assert.deepEqual({ ...job }, {
    status: 'failed',
    total_items: 0,
    pending_items: 0,
    execution_id: null,
    lock_expires_at: null,
  });
  assert.equal(
    (sqlite.prepare(`
      SELECT transmission_status FROM incoming_invoice_conferences WHERE id = 'nf-1'
    `).get() as { transmission_status: string }).transmission_status,
    'failed',
  );
  sqlite.close();
});

test('migration 037 preserva sucesso confirmado e mantém evento incerto retransmissível', async () => {
  const { sqlite, db } = createDatabase();
  await migration020CreateTransmissionJobs.up(db);
  const now = '2026-08-19T10:00:00.000Z';
  const insert = sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, status, failure_class,
      locked_at, locked_by, lease_expires_at, server_receipt_id,
      server_processed_at, created_at, updated_at
    ) VALUES (?, 'balance.item.recorded', ?, 1, ?, 'none', ?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run(
    'confirmed', 'balance:1:confirmed', 'success', null, null, null,
    'receipt-confirmed', now, now, now,
  );
  insert.run(
    'uncertain', 'balance:1:uncertain', 'sending', now, 'execution-old', now,
    null, null, now, now,
  );
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at, execution_id,
      lock_owner, lock_expires_at
    ) VALUES (
      'job-balance', 'balance', 'Balanço', 'balance.', 'running', 1,
      2, 2, ?, ?, 'execution-old', 'execution-old', ?
    )
  `).run(now, now, now);
  const insertItem = sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status, created_at, updated_at
    ) VALUES ('job-balance', ?, ?, 'balance', 'transmitting', ?, ?)
  `);
  insertItem.run('confirmed', 'confirmed', now, now);
  insertItem.run('uncertain', 'uncertain', now, now);

  await migration037RecoverTransmissionCoordination.up(db);

  const rows = sqlite.prepare(`
    SELECT event_id, status, server_receipt_id
    FROM sync_outbox_events ORDER BY event_id
  `).all() as Record<string, unknown>[];
  assert.deepEqual(rows.map((row) => ({ ...row })), [
    { event_id: 'confirmed', status: 'success', server_receipt_id: 'receipt-confirmed' },
    { event_id: 'uncertain', status: 'failed', server_receipt_id: null },
  ]);
  const items = sqlite.prepare(`
    SELECT event_id, status FROM transmission_job_items ORDER BY event_id
  `).all() as Record<string, unknown>[];
  assert.deepEqual(items.map((row) => ({ ...row })), [
    { event_id: 'confirmed', status: 'transmitted' },
    { event_id: 'uncertain', status: 'retry' },
  ]);
  assert.equal(
    (sqlite.prepare(`
      SELECT status FROM transmission_jobs WHERE job_id = 'job-balance'
    `).get() as { status: string }).status,
    'retry',
  );
  sqlite.close();
});
