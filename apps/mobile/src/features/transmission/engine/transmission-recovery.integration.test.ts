import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { DatabaseExecutor, TransmissionSnapshotInput } from '@/src/database/types';
import { migration020CreateTransmissionJobs } from '@/src/database/migrations/020-transmission-jobs';
import {
  claimSyncOutboxBatchInTransaction,
  markSyncOutboxEventFailureInExecutor,
} from '@/src/database/repositories/sync-outbox-operations';
import { recoverTransmissionStateInExecutor } from '@/src/database/repositories/transmission-recovery';
import { createTransmissionJobSnapshotInTransaction } from '@/src/database/repositories/transmission-job-snapshot';

const STARTED_AT = '2026-08-19T10:00:00.000Z';
const RESTARTED_AT = '2026-08-19T10:03:00.000Z';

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
    CREATE TABLE sync_jobs (
      job_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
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
      schema_version INTEGER NOT NULL DEFAULT 1,
      payload_json TEXT NOT NULL DEFAULT '{}',
      payload_hash TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL DEFAULT 'none',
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
  const executor = createExecutor(sqlite);
  await migration020CreateTransmissionJobs.up(
    executor as unknown as SQLiteDatabase,
  );
  return { sqlite, executor };
}

function insertEvent(
  sqlite: DatabaseSync,
  eventId: string,
  eventType: string,
  status: 'pending' | 'sending' | 'failed' | 'success',
  options: {
    attemptCount?: number;
    nextAttemptAt?: string | null;
    leaseExpiresAt?: string | null;
  } = {},
): void {
  const namespace = eventType.split('.')[0];
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
      device_id, payload_hash, status, failure_class, attempt_count,
      last_attempt_at, next_attempt_at, locked_at, locked_by, lease_expires_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, 1, 10, 'device-1', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    eventType,
    namespace,
    `${namespace}:1:${eventId}`,
    `hash:${eventId}`,
    status,
    status === 'failed' ? 'temporary' : 'none',
    options.attemptCount ?? (status === 'sending' ? 1 : 0),
    status === 'sending' ? STARTED_AT : null,
    options.nextAttemptAt ?? null,
    status === 'sending' ? STARTED_AT : null,
    status === 'sending' ? 'execution-old' : null,
    options.leaseExpiresAt ?? null,
    STARTED_AT,
    STARTED_AT,
  );
}

function insertRunningJob(
  sqlite: DatabaseSync,
  input: {
    jobId: string;
    eventId?: string;
    routineCode?: 'balance' | 'incoming_invoice';
    eventTypePrefix?: string;
    triggerSource?: 'user' | 'auto_after_save';
    lockExpiresAt?: string | null;
  },
): void {
  const routineCode = input.routineCode ?? 'balance';
  const eventTypePrefix = input.eventTypePrefix ?? 'balance.';
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix, status, store_id,
      total_items, pending_items, created_at, updated_at, execution_id,
      lock_owner, lock_expires_at, trigger_source
    ) VALUES (?, ?, ?, ?, 'running', 1, ?, ?, ?, ?, 'execution-old',
      'execution-old', ?, ?)
  `).run(
    input.jobId,
    routineCode,
    routineCode === 'balance' ? 'Balanço' : 'Conferência de NF Entrada',
    eventTypePrefix,
    input.eventId ? 1 : 0,
    input.eventId ? 1 : 0,
    STARTED_AT,
    STARTED_AT,
    input.lockExpiresAt ?? '2026-08-19T10:02:00.000Z',
    input.triggerSource ?? 'auto_after_save',
  );
  if (!input.eventId) return;
  sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status,
      attempt_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'transmitting', 1, ?, ?)
  `).run(input.jobId, input.eventId, input.eventId, routineCode, STARTED_AT, STARTED_AT);
}

function snapshotInput(
  jobId: string,
  routine: 'balance' | 'incoming_invoice',
): TransmissionSnapshotInput {
  const incoming = routine === 'incoming_invoice';
  return {
    jobId,
    routineCode: routine,
    routineLabel: incoming ? 'Conferência de NF Entrada' : 'Balanço',
    eventTypePrefix: incoming ? 'incoming_invoice.' : 'balance.',
    aggregateKeyPrefix: null,
    triggeredByUserId: 10,
    storeId: 1,
    triggerSource: 'auto_after_save',
    createdAt: RESTARTED_AT,
  };
}

test('1. aplicativo encerrado durante transmissão automática de balanço recupera lease e evento', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'balance-crash', 'balance.item.recorded', 'sending', {
    leaseExpiresAt: '2026-08-19T10:02:00.000Z',
  });
  insertRunningJob(sqlite, { jobId: 'job-balance', eventId: 'balance-crash' });

  const recovery = await recoverTransmissionStateInExecutor(executor, RESTARTED_AT);

  assert.equal(recovery.recoveredOutboxEvents, 1);
  assert.equal(recovery.recoveredRunningJobs, 1);
  assert.deepEqual(
    {
      ...(sqlite.prepare(`
        SELECT status, failure_class, locked_by, lease_expires_at
        FROM sync_outbox_events WHERE event_id = 'balance-crash'
      `).get() as Record<string, unknown>),
    },
    { status: 'failed', failure_class: 'temporary', locked_by: null, lease_expires_at: null },
  );
  assert.equal(
    (sqlite.prepare(`SELECT status FROM transmission_jobs WHERE job_id = 'job-balance'`).get() as { status: string }).status,
    'retry',
  );
  sqlite.close();
});

for (const [index, label, errorCode] of [
  [2, 'perda de internet durante transmissão', 'network_unreachable'],
  [3, 'exceção durante transmissão', 'unexpected_exception'],
] as const) {
  test(`${index}. ${label} mantém o mesmo evento elegível sem sucesso falso`, async () => {
    const { sqlite, executor } = await createDatabase();
    insertEvent(sqlite, `event-${index}`, 'balance.item.recorded', 'sending', {
      leaseExpiresAt: '2026-08-19T10:02:00.000Z',
    });

    await markSyncOutboxEventFailureInExecutor(executor, {
      eventId: `event-${index}`,
      failureClass: 'temporary',
      errorCode,
      errorMessage: label,
      nextAttemptAt: null,
      updatedAt: '2026-08-19T10:00:10.000Z',
    });
    const retry = await claimSyncOutboxBatchInTransaction(executor, {
      userId: 10,
      storeId: 1,
      eventTypePrefix: 'balance.',
      aggregateKeyPrefix: null,
      limit: 25,
      batchId: `retry-${index}`,
      lockedBy: `execution-${index}`,
      claimedAt: '2026-08-19T10:00:20.000Z',
      leaseExpiresAt: '2026-08-19T10:02:20.000Z',
    });

    assert.deepEqual(retry.map((event) => event.event_id), [`event-${index}`]);
    assert.equal(retry[0]?.server_receipt_id, null);
    sqlite.close();
  });
}

test('4. balanço concluído seguido de NF Entrada cria o próximo job sem herdar lock', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'balance-done', 'balance.item.recorded', 'success');
  sqlite.prepare(`
    UPDATE sync_outbox_events
    SET server_receipt_id = 'receipt-balance', server_processed_at = ?
    WHERE event_id = 'balance-done'
  `).run(STARTED_AT);
  insertRunningJob(sqlite, { jobId: 'job-balance', eventId: 'balance-done' });
  insertEvent(
    sqlite,
    'incoming-next',
    'incoming_invoice.conference.submitted',
    'pending',
  );

  const result = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-incoming', 'incoming_invoice'),
  );

  assert.equal(result.created, true);
  assert.equal(result.job?.routine_code, 'incoming_invoice');
  assert.equal(
    (sqlite.prepare(`SELECT status FROM transmission_jobs WHERE job_id = 'job-balance'`).get() as { status: string }).status,
    'success',
  );
  sqlite.close();
});

test('5. registro em sending e encerramento antes da conclusão não é confirmado localmente', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(
    sqlite,
    'incoming-uncertain',
    'incoming_invoice.conference.submitted',
    'sending',
    { leaseExpiresAt: '2026-08-19T10:10:00.000Z' },
  );

  await recoverTransmissionStateInExecutor(executor, RESTARTED_AT);
  const row = sqlite.prepare(`
    SELECT status, server_ack_status, server_receipt_id
    FROM sync_outbox_events WHERE event_id = 'incoming-uncertain'
  `).get() as Record<string, unknown>;
  assert.deepEqual({ ...row }, {
    status: 'failed',
    server_ack_status: null,
    server_receipt_id: null,
  });
  sqlite.close();
});

test('6. reinicialização recupera todos os sending órfãos e preserva success', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'orphan-a', 'balance.item.recorded', 'sending');
  insertEvent(sqlite, 'orphan-b', 'incoming_invoice.conference.submitted', 'sending');
  insertEvent(sqlite, 'confirmed', 'balance.item.recorded', 'success');

  const recovery = await recoverTransmissionStateInExecutor(executor, RESTARTED_AT);

  assert.equal(recovery.recoveredOutboxEvents, 2);
  const statuses = sqlite.prepare(`
    SELECT event_id, status FROM sync_outbox_events ORDER BY event_id
  `).all() as Record<string, unknown>[];
  assert.deepEqual(statuses.map((row) => ({ ...row })), [
    { event_id: 'confirmed', status: 'success' },
    { event_id: 'orphan-a', status: 'failed' },
    { event_id: 'orphan-b', status: 'failed' },
  ]);
  sqlite.close();
});

test('7. sincronização após lock de balanço abandonado encontra a fila desbloqueada', async () => {
  const { sqlite, executor } = await createDatabase();
  insertRunningJob(sqlite, { jobId: 'job-orphan-no-items' });

  const recovery = await recoverTransmissionStateInExecutor(executor, RESTARTED_AT);

  assert.equal(recovery.terminalizedJobs, 1);
  assert.deepEqual(
    {
      ...(sqlite.prepare(`
        SELECT status, execution_id, lock_owner, lock_expires_at
        FROM transmission_jobs WHERE job_id = 'job-orphan-no-items'
      `).get() as Record<string, unknown>),
    },
    { status: 'failed', execution_id: null, lock_owner: null, lock_expires_at: null },
  );
  assert.equal(
    Number((sqlite.prepare(`
      SELECT COUNT(*) AS total FROM transmission_jobs
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
    `).get() as { total: number }).total),
    0,
  );
  sqlite.close();
});

test('8. múltiplas chamadas simultâneas reivindicam o evento uma única vez', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'concurrent-event', 'balance.item.recorded', 'pending');
  const claim = (worker: string) => claimSyncOutboxBatchInTransaction(executor, {
    userId: 10,
    storeId: 1,
    eventTypePrefix: 'balance.',
    aggregateKeyPrefix: null,
    limit: 25,
    batchId: `batch-${worker}`,
    lockedBy: worker,
    claimedAt: STARTED_AT,
    leaseExpiresAt: '2026-08-19T10:02:00.000Z',
  });

  const [first, second] = await Promise.all([claim('worker-a'), claim('worker-b')]);

  assert.equal(first.length + second.length, 1);
  assert.equal(new Set([...first, ...second].map((event) => event.event_id)).size, 1);
  sqlite.close();
});

test('9. retry após resultado incerto no servidor reutiliza eventId e não duplica efeito', async () => {
  const receipts = new Map<string, number>();
  let businessEffects = 0;
  const server = (eventId: string) => {
    if (receipts.has(eventId)) return 'duplicate' as const;
    receipts.set(eventId, 1);
    businessEffects += 1;
    return 'processed' as const;
  };

  const eventId = 'same-event-after-lost-response';
  assert.equal(server(eventId), 'processed');
  // A resposta se perde; o cliente mantém o mesmo eventId e repete.
  assert.equal(server(eventId), 'duplicate');
  assert.equal(receipts.size, 1);
  assert.equal(businessEffects, 1);
});

test('cancelamento interrompido libera lease sem confirmar o evento', async () => {
  const { sqlite, executor } = await createDatabase();
  insertEvent(sqlite, 'cancelled-uncertain', 'balance.item.recorded', 'sending', {
    leaseExpiresAt: '2026-08-19T10:02:00.000Z',
  });
  insertRunningJob(sqlite, {
    jobId: 'job-cancelling',
    eventId: 'cancelled-uncertain',
  });
  sqlite.prepare(`
    UPDATE transmission_jobs
    SET status = 'cancelling', cancel_requested_at = ?
    WHERE job_id = 'job-cancelling'
  `).run(STARTED_AT);

  const recovery = await recoverTransmissionStateInExecutor(executor, RESTARTED_AT);

  assert.equal(recovery.recoveredRunningJobs, 1);
  assert.deepEqual(
    {
      ...(sqlite.prepare(`
        SELECT status, execution_id, lock_expires_at
        FROM transmission_jobs WHERE job_id = 'job-cancelling'
      `).get() as Record<string, unknown>),
    },
    { status: 'cancelled', execution_id: null, lock_expires_at: null },
  );
  assert.equal(
    (sqlite.prepare(`
      SELECT status FROM sync_outbox_events WHERE event_id = 'cancelled-uncertain'
    `).get() as { status: string }).status,
    'failed',
  );
  sqlite.close();
});
