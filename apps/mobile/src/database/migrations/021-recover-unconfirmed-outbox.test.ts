import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration020CreateTransmissionJobs } from './020-transmission-jobs';
import { migration021RecoverUnconfirmedOutbox } from './021-recover-unconfirmed-outbox';

test('migration 021 recupera somente eventos sem confirmacao e preserva sucessos', async () => {
  const executed: string[] = [];
  const db = {
    execAsync: async (sql: string) => executed.push(sql),
  } as unknown as SQLiteDatabase;

  await migration021RecoverUnconfirmedOutbox.up(db);
  const sql = executed.join('\n');

  assert.match(sql, /status = 'sending'/);
  assert.match(sql, /failure_class = 'permanent'/);
  assert.match(sql, /status = 'retry'/);
  assert.match(sql, /outbox\.status <> 'success'/);
  assert.match(sql, /idx_sync_outbox_retry_eligible/);
  assert.doesNotMatch(sql, /DELETE FROM sync_outbox_events/);
  assert.doesNotMatch(sql, /DROP TABLE/);
});

test('migration 021 preserva dados existentes e pode executar duas vezes', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => {
      sqlite.exec(sql);
    },
  } as unknown as SQLiteDatabase;
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      batch_id TEXT,
      event_type TEXT NOT NULL,
      aggregate_key TEXT NOT NULL,
      store_id INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL,
      next_attempt_at TEXT,
      locked_at TEXT,
      locked_by TEXT,
      lease_expires_at TEXT,
      server_ack_status TEXT,
      server_receipt_id TEXT,
      server_processed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  await migration020CreateTransmissionJobs.up(db);
  const insertOutbox = sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, payload_json, payload_hash,
      status, failure_class, created_at, updated_at, locked_at, locked_by,
      lease_expires_at, server_ack_status, server_receipt_id, server_processed_at
    ) VALUES (?, 'balance.item.recorded', 'balance:1:77', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = '2026-08-02T03:00:00.000Z';
  const insert = (
    eventId: string,
    status: string,
    failureClass: string,
    lockedAt: string | null = null,
    lockedBy: string | null = null,
    leaseExpiresAt: string | null = null,
  ) => insertOutbox.run(
    eventId,
    JSON.stringify({ eventId, quantity: 1 }),
    `hash:${eventId}`,
    status,
    failureClass,
    now,
    now,
    lockedAt,
    lockedBy,
    leaseExpiresAt,
    status === 'success' ? 'processed' : null,
    status === 'success' ? `receipt:${eventId}` : null,
    status === 'success' ? now : null,
  );
  insert('success', 'success', 'none');
  insert('sending', 'sending', 'none', now, 'worker', now);
  insert('permanent', 'failed', 'permanent');
  insert('pending', 'pending', 'none');
  insert('terminal-orphan', 'failed', 'temporary');
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at
    ) VALUES ('job', 'balance', 'Balanço', 'balance.', 'running', 1, 1, 1, ?, ?)
  `).run(now, now);
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at
    ) VALUES ('terminal-job', 'balance', 'BalanÃ§o', 'balance.', 'success', 1, 1, 1, ?, ?)
  `).run(now, now);
  sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status, created_at, updated_at
    ) VALUES ('terminal-job', 'terminal-orphan', 'terminal-orphan', 'balance', 'pending', ?, ?)
  `).run(now, now);
  sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status, created_at, updated_at
    ) VALUES ('job', 'sending', 'sending', 'balance', 'transmitting', ?, ?)
  `).run(now, now);

  await migration021RecoverUnconfirmedOutbox.up(db);
  await migration021RecoverUnconfirmedOutbox.up(db);

  const rows = sqlite
    .prepare('SELECT event_id, status, failure_class FROM sync_outbox_events ORDER BY event_id')
    .all() as { event_id: string; status: string; failure_class: string }[];
  assert.deepEqual(rows.map((row) => ({ ...row })), [
    { event_id: 'pending', status: 'pending', failure_class: 'none' },
    { event_id: 'permanent', status: 'failed', failure_class: 'temporary' },
    { event_id: 'sending', status: 'pending', failure_class: 'none' },
    { event_id: 'success', status: 'success', failure_class: 'none' },
    { event_id: 'terminal-orphan', status: 'failed', failure_class: 'temporary' },
  ]);
  const preserved = sqlite
    .prepare(`
      SELECT event_id, payload_json, payload_hash, server_ack_status,
             server_receipt_id, server_processed_at
      FROM sync_outbox_events
      ORDER BY event_id
    `)
    .all() as {
      event_id: string;
      payload_json: string;
      payload_hash: string;
      server_ack_status: string | null;
      server_receipt_id: string | null;
      server_processed_at: string | null;
    }[];
  for (const row of preserved) {
    assert.equal(row.payload_json, JSON.stringify({ eventId: row.event_id, quantity: 1 }));
    assert.equal(row.payload_hash, `hash:${row.event_id}`);
  }
  assert.deepEqual(
    { ...preserved.find((row) => row.event_id === 'success') },
    {
      event_id: 'success',
      payload_json: JSON.stringify({ eventId: 'success', quantity: 1 }),
      payload_hash: 'hash:success',
      server_ack_status: 'processed',
      server_receipt_id: 'receipt:success',
      server_processed_at: now,
    },
  );
  const recoveredJob = sqlite
    .prepare('SELECT status, execution_id, lock_expires_at FROM transmission_jobs')
    .get() as { status: string; execution_id: string | null; lock_expires_at: string | null };
  assert.deepEqual(
    { ...recoveredJob },
    { status: 'retry', execution_id: null, lock_expires_at: null },
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT status FROM transmission_job_items WHERE job_id = 'job'
    `).get() as { status: string }).status,
    'retry',
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT status FROM transmission_job_items
      WHERE job_id = 'terminal-job'
    `).get() as { status: string }).status,
    'cancelled',
  );
  sqlite.close();
});
