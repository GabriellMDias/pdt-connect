import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { DatabaseExecutor, TransmissionSnapshotInput } from '@/src/database/types';
import { migration020CreateTransmissionJobs } from '@/src/database/migrations/020-transmission-jobs';
import { getOldestRetransmittableSyncOutboxEventInExecutor } from './sync-outbox-operations';
import { createTransmissionJobSnapshotInTransaction } from './transmission-job-snapshot';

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

async function createDatabase(): Promise<{
  sqlite: DatabaseSync;
  executor: DatabaseExecutor;
}> {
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
      aggregate_key TEXT NOT NULL,
      store_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      failure_class TEXT NOT NULL DEFAULT 'none',
      attempt_count INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL DEFAULT '{}',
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

function snapshotInput(jobId: string): TransmissionSnapshotInput {
  return {
    jobId,
    routineCode: 'balance',
    routineLabel: 'Balanço',
    eventTypePrefix: 'balance.',
    aggregateKeyPrefix: 'balance:1:',
    triggeredByUserId: 10,
    storeId: 1,
    triggerSource: 'auto_after_save',
    createdAt: '2026-08-03T03:00:05.000Z',
  };
}

function insertOutbox(
  sqlite: DatabaseSync,
  eventId: string,
  status = 'pending',
  nextAttemptAt: string | null = null,
): void {
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, user_id, status, next_attempt_at,
      created_at, updated_at
    ) VALUES (?, 'balance.item.recorded', 'balance:1:77', 1, 10, ?, ?,
      '2026-08-03T03:00:00.000Z', '2026-08-03T03:00:00.000Z')
  `).run(eventId, status, nextAttemptAt);
}

function insertJob(
  sqlite: DatabaseSync,
  jobId: string,
  status: 'running' | 'success',
): void {
  sqlite.prepare(`
    INSERT INTO transmission_jobs (
      job_id, routine_code, routine_label, event_type_prefix,
      aggregate_key_prefix, status, store_id, total_items, pending_items,
      created_at, updated_at
    ) VALUES (?, 'balance', 'Balanço', 'balance.', 'balance:1:', ?, 1, 1, 1,
      '2026-08-03T03:00:00.000Z', '2026-08-03T03:00:00.000Z')
  `).run(jobId, status);
}

test('recuperação de Quebra respeita envio manual e ignora rejeição definitiva', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'manual-breakage');
  insertOutbox(sqlite, 'rejected-breakage', 'failed');
  sqlite.exec(`
    UPDATE sync_outbox_events SET event_type = 'breakage.item.recorded', aggregate_key = 'breakage:1:191:2026-02-04:1';
    UPDATE sync_outbox_events SET payload_json = '{"manualTransmission":true}' WHERE event_id = 'manual-breakage';
    UPDATE sync_outbox_events SET failure_class = 'permanent', attempt_count = 1 WHERE event_id = 'rejected-breakage';
  `);
  const input: TransmissionSnapshotInput = {
    ...snapshotInput('job-breakage'), routineCode: 'breakage', routineLabel: 'Quebra',
    eventTypePrefix: 'breakage.', aggregateKeyPrefix: null,
  };
  assert.equal(await getOldestRetransmittableSyncOutboxEventInExecutor(executor, input.createdAt), null);
  assert.equal((await createTransmissionJobSnapshotInTransaction(executor, input)).job, null);
  const manual = await createTransmissionJobSnapshotInTransaction(executor, { ...input, triggerSource: 'user' });
  assert.equal(manual.job?.total_items, 1);
  assert.equal(sqlite.prepare('SELECT event_id FROM transmission_job_items').get()?.event_id, 'manual-breakage');
  sqlite.close();
});

test('Perda manual é isolada da fila automática e da rotina de Quebra', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'manual-loss');
  insertOutbox(sqlite, 'auto-breakage');
  sqlite.exec(`
    UPDATE sync_outbox_events SET event_type = 'loss.item.recorded',
      aggregate_key = 'loss:1:191:2026-02-04:1', payload_json = '{"manualTransmission":true}'
      WHERE event_id = 'manual-loss';
    UPDATE sync_outbox_events SET event_type = 'breakage.item.recorded'
      WHERE event_id = 'auto-breakage';
  `);
  const input: TransmissionSnapshotInput = {
    ...snapshotInput('job-loss'), routineCode: 'loss', routineLabel: 'Perda',
    eventTypePrefix: 'loss.', aggregateKeyPrefix: null,
  };
  assert.equal(
    (await getOldestRetransmittableSyncOutboxEventInExecutor(executor, input.createdAt))?.event_id,
    'auto-breakage',
  );
  assert.equal((await createTransmissionJobSnapshotInTransaction(executor, input)).job, null);
  const manual = await createTransmissionJobSnapshotInTransaction(executor, { ...input, triggerSource: 'user' });
  assert.equal(manual.job?.total_items, 1);
  assert.equal(sqlite.prepare('SELECT event_id FROM transmission_job_items').get()?.event_id, 'manual-loss');
  sqlite.close();
});

function insertJobItem(
  sqlite: DatabaseSync,
  jobId: string,
  eventId: string,
  status: 'pending' | 'transmitting',
): void {
  sqlite.prepare(`
    INSERT INTO transmission_job_items (
      job_id, local_item_id, event_id, routine_code, status,
      created_at, updated_at
    ) VALUES (?, 'balance:1:77', ?, 'balance', ?,
      '2026-08-03T03:00:00.000Z', '2026-08-03T03:00:00.000Z')
  `).run(jobId, eventId, status);
}

test('evento órfão é recuperado e evento novo é anexado ao mesmo snapshot persistido', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'event-existing', 'sending');
  insertOutbox(sqlite, 'event-new');
  insertJob(sqlite, 'job-active', 'running');
  insertJobItem(sqlite, 'job-active', 'event-existing', 'transmitting');

  const result = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-unused'),
  );

  assert.equal(result.created, false);
  assert.equal(result.job?.job_id, 'job-active');
  assert.equal(result.job?.total_items, 2);
  const items = sqlite
    .prepare('SELECT event_id, status FROM transmission_job_items ORDER BY event_id')
    .all() as { event_id: string; status: string }[];
  assert.deepEqual(items.map((item) => ({ ...item })), [
    { event_id: 'event-existing', status: 'retry' },
    { event_id: 'event-new', status: 'pending' },
  ]);
  sqlite.close();
});

test('bootstrap com outbox pendente cria job recuperavel sem recriar eventId', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'event-bootstrap');

  const result = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-bootstrap'),
  );

  assert.equal(result.created, true);
  assert.equal(result.job?.status, 'pending');
  assert.equal(
    (sqlite.prepare('SELECT event_id FROM transmission_job_items').get() as {
      event_id: string;
    }).event_id,
    'event-bootstrap',
  );
  assert.equal(
    (sqlite.prepare('SELECT event_id FROM sync_outbox_events').get() as {
      event_id: string;
    }).event_id,
    'event-bootstrap',
  );
  sqlite.close();
});

test('job terminal com item ativo nao confirma nem perde a outbox e cria novo job', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'event-orphan', 'failed');
  insertJob(sqlite, 'job-terminal', 'success');
  insertJobItem(sqlite, 'job-terminal', 'event-orphan', 'pending');

  const result = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-recovery'),
  );

  assert.equal(result.created, true);
  assert.equal(result.job?.job_id, 'job-recovery');
  assert.equal(
    (sqlite.prepare('SELECT status FROM sync_outbox_events').get() as { status: string })
      .status,
    'failed',
  );
  const items = sqlite
    .prepare('SELECT job_id, status FROM transmission_job_items ORDER BY job_id')
    .all() as { job_id: string; status: string }[];
  assert.deepEqual(items.map((item) => ({ ...item })), [
    { job_id: 'job-recovery', status: 'pending' },
    { job_id: 'job-terminal', status: 'cancelled' },
  ]);
  sqlite.close();
});

test('job de uma rotina nao abandona outro escopo e a fila encadeia ate zerar jobs ativos', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(sqlite, 'event-balance');
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, user_id, status,
      created_at, updated_at
    ) VALUES ('event-rupture', 'rupture.item.reported', 'rupture:1', 1, 10,
      'pending', '2026-08-03T03:00:01.000Z', '2026-08-03T03:00:01.000Z')
  `).run();

  const balance = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-balance'),
  );
  assert.equal(balance.job?.job_id, 'job-balance');

  const blockedRupture = await createTransmissionJobSnapshotInTransaction(
    executor,
    {
      ...snapshotInput('job-rupture-blocked'),
      routineCode: 'rupture',
      routineLabel: 'Ruptura',
      eventTypePrefix: 'rupture.',
      aggregateKeyPrefix: 'rupture:',
    },
  );
  assert.equal(blockedRupture.created, false);
  assert.equal(blockedRupture.job?.job_id, 'job-balance');
  assert.equal(
    Number(
      (sqlite.prepare(`
        SELECT COUNT(*) AS total FROM transmission_job_items
        WHERE event_id = 'event-rupture'
      `).get() as { total: number }).total,
    ),
    0,
  );

  sqlite.exec(`
    UPDATE sync_outbox_events SET status = 'success' WHERE event_id = 'event-balance';
    UPDATE transmission_job_items SET status = 'transmitted'
      WHERE job_id = 'job-balance';
    UPDATE transmission_jobs SET status = 'success', pending_items = 0,
      transmitted_items = total_items, completed_at = '2026-08-03T03:00:02.000Z'
      WHERE job_id = 'job-balance';
  `);

  const rupture = await createTransmissionJobSnapshotInTransaction(
    executor,
    {
      ...snapshotInput('job-rupture'),
      routineCode: 'rupture',
      routineLabel: 'Ruptura',
      eventTypePrefix: 'rupture.',
      aggregateKeyPrefix: 'rupture:',
    },
  );
  assert.equal(rupture.created, true);
  assert.equal(rupture.job?.job_id, 'job-rupture');
  assert.equal(
    (sqlite.prepare(`
      SELECT event_id FROM transmission_job_items WHERE job_id = 'job-rupture'
    `).get() as { event_id: string }).event_id,
    'event-rupture',
  );

  sqlite.exec(`
    UPDATE sync_outbox_events SET status = 'success' WHERE event_id = 'event-rupture';
    UPDATE transmission_job_items SET status = 'transmitted'
      WHERE job_id = 'job-rupture';
    UPDATE transmission_jobs SET status = 'success', pending_items = 0,
      transmitted_items = total_items, completed_at = '2026-08-03T03:00:03.000Z'
      WHERE job_id = 'job-rupture';
  `);
  const activeJobs = Number(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total FROM transmission_jobs
      WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
    `).get() as { total: number }).total,
  );
  const stuckItems = Number(
    (sqlite.prepare(`
      SELECT COUNT(*) AS total FROM transmission_job_items item
      JOIN transmission_jobs job ON job.job_id = item.job_id
      WHERE job.status IN ('success', 'partial_success', 'failed', 'cancelled')
        AND item.status IN ('pending', 'transmitting', 'retry')
    `).get() as { total: number }).total,
  );
  assert.equal(activeJobs, 0);
  assert.equal(stuckItems, 0);
  sqlite.close();
});

test('evento em backoff nao entra no snapshot e nao bloqueia outro evento elegivel', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(
    sqlite,
    'event-poison',
    'failed',
    '2026-08-03T04:00:00.000Z',
  );
  insertOutbox(sqlite, 'event-valid');

  const result = await createTransmissionJobSnapshotInTransaction(
    executor,
    snapshotInput('job-valid'),
  );

  assert.equal(result.created, true);
  const items = sqlite
    .prepare('SELECT event_id FROM transmission_job_items ORDER BY event_id')
    .all() as { event_id: string }[];
  assert.deepEqual(items.map((item) => item.event_id), ['event-valid']);
  sqlite.close();
});

test('seletor de recuperacao ignora poison em backoff e escolhe outra rotina elegivel', async () => {
  const { sqlite, executor } = await createDatabase();
  insertOutbox(
    sqlite,
    'event-poison',
    'failed',
    '2026-08-03T04:00:00.000Z',
  );
  sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_key, store_id, user_id, status,
      next_attempt_at, created_at, updated_at
    ) VALUES (
      'event-rupture', 'rupture.item.reported', 'rupture:1', 1, 10, 'pending',
      NULL, '2026-08-03T03:00:01.000Z', '2026-08-03T03:00:01.000Z'
    )
  `).run();

  const oldest = await getOldestRetransmittableSyncOutboxEventInExecutor(
    executor,
    '2026-08-03T03:00:05.000Z',
  );

  assert.equal(oldest?.event_id, 'event-rupture');
  sqlite.close();
});
