import { deleteOperationalHistoryInExecutor, operationalHistoryTables } from './operational-history-removal';
import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { DatabaseExecutor } from '@/src/database/types';
import { migration020CreateTransmissionJobs } from '@/src/database/migrations/020-transmission-jobs';
import {
  deleteBalanceEntryWithOutboxInExecutor,
} from './balance-removal-operations';

function createExecutor(sqlite: DatabaseSync): DatabaseExecutor {
  return {
    execAsync: async (sql) => sqlite.exec(sql),
    runAsync: async (sql, params = []) => {
      const result = sqlite.prepare(sql).run(
        ...((Array.isArray(params) ? params : [params]) as never[]),
      );
      return {
        lastInsertRowId: Number(result.lastInsertRowid),
        changes: Number(result.changes),
      };
    },
    getFirstAsync: async (sql, params = []) =>
      (sqlite.prepare(sql).get(
        ...((Array.isArray(params) ? params : [params]) as never[]),
      ) ?? null) as never,
    getAllAsync: async (sql, params = []) =>
      sqlite.prepare(sql).all(
        ...((Array.isArray(params) ? params : [params]) as never[]),
      ) as never,
  };
}

async function createDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE balance_entries (event_id TEXT PRIMARY KEY);
    CREATE TABLE sync_outbox_events (
      event_id TEXT PRIMARY KEY NOT NULL,
      batch_id TEXT,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      aggregate_key TEXT NOT NULL,
      store_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL DEFAULT 'none',
      attempt_count INTEGER NOT NULL DEFAULT 0,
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
  `);
  const executor = createExecutor(sqlite);
  await migration020CreateTransmissionJobs.up(
    executor as unknown as SQLiteDatabase,
  );
  return { sqlite, executor };
}

function insertEvent(
  sqlite: DatabaseSync,
  eventId: string,
  status: 'pending' | 'sending' | 'failed' | 'success',
  attemptCount: number,
): void {
  const now = '2026-08-19T10:00:00.000Z';
  sqlite.prepare('INSERT INTO balance_entries (event_id) VALUES (?)').run(eventId);
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, status, failure_class,
      attempt_count, locked_at, locked_by, lease_expires_at, created_at, updated_at
    ) VALUES (?, 'balance.item.recorded', ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    `balance:1:${eventId}`,
    status,
    status === 'failed' ? 'temporary' : 'none',
    attemptCount,
    status === 'sending' ? now : null,
    status === 'sending' ? 'execution-live' : null,
    status === 'sending' ? '2026-08-19T10:02:00.000Z' : null,
    now,
    now,
  );
}

test('limpeza remove o histórico e preserva envio incerto ou falho já tentado', async () => {
  for (const [status, attemptCount] of [
    ['sending', 1],
    ['failed', 3],
  ] as const) {
    const { sqlite, executor } = await createDatabase();
    insertEvent(sqlite, `event-${status}`, status, attemptCount);

    await deleteBalanceEntryWithOutboxInExecutor(
      executor,
      `event-${status}`,
      '2026-08-19T10:00:30.000Z',
    );
    assert.equal(
      Number((sqlite.prepare('SELECT COUNT(*) AS total FROM balance_entries').get() as { total: number }).total),
      0,
    );
    assert.equal(
      Number((sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as { total: number }).total),
      1,
    );
    sqlite.close();
  }
});

test('limpeza descarta somente pending nunca tentado e libera job que ficou sem itens', async () => {
  const { sqlite, executor } = await createDatabase();
  const now = '2026-08-19T10:00:00.000Z';
  insertEvent(sqlite, 'event-pending', 'pending', 0);
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at
    ) VALUES ('job-balance', 'balance', 'Balanço', 'balance.', 'pending', 1, 1, 1, ?, ?)
  `).run(now, now);
  sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status, created_at, updated_at
    ) VALUES ('job-balance', 'event-pending', 'event-pending', 'balance', 'pending', ?, ?)
  `).run(now, now);

  await deleteBalanceEntryWithOutboxInExecutor(
    executor,
    'event-pending',
    '2026-08-19T10:00:30.000Z',
  );

  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events').get() as { total: number }).total),
    0,
  );
  assert.equal(
    (sqlite.prepare(`SELECT status FROM transmission_jobs WHERE job_id = 'job-balance'`).get() as { status: string }).status,
    'failed',
  );
  sqlite.close();
});

test('limpeza local de coleta confirmada preserva receipt e ACK da outbox', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'event-success', 'success', 1);
  sqlite.prepare(`
    UPDATE sync_outbox_events
    SET server_receipt_id = 'receipt-success',
        server_processed_at = '2026-08-19T10:00:05.000Z'
    WHERE event_id = 'event-success'
  `).run();

  await deleteBalanceEntryWithOutboxInExecutor(
    executor,
    'event-success',
    '2026-08-19T10:00:30.000Z',
  );

  assert.equal(
    Number((sqlite.prepare('SELECT COUNT(*) AS total FROM balance_entries').get() as { total: number }).total),
    0,
  );
  assert.deepEqual(
    {
      ...(sqlite.prepare(`
        SELECT status, server_receipt_id FROM sync_outbox_events
        WHERE event_id = 'event-success'
      `).get() as Record<string, unknown>),
    },
    { status: 'success', server_receipt_id: 'receipt-success' },
  );
  sqlite.close();
});

test('limpeza aceita coleta legada sem evento de outbox', async () => {
  const { sqlite, executor } = await createDatabase();
  sqlite.prepare('INSERT INTO balance_entries (event_id) VALUES (?)').run('legacy-entry');
  await deleteBalanceEntryWithOutboxInExecutor(executor, 'legacy-entry', '2026-08-19T10:00:30.000Z');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM balance_entries').get()?.total, 0);
  sqlite.close();
});

test('todas as rotinas excluem o histórico em qualquer estado e preservam envios tentados', async () => {
  for (const table of Object.values(operationalHistoryTables)) {
    for (const foreignKeys of ['ON', 'OFF']) {
      const { sqlite, executor } = await createDatabase();
      try {
        sqlite.exec(`
          PRAGMA foreign_keys = ${foreignKeys};
          CREATE TABLE IF NOT EXISTS ${table} (event_id TEXT PRIMARY KEY);
          CREATE TABLE IF NOT EXISTS breakage_entry_dependencies (
            removal_event_id TEXT, addition_event_id TEXT
          );
          CREATE TABLE IF NOT EXISTS loss_entry_dependencies (
            removal_event_id TEXT, addition_event_id TEXT
          );
        `);
        for (const [status, attempts] of [['pending', 0], ['pending', 2], ['sending', 1], ['failed', 3], ['success', 1]] as const) {
          const id = table + '-' + status + '-' + attempts;
          insertEvent(sqlite, id, status, attempts);
          if (table !== 'balance_entries') {
            sqlite.prepare(`INSERT INTO ${table} (event_id) VALUES (?)`).run(id);
          }
          await deleteOperationalHistoryInExecutor(executor, table, [id], '2026-08-19T10:00:30.000Z');
          assert.equal(sqlite.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE event_id = ?`).get(id)?.total, 0);
          const event = sqlite.prepare('SELECT status, attempt_count FROM sync_outbox_events WHERE event_id = ?').get(id);
          if (status === 'pending' && attempts === 0) {
            assert.equal(event, undefined);
          } else {
            assert.deepEqual({ ...event }, { status, attempt_count: attempts });
          }
        }
      } finally {
        sqlite.close();
      }
    }
  }
});

test('excluir a adição do histórico preserva a fila e a dependência capturada pela remoção', async () => {
  const { sqlite, executor } = await createDatabase();
  try {
    sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE breakage_entries (event_id TEXT PRIMARY KEY);
      CREATE TABLE breakage_entry_dependencies (removal_event_id TEXT, addition_event_id TEXT);
    `);
    for (const id of ['addition', 'removal']) {
      insertEvent(sqlite, id, 'pending', 0);
      sqlite.prepare('INSERT INTO breakage_entries VALUES (?)').run(id);
    }
    sqlite.prepare('UPDATE sync_outbox_events SET payload_json = ? WHERE event_id = ?')
      .run(JSON.stringify({ dependsOnEventIds: ['addition'] }), 'removal');
    sqlite.prepare('INSERT INTO breakage_entry_dependencies VALUES (?, ?)').run('removal', 'addition');
    await deleteOperationalHistoryInExecutor(executor, 'breakage_entries', ['addition']);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM breakage_entries WHERE event_id = ?').get('addition')?.total, 0);
    assert.equal(sqlite.prepare('SELECT status FROM sync_outbox_events WHERE event_id = ?').get('addition')?.status, 'pending');
    const pendingRemoval = sqlite.prepare('SELECT payload_json FROM sync_outbox_events WHERE event_id = ?').get('removal');
    assert.deepEqual(JSON.parse(String(pendingRemoval?.payload_json)), { dependsOnEventIds: ['addition'] });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS total FROM breakage_entry_dependencies').get()?.total, 0);
  } finally {
    sqlite.close();
  }
});
