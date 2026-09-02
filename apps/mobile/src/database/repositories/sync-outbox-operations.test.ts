import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { DatabaseExecutor } from '@/src/database/types';
import {
  claimSyncOutboxBatchInTransaction,
  getNextDeferredSyncOutboxRetryAtInExecutor,
  markSyncOutboxEventFailureInExecutor,
  markSyncOutboxEventSuccessInExecutor,
  recoverAbandonedSyncOutboxEventsInExecutor,
} from './sync-outbox-operations';

function createExecutor(sqlite: DatabaseSync): DatabaseExecutor {
  return {
    execAsync: async (sql) => {
      sqlite.exec(sql);
    },
    runAsync: async (sql, params = []) => {
      const bindValues = (Array.isArray(params) ? params : [params]) as never[];
      const result = sqlite.prepare(sql).run(...bindValues);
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

function createOutbox(): { sqlite: DatabaseSync; executor: DatabaseExecutor } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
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
      attempt_count INTEGER NOT NULL DEFAULT 0,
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
  `);
  return { sqlite, executor: createExecutor(sqlite) };
}

function insertEvent(
  sqlite: DatabaseSync,
  eventId: string,
  status: 'pending' | 'sending' | 'failed' | 'success',
  options: {
    failureClass?: 'none' | 'temporary' | 'permanent';
    attemptCount?: number;
    leaseExpiresAt?: string | null;
    nextAttemptAt?: string | null;
  } = {},
): void {
  const now = '2026-08-03T03:00:00.000Z';
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
      device_id, schema_version, payload_json, payload_hash, status,
      failure_class, attempt_count, next_attempt_at, locked_at, locked_by,
      lease_expires_at, created_at, updated_at
    ) VALUES (?, 'balance.item.recorded', 'balance', 'balance:1:77', 1, 10,
      'device-1', 1, '{"quantity":1}', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    `hash:${eventId}`,
    status,
    options.failureClass ?? 'none',
    options.attemptCount ?? 0,
    options.nextAttemptAt ?? null,
    status === 'sending' ? now : null,
    status === 'sending' ? 'worker-a' : null,
    options.leaseExpiresAt ?? null,
    now,
    now,
  );
}

function claimInput(batchId: string, lockedBy: string, limit = 100) {
  return {
    userId: 10,
    storeId: 1,
    eventTypePrefix: 'balance.',
    aggregateKeyPrefix: 'balance:1:',
    limit,
    batchId,
    lockedBy,
    claimedAt: '2026-08-03T03:00:05.000Z',
    leaseExpiresAt: '2026-08-03T03:02:05.000Z',
  };
}

test('claim real seleciona pending, erros temporario e permanente sem limite de tentativas', async () => {
  const { sqlite, executor } = createOutbox();
  insertEvent(sqlite, 'pending', 'pending');
  insertEvent(sqlite, 'temporary', 'failed', {
    failureClass: 'temporary',
    attemptCount: 8,
  });
  insertEvent(sqlite, 'permanent', 'failed', {
    failureClass: 'permanent',
    attemptCount: 50,
  });
  insertEvent(sqlite, 'success', 'success');

  const claimed = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-1', 'worker-1'),
  );

  assert.deepEqual(
    claimed.map((event) => event.event_id).sort(),
    ['pending', 'permanent', 'temporary'],
  );
  assert.equal(claimed.every((event) => event.status === 'sending'), true);
  assert.equal(claimed.find((event) => event.event_id === 'temporary')?.attempt_count, 9);
  assert.equal(claimed.find((event) => event.event_id === 'permanent')?.attempt_count, 51);
  sqlite.close();
});

test('lease expirado volta a ser elegivel e lease valido permanece exclusivo', async () => {
  const { sqlite, executor } = createOutbox();
  insertEvent(sqlite, 'expired', 'sending', {
    leaseExpiresAt: '2026-08-03T03:00:04.000Z',
  });
  insertEvent(sqlite, 'active', 'sending', {
    leaseExpiresAt: '2026-08-03T03:00:06.000Z',
  });

  assert.equal(
    await recoverAbandonedSyncOutboxEventsInExecutor(
      executor,
      '2026-08-03T03:00:05.000Z',
    ),
    1,
  );
  const firstWorker = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-a', 'worker-a'),
  );
  const secondWorker = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-b', 'worker-b'),
  );

  assert.deepEqual(firstWorker.map((event) => event.event_id), ['expired']);
  assert.equal(secondWorker.length, 0);
  const active = sqlite
    .prepare('SELECT status, locked_by FROM sync_outbox_events WHERE event_id = ?')
    .get('active') as { status: string; locked_by: string };
  assert.deepEqual({ ...active }, { status: 'sending', locked_by: 'worker-a' });
  sqlite.close();
});

test('claim real limita solicitacao 100 a 25 sem descartar o restante', async () => {
  const { sqlite, executor } = createOutbox();
  for (let index = 0; index < 26; index += 1) {
    insertEvent(sqlite, `event-${String(index).padStart(2, '0')}`, 'pending');
  }

  const first = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-1', 'worker-1', 100),
  );
  const second = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-2', 'worker-2', 100),
  );

  assert.equal(first.length, 25);
  assert.equal(second.length, 1);
  assert.equal(new Set([...first, ...second].map((event) => event.event_id)).size, 26);
  sqlite.close();
});

test('confirmacao real por eventId exige evento em sending e persiste metadados', async () => {
  const { sqlite, executor } = createOutbox();
  insertEvent(sqlite, 'confirmed', 'sending', {
    leaseExpiresAt: '2026-08-03T03:02:05.000Z',
  });

  await markSyncOutboxEventSuccessInExecutor(executor, {
    eventId: 'confirmed',
    ackStatus: 'processed',
    receiptId: 'receipt-confirmed',
    processedAt: '2026-08-03T03:00:06.000Z',
    httpStatus: 200,
    updatedAt: '2026-08-03T03:00:06.000Z',
  });

  const row = sqlite.prepare(`
    SELECT status, server_ack_status, server_receipt_id, server_processed_at,
           locked_by, lease_expires_at
    FROM sync_outbox_events WHERE event_id = 'confirmed'
  `).get() as Record<string, unknown>;
  assert.deepEqual({ ...row }, {
    status: 'success',
    server_ack_status: 'processed',
    server_receipt_id: 'receipt-confirmed',
    server_processed_at: '2026-08-03T03:00:06.000Z',
    locked_by: null,
    lease_expires_at: null,
  });
  await assert.rejects(
    markSyncOutboxEventSuccessInExecutor(executor, {
      eventId: 'confirmed',
      ackStatus: 'duplicate',
      receiptId: 'receipt-confirmed',
      processedAt: '2026-08-03T03:00:06.000Z',
      updatedAt: '2026-08-03T03:00:07.000Z',
    }),
    /não estava em sending/,
  );
  sqlite.close();
});

test('falha real preserva elegibilidade sem confirmar metadados de sucesso', async () => {
  const { sqlite, executor } = createOutbox();
  insertEvent(sqlite, 'retryable', 'sending', {
    attemptCount: 8,
    leaseExpiresAt: '2026-08-03T03:02:05.000Z',
  });

  await markSyncOutboxEventFailureInExecutor(executor, {
    eventId: 'retryable',
    failureClass: 'temporary',
    httpStatus: 503,
    errorCode: 'http_transient',
    errorMessage: 'temporario',
    nextAttemptAt: null,
    updatedAt: '2026-08-03T03:00:06.000Z',
  });

  const claimed = await claimSyncOutboxBatchInTransaction(
    executor,
    claimInput('batch-retry', 'worker-retry'),
  );
  assert.deepEqual(claimed.map((event) => event.event_id), ['retryable']);
  assert.equal(claimed[0]?.attempt_count, 9);
  assert.equal(claimed[0]?.server_ack_status, null);
  assert.equal(claimed[0]?.server_receipt_id, null);
  sqlite.close();
});

test('agenda automaticamente o retry futuro mais próximo da outbox', async () => {
  const { sqlite, executor } = createOutbox();
  insertEvent(sqlite, 'later', 'failed', {
    failureClass: 'temporary',
    nextAttemptAt: '2026-08-03T03:10:00.000Z',
  });
  insertEvent(sqlite, 'sooner', 'failed', {
    failureClass: 'temporary',
    nextAttemptAt: '2026-08-03T03:05:00.000Z',
  });
  insertEvent(sqlite, 'ready-now', 'pending');

  assert.equal(
    await getNextDeferredSyncOutboxRetryAtInExecutor(executor),
    '2026-08-03T03:05:00.000Z',
  );
  sqlite.close();
});
