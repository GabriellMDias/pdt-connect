import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { migration020CreateTransmissionJobs } from '@/src/database/migrations/020-transmission-jobs';
import {
  claimSyncOutboxBatchInTransaction,
  markSyncOutboxEventFailureInExecutor,
  markSyncOutboxEventSuccessInExecutor,
  recoverAbandonedSyncOutboxEventsInExecutor,
} from '@/src/database/repositories/sync-outbox-operations';
import {
  createTransmissionJobSnapshotInTransaction,
  updateTransmissionJobCounters,
} from '@/src/database/repositories/transmission-job-snapshot';
import {
  classifyTransmissionError,
  indexUnequivocalTransmissionAcknowledgements,
  normalizeTransmissionBatchSize,
  resolveTransmissionAcknowledgement,
} from './transmission-policy';
import type {
  RemoteMobileSyncAcknowledgement,
  RemoteMobileSyncEventEnvelope,
} from '@/src/features/mobile-sync/types';
import type { DatabaseExecutor, SyncOutboxEventRow } from '@/src/database/types';

type LocalStatus = 'pending' | 'sending' | 'failed' | 'success';

type LocalEvent = RemoteMobileSyncEventEnvelope & {
  device: number;
  payloadSnapshot: string;
  status: LocalStatus;
  attempts: number;
};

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

function createRealSqliteOutbox(databasePath = ':memory:'): DatabaseSync {
  const sqlite = new DatabaseSync(databasePath);
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS sync_outbox_events (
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
      status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'success', 'failed')),
      failure_class TEXT NOT NULL DEFAULT 'none'
        CHECK (failure_class IN ('none', 'temporary', 'permanent')),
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
    CREATE INDEX IF NOT EXISTS idx_sync_outbox_events_dispatch
      ON sync_outbox_events (status, failure_class, next_attempt_at, store_id, user_id, created_at);
  `);

  return sqlite;
}

async function claimRealSqliteBatch(
  sqlite: DatabaseSync,
  userId: number,
  batchId: string,
  eventTypePrefix?: string,
): Promise<SyncOutboxEventRow[]> {
  const executor = createExecutor(sqlite);
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const rows = await claimSyncOutboxBatchInTransaction(executor, {
      userId,
      storeId: 1,
      eventTypePrefix: eventTypePrefix ?? null,
      aggregateKeyPrefix: null,
      limit: 1_000,
      batchId,
      lockedBy: `logical-device-${userId - 1}`,
      claimedAt: '2026-08-03T03:00:05.000Z',
      leaseExpiresAt: '2026-08-03T03:00:03.000Z',
    });
    sqlite.exec('COMMIT');
    return rows;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

async function markRealSqliteResult(
  sqlite: DatabaseSync,
  item: LocalEvent,
  acknowledgement: RemoteMobileSyncAcknowledgement | null,
): Promise<void> {
  const executor = createExecutor(sqlite);
  const decision = resolveTransmissionAcknowledgement(
    acknowledgement?.status ?? null,
    item.attempts,
  );
  if (decision.confirmed && acknowledgement) {
    await markSyncOutboxEventSuccessInExecutor(executor, {
      eventId: item.eventId,
      ackStatus: acknowledgement.status,
      receiptId: acknowledgement.receiptId,
      processedAt: acknowledgement.processedAt,
      httpStatus: 200,
      updatedAt: '2026-08-03T03:00:06.000Z',
    });
    return;
  }
  await markSyncOutboxEventFailureInExecutor(executor, {
    eventId: item.eventId,
    failureClass: 'temporary',
    httpStatus: acknowledgement ? 200 : null,
    errorCode: acknowledgement?.errorCode ?? 'ack_missing_or_ambiguous',
    errorMessage: acknowledgement?.errorMessage ?? 'ACK ausente ou ambíguo.',
    serverAckStatus: acknowledgement?.status ?? null,
    nextAttemptAt: null,
    updatedAt: '2026-08-03T03:00:06.000Z',
  });
}

async function recoverRealSqliteLeases(sqlite: DatabaseSync): Promise<number> {
  return recoverAbandonedSyncOutboxEventsInExecutor(
    createExecutor(sqlite),
    '2026-08-03T03:00:04.000Z',
  );
}

function mapSqliteEvent(row: SyncOutboxEventRow): LocalEvent {
  return {
    eventId: row.event_id,
    eventType: row.event_type,
    aggregateType: row.aggregate_type,
    aggregateKey: row.aggregate_key,
    storeId: row.store_id,
    deviceId: row.device_id,
    actorUserId: row.user_id,
    authorizationRevision: row.authorization_revision,
    schemaVersion: row.schema_version,
    payload: JSON.parse(row.payload_json) as Record<string, unknown>,
    device: row.user_id - 1,
    payloadSnapshot: row.payload_json,
    status: row.status,
    attempts: row.attempt_count,
  };
}

class DurableOutboxModel {
  readonly rows = new Map<string, LocalEvent>();
  maxObservedBatchSize = 0;

  collect(event: RemoteMobileSyncEventEnvelope, device = 0): void {
    const payloadSnapshot = JSON.stringify(event.payload);
    this.rows.set(event.eventId, {
      ...event,
      device,
      payload: JSON.parse(payloadSnapshot) as Record<string, unknown>,
      payloadSnapshot,
      status: 'pending',
      attempts: 0,
    });
  }

  claim(device: number, requestedLimit = 25): LocalEvent[] {
    const limit = normalizeTransmissionBatchSize(requestedLimit);
    const claimed = [...this.rows.values()]
      .filter(
        (event) =>
          event.device === device &&
          (event.status === 'pending' || event.status === 'failed'),
      )
      .slice(0, limit);
    for (const event of claimed) {
      event.status = 'sending';
      event.attempts += 1;
    }
    this.maxObservedBatchSize = Math.max(this.maxObservedBatchSize, claimed.length);
    return claimed;
  }

  failWithoutConfirmation(events: readonly LocalEvent[]): void {
    for (const event of events) {
      if (event.status === 'sending') event.status = 'failed';
    }
  }

  recoverInterruptedProcessing(): void {
    this.failWithoutConfirmation(
      [...this.rows.values()].filter((event) => event.status === 'sending'),
    );
  }

  confirm(
    events: readonly LocalEvent[],
    acknowledgements: readonly RemoteMobileSyncAcknowledgement[],
  ): void {
    const acknowledgementsByEventId =
      indexUnequivocalTransmissionAcknowledgements(
        events.map((event) => event.eventId),
        acknowledgements,
      );
    for (const event of events) {
      const acknowledgement =
        acknowledgementsByEventId?.get(event.eventId) ?? null;
      const decision = resolveTransmissionAcknowledgement(
        acknowledgement?.status ?? null,
        event.attempts,
      );
      event.status = decision.confirmed ? 'success' : 'failed';
    }
  }

  count(status: LocalStatus): number {
    return [...this.rows.values()].filter((event) => event.status === status).length;
  }
}

class AtomicIdempotentServerModel {
  readonly receipts = new Map<string, { snapshot: string; processedAt: string }>();
  readonly effects = new Map<string, string>();
  readonly eventLocks = new Map<string, Promise<void>>();
  balanceQuantity = 0;
  duplicateBusinessEffects = 0;

  private async serialize<T>(eventId: string, operation: () => T | Promise<T>): Promise<T> {
    const previous = this.eventLocks.get(eventId) ?? Promise.resolve();
    let release: () => void = () => {};
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.eventLocks.set(eventId, current);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this.eventLocks.get(eventId) === current) this.eventLocks.delete(eventId);
    }
  }

  async push(
    events: readonly LocalEvent[],
    fault?: {
      beforeCommit?: boolean;
      afterCommit?: boolean;
      databaseFailureEventId?: string;
      permanentErrorEventId?: string;
      omitLastAcknowledgement?: boolean;
    },
  ): Promise<RemoteMobileSyncAcknowledgement[]> {
    if (fault?.beforeCommit) throw new Error('connection_before_request');
    const acknowledgements: RemoteMobileSyncAcknowledgement[] = [];

    for (const event of events) {
      acknowledgements.push(
        await this.serialize(event.eventId, async () => {
          const existing = this.receipts.get(event.eventId);
          if (existing) {
            if (existing.snapshot !== event.payloadSnapshot) {
              return ack(event.eventId, 'permanent_error', null, 'payload_mismatch');
            }
            return ack(event.eventId, 'duplicate', existing.processedAt);
          }
          if (fault?.databaseFailureEventId === event.eventId) {
            throw new Error('database_failure_before_commit');
          }
          if (fault?.permanentErrorEventId === event.eventId) {
            return ack(event.eventId, 'permanent_error', null, 'invalid_business_event');
          }

          const processedAt = '2026-08-02T03:00:00.000Z';
          if (this.effects.has(event.eventId)) this.duplicateBusinessEffects += 1;
          this.effects.set(event.eventId, event.payloadSnapshot);
          this.balanceQuantity += Number(event.payload.quantity ?? 0);
          this.receipts.set(event.eventId, {
            snapshot: event.payloadSnapshot,
            processedAt,
          });
          return ack(event.eventId, 'processed', processedAt);
        }),
      );
    }

    if (fault?.afterCommit) throw new Error('connection_after_commit');
    return fault?.omitLastAcknowledgement ? acknowledgements.slice(0, -1) : acknowledgements;
  }
}

function ack(
  eventId: string,
  status: RemoteMobileSyncAcknowledgement['status'],
  processedAt: string | null,
  errorCode: string | null = null,
): RemoteMobileSyncAcknowledgement {
  return {
    eventId,
    status,
    receiptId: `receipt:${eventId}`,
    processedAt,
    errorCode,
    errorMessage: errorCode,
    retryable: status === 'temporary_error',
  };
}

function event(eventId: string, quantity = 1): RemoteMobileSyncEventEnvelope {
  return {
    eventId,
    eventType: 'balance.item.recorded',
    aggregateType: 'balance',
    aggregateKey: 'balance:1:77',
    storeId: 1,
    deviceId: 'logical-device',
    actorUserId: 10,
    authorizationRevision: 1,
    schemaVersion: 1,
    payload: { balanceId: 77, productId: 191, quantity },
  };
}

test('envio normal, retry sequencial e resposta perdida depois do commit geram um efeito', async () => {
  const outbox = new DurableOutboxModel();
  const server = new AtomicIdempotentServerModel();
  outbox.collect(event('event-1'));

  const first = outbox.claim(0);
  await assert.rejects(server.push(first, { afterCommit: true }));
  outbox.recoverInterruptedProcessing();
  const retry = outbox.claim(0);
  outbox.confirm(retry, await server.push(retry));

  assert.equal(outbox.count('success'), 1);
  assert.equal(server.effects.size, 1);
  assert.equal(server.duplicateBusinessEffects, 0);
  assert.equal(retry[0]?.eventId, first[0]?.eventId);
});

test('queda antes da API, timeout, HTTP 500 e falha de banco preservam elegibilidade', async () => {
  for (const scenario of ['network', 'timeout', 'http500', 'database'] as const) {
    const outbox = new DurableOutboxModel();
    const server = new AtomicIdempotentServerModel();
    outbox.collect(event(`event-${scenario}`));
    const claimed = outbox.claim(0);
    await assert.rejects(
      server.push(
        claimed,
        scenario === 'database'
          ? { databaseFailureEventId: claimed[0]?.eventId }
          : { beforeCommit: true },
      ),
    );
    outbox.failWithoutConfirmation(claimed);
    assert.equal(outbox.claim(0).length, 1);
    assert.equal(server.effects.size, 0);
  }
});

test('reinicio recupera pending, failed e sending interrompido sem estado terminal', () => {
  const outbox = new DurableOutboxModel();
  outbox.collect(event('pending'));
  outbox.collect(event('sending'));
  outbox.collect(event('failed'));
  const claimed = outbox.claim(0, 2);
  outbox.failWithoutConfirmation([claimed[0]!]);
  outbox.recoverInterruptedProcessing();

  assert.equal(outbox.claim(0, 25).length, 3);
});

test('encerramento depois da resposta e antes do sucesso local reenvia o mesmo eventId', async () => {
  const outbox = new DurableOutboxModel();
  const server = new AtomicIdempotentServerModel();
  outbox.collect(event('response-before-local-commit'));
  const first = outbox.claim(0);
  await server.push(first);
  outbox.recoverInterruptedProcessing();
  const retry = outbox.claim(0);
  outbox.confirm(retry, await server.push(retry));
  assert.equal(outbox.count('success'), 1);
  assert.equal(server.effects.size, 1);
});

test('duas sincronizacoes locais e duas requisicoes iguais concorrentes nao duplicam', async () => {
  const outbox = new DurableOutboxModel();
  const server = new AtomicIdempotentServerModel();
  outbox.collect(event('concurrent'));
  const workerA = outbox.claim(0);
  const workerB = outbox.claim(0);
  assert.equal(workerA.length, 1);
  assert.equal(workerB.length, 0);

  const [first, second] = await Promise.all([
    server.push(workerA),
    server.push(workerA),
  ]);
  outbox.confirm(workerA, first);
  assert.deepEqual([first[0]?.status, second[0]?.status], ['processed', 'duplicate']);
  assert.equal(server.effects.size, 1);
});

test('1, 25, 26, 50, 100 e 1000 eventos sempre formam lotes de no maximo 25', () => {
  const expectedBatchSizes = new Map<number, number[]>([
    [1, [1]],
    [25, [25]],
    [26, [25, 1]],
    [50, [25, 25]],
    [100, [25, 25, 25, 25]],
    [1_000, Array.from({ length: 40 }, () => 25)],
  ]);
  for (const size of [1, 25, 26, 50, 100, 1_000]) {
    const outbox = new DurableOutboxModel();
    for (let index = 0; index < size; index += 1) {
      outbox.collect(event(`size-${size}-${index}`));
    }
    const batchSizes: number[] = [];
    while (outbox.count('success') < size) {
      const batch = outbox.claim(0, size);
      batchSizes.push(batch.length);
      outbox.confirm(
        batch,
        batch.map((item) => ack(item.eventId, 'processed', '2026-08-02T03:00:00.000Z')),
      );
    }
    assert.equal(Math.max(...batchSizes), Math.min(size, 25));
    assert.equal(batchSizes.every((batchSize) => batchSize <= 25), true);
    assert.deepEqual(batchSizes, expectedBatchSizes.get(size));
    assert.equal(batchSizes.reduce((sum, value) => sum + value, 0), size);
  }
});

test('falha do segundo lote preserva o primeiro, os posteriores e converge em novo ciclo', async () => {
  const sqlite = createRealSqliteOutbox();
  const server = new AtomicIdempotentServerModel();
  const now = '2026-08-03T03:00:00.000Z';
  const insert = sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
      device_id, authorization_revision, schema_version, payload_json,
      payload_hash, status, failure_class, created_at, updated_at
    ) VALUES (?, 'balance.item.recorded', 'balance', 'balance:1:77', 1, 10,
      'logical-device', 1, 1, '{"quantity":1}', ?, 'pending', 'none', ?, ?)
  `);
  for (let index = 0; index < 60; index += 1) {
    const eventId = `second-batch-${String(index).padStart(2, '0')}`;
    insert.run(eventId, `snapshot:${eventId}`, now, now);
  }

  const first = await claimRealSqliteBatch(sqlite, 10, 'batch-first');
  const firstEvents = first.map(mapSqliteEvent);
  const firstAcks = await server.push(firstEvents);
  for (let index = 0; index < firstEvents.length; index += 1) {
    await markRealSqliteResult(sqlite, firstEvents[index]!, firstAcks[index]!);
  }
  const second = await claimRealSqliteBatch(sqlite, 10, 'batch-second');
  for (const item of second.map(mapSqliteEvent)) {
    await markRealSqliteResult(sqlite, item, null);
  }

  const statusCounts = () => Object.fromEntries(
    (sqlite.prepare(`
      SELECT status, COUNT(*) AS total FROM sync_outbox_events GROUP BY status
    `).all() as { status: string; total: number }[]).map((row) => [row.status, Number(row.total)]),
  );
  assert.deepEqual(statusCounts(), { failed: 25, pending: 10, success: 25 });
  assert.equal(server.effects.size, 25);

  const observedBatchSizes = [first.length, second.length];
  while ((statusCounts().success ?? 0) < 60) {
    const claimed = await claimRealSqliteBatch(
      sqlite,
      10,
      `batch-recovery-${observedBatchSizes.length}`,
    );
    observedBatchSizes.push(claimed.length);
    const batch = claimed.map(mapSqliteEvent);
    const acknowledgements = await server.push(batch);
    for (let index = 0; index < batch.length; index += 1) {
      await markRealSqliteResult(sqlite, batch[index]!, acknowledgements[index]!);
    }
  }

  assert.deepEqual(statusCounts(), { success: 60 });
  assert.equal(server.effects.size, 60);
  assert.equal(server.duplicateBusinessEffects, 0);
  assert.equal(Math.max(...observedBatchSizes), 25);
  assert.equal(observedBatchSizes.some((size) => size > 25), false);
  sqlite.close();
});

test('erro individual e resposta parcial nao marcam outros eventos incorretamente', async () => {
  const outbox = new DurableOutboxModel();
  const server = new AtomicIdempotentServerModel();
  for (let index = 0; index < 5; index += 1) outbox.collect(event(`partial-${index}`));
  const batch = outbox.claim(0);
  const acknowledgements = await server.push(batch, {
    permanentErrorEventId: 'partial-2',
    omitLastAcknowledgement: true,
  });
  outbox.confirm(batch, acknowledgements);

  assert.equal(outbox.count('success'), 3);
  assert.equal(outbox.count('failed'), 2);
  assert.deepEqual(
    outbox.claim(0).map((item) => item.eventId).sort(),
    ['partial-2', 'partial-4'],
  );
});

test('resposta vazia, JSON invalido e ACK ambiguo permanecem retransmissiveis no SQLite real', async () => {
  const adversarialResponses: readonly unknown[] = [
    null,
    [],
    '{json-invalido',
    [ack('unknown', 'processed', '2026-08-02T03:00:00.000Z')],
    [
      ack('adversarial-4', 'processed', '2026-08-02T03:00:00.000Z'),
      ack('adversarial-4', 'duplicate', '2026-08-02T03:00:00.000Z'),
    ],
    [{ ...ack('adversarial-5', 'processed', '2026-08-02T03:00:00.000Z'), receiptId: '' }],
    [{ ...ack('adversarial-6', 'processed', null) }],
  ];

  for (let index = 0; index < adversarialResponses.length; index += 1) {
    const sqlite = createRealSqliteOutbox();
    const eventId = `adversarial-${index}`;
    const now = '2026-08-03T03:00:00.000Z';
    sqlite.prepare(`
      INSERT INTO sync_outbox_events (
        event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
        device_id, authorization_revision, schema_version, payload_json,
        payload_hash, status, failure_class, created_at, updated_at
      ) VALUES (?, 'balance.item.recorded', 'balance', 'balance:1:77', 1, 10,
        'logical-device', 1, 1, '{"quantity":1}', ?, 'pending', 'none', ?, ?)
    `).run(eventId, `snapshot:${eventId}`, now, now);
    const claimed = await claimRealSqliteBatch(sqlite, 10, `batch-${index}`);
    const batch = claimed.map(mapSqliteEvent);
    const indexed = indexUnequivocalTransmissionAcknowledgements(
      [eventId],
      adversarialResponses[index],
    );
    await markRealSqliteResult(sqlite, batch[0]!, indexed?.get(eventId) ?? null);

    const row = sqlite.prepare(`
      SELECT status, server_receipt_id, server_processed_at
      FROM sync_outbox_events WHERE event_id = ?
    `).get(eventId) as {
      status: LocalStatus;
      server_receipt_id: string | null;
      server_processed_at: string | null;
    };
    assert.deepEqual({ ...row }, {
      status: 'failed',
      server_receipt_id: null,
      server_processed_at: null,
    });
    assert.equal((await claimRealSqliteBatch(sqlite, 10, `retry-${index}`)).length, 1);
    sqlite.close();
  }
});

test('401 com renovacao converge; 401 definitivo e erros HTTP preservam retry sem sucesso falso', async () => {
  const statuses = [401, 403, 408, 409, 429, 500, 502, 503, 504] as const;
  for (const status of statuses) {
    const classified = classifyTransmissionError({
      response: { status },
      message: `HTTP ${status}`,
    });
    assert.equal(resolveTransmissionAcknowledgement(null, 1).confirmed, false);
    assert.equal(classified.httpStatus, status);
  }

  const sqlite = createRealSqliteOutbox();
  const now = '2026-08-03T03:00:00.000Z';
  for (const eventId of ['renewed-401', 'definitive-401']) {
    sqlite.prepare(`
      INSERT INTO sync_outbox_events (
        event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
        device_id, authorization_revision, schema_version, payload_json,
        payload_hash, status, failure_class, created_at, updated_at
      ) VALUES (?, 'balance.item.recorded', 'balance', 'balance:1:77', 1, 10,
        'logical-device', 1, 1, '{"quantity":1}', ?, 'pending', 'none', ?, ?)
    `).run(eventId, `snapshot:${eventId}`, now, now);
  }
  const server = new AtomicIdempotentServerModel();
  const first = await claimRealSqliteBatch(sqlite, 10, 'auth-batch', undefined);
  const renewed = first.find((row) => row.event_id === 'renewed-401')!;
  const definitive = first.find((row) => row.event_id === 'definitive-401')!;

  // A primeira tentativa recebe 401. Após uma única renovação, apenas o evento
  // com credencial substituta alcança o servidor; o definitivo não ganha ACK.
  const renewedEvent = mapSqliteEvent(renewed);
  const renewedAck = (await server.push([renewedEvent]))[0]!;
  await markRealSqliteResult(sqlite, renewedEvent, renewedAck);
  await markRealSqliteResult(sqlite, mapSqliteEvent(definitive), null);

  assert.equal(
    (sqlite.prepare('SELECT status FROM sync_outbox_events WHERE event_id = ?').get(
      'renewed-401',
    ) as { status: string }).status,
    'success',
  );
  assert.equal(
    (sqlite.prepare('SELECT status FROM sync_outbox_events WHERE event_id = ?').get(
      'definitive-401',
    ) as { status: string }).status,
    'failed',
  );
  assert.equal((await claimRealSqliteBatch(sqlite, 10, 'auth-retry')).length, 1);
  sqlite.close();
});

test('payloads iguais com eventIds diferentes e celulares do mesmo balanco sao legitimos', async () => {
  const server = new AtomicIdempotentServerModel();
  const outbox = new DurableOutboxModel();
  const identical = event('device-a', 3);
  outbox.collect(identical, 0);
  outbox.collect({ ...identical, eventId: 'device-b' }, 1);
  const batches = [outbox.claim(0), outbox.claim(1)];
  const acknowledgements = await Promise.all(batches.map((batch) => server.push(batch)));
  batches.forEach((batch, index) => outbox.confirm(batch, acknowledgements[index] ?? []));

  assert.equal(server.effects.size, 2);
  assert.equal(server.balanceQuantity, 6);
  assert.equal(outbox.count('success'), 2);
});

test('nova sincronizacao drena validos enquanto registro com erro continua recuperavel', async () => {
  const outbox = new DurableOutboxModel();
  const server = new AtomicIdempotentServerModel();
  outbox.collect(event('bad'));
  outbox.collect(event('good-1'));
  let batch = outbox.claim(0);
  outbox.confirm(batch, await server.push(batch, { permanentErrorEventId: 'bad' }));
  outbox.collect(event('good-2'));
  batch = outbox.claim(0);
  outbox.confirm(batch, await server.push(batch, { permanentErrorEventId: 'bad' }));

  assert.equal(outbox.rows.get('bad')?.status, 'failed');
  assert.equal(outbox.rows.get('good-1')?.status, 'success');
  assert.equal(outbox.rows.get('good-2')?.status, 'success');
  assert.equal(outbox.claim(0).some((item) => item.eventId === 'bad'), true);
});

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

test('carga reproduzivel: 20 dispositivos x 1000 eventos com faults e duplicatas', async (t) => {
  const seed = 0x5eed2026;
  const random = createSeededRandom(seed);
  const devices = 20;
  const eventsPerDevice = 1_000;
  const expected = devices * eventsPerDevice;
  const routines = [
    ['balance.item.recorded', 'balance', 'balance:1:77'],
    ['rupture.item.reported', 'rupture', 'rupture:1'],
    ['exchange.item.recorded', 'exchange', 'exchange:1'],
    ['consumption.item.recorded', 'consumption', 'consumption:1'],
    ['production.item.recorded', 'production', 'production:1'],
  ] as const;
  const tempDirectory = mkdtempSync(join(tmpdir(), 'pdt-transmission-load-'));
  const databasePath = join(tempDirectory, 'outbox.sqlite');
  let sqlite = createRealSqliteOutbox(databasePath);
  const server = new AtomicIdempotentServerModel();
  const insert = sqlite.prepare(`
    INSERT INTO sync_outbox_events (
      event_id, event_type, aggregate_type, aggregate_key, store_id, user_id,
      device_id, authorization_revision, schema_version, payload_json,
      payload_hash, status, failure_class, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 1, ?, ?, 1, 1, ?, ?, 'pending', 'none', ?, ?)
  `);
  sqlite.exec('BEGIN');
  for (let device = 0; device < devices; device += 1) {
    for (let index = 0; index < eventsPerDevice; index += 1) {
      const eventId = `device-${device}-event-${index}`;
      const routine = routines[(device * eventsPerDevice + index) % routines.length]!;
      const payloadJson = JSON.stringify({
        routine: routine[1],
        balanceId: 77,
        productId: 191,
        quantity: 1,
      });
      const createdAt = `2026-08-02T${String(device).padStart(2, '0')}:${String(
        index % 60,
      ).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}.${String(
        index,
      ).padStart(3, '0')}Z`;
      insert.run(
        eventId,
        routine[0],
        routine[1],
        routine[2],
        device + 1,
        `logical-device-${device}`,
        payloadJson,
        `snapshot:${eventId}`,
        createdAt,
        createdAt,
      );
    }
  }
  sqlite.exec('COMMIT');
  sqlite.exec(`
    CREATE TABLE sync_jobs (
      job_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  await migration020CreateTransmissionJobs.up(
    createExecutor(sqlite) as unknown as SQLiteDatabase,
  );
  const loadJob = await createTransmissionJobSnapshotInTransaction(
    createExecutor(sqlite),
    {
      jobId: 'load-job',
      routineCode: 'balance',
      routineLabel: 'Carga compartilhada',
      eventTypePrefix: '',
      aggregateKeyPrefix: null,
      triggeredByUserId: 10,
      storeId: 1,
      triggerSource: 'auto_after_save',
      createdAt: '2026-08-03T03:00:00.000Z',
    },
  );
  assert.equal(loadJob.created, true);
  assert.equal(loadJob.job?.total_items, expected);

  let batchRequests = 0;
  let httpRequests = 0;
  let lostAfterCommit = 0;
  let duplicateRequests = 0;
  let networkFailuresBeforeServer = 0;
  let http500BeforeCommit = 0;
  let timeoutsWithoutResponse = 0;
  let partialAcknowledgements = 0;
  let invalidAcknowledgements = 0;
  let workerRestarts = 0;
  let expiredLeasesRecovered = 0;
  let simultaneousTriggers = 0;
  let maxBatchSize = 0;
  let batchesOver25 = 0;
  let rounds = 0;

  const countStatus = (status: LocalStatus) =>
    Number(
      (
        sqlite.prepare('SELECT COUNT(*) AS total FROM sync_outbox_events WHERE status = ?').get(
          status,
        ) as { total: number }
      ).total,
    );

  const processBatch = async (claimed: SyncOutboxEventRow[]) => {
    maxBatchSize = Math.max(maxBatchSize, claimed.length);
    if (claimed.length > 25) batchesOver25 += 1;
    const batch = claimed.map(mapSqliteEvent);
    batchRequests += 1;
    const fault = random();

    if (fault < 0.025) {
      networkFailuresBeforeServer += 1;
      for (const item of batch) await markRealSqliteResult(sqlite, item, null);
      return;
    }
    if (fault < 0.05) {
      http500BeforeCommit += 1;
      httpRequests += 1;
      for (const item of batch) await markRealSqliteResult(sqlite, item, null);
      return;
    }
    if (fault < 0.075) {
      // O servidor confirma, mas o cliente sofre timeout e não pode inferir rollback.
      timeoutsWithoutResponse += 1;
      lostAfterCommit += 1;
      httpRequests += 1;
      await server.push(batch);
      return;
    }
    if (fault < 0.1) {
      // Simula processo morto após receber o response e antes do commit SQLite.
      workerRestarts += 1;
      lostAfterCommit += 1;
      httpRequests += 1;
      await server.push(batch);
      return;
    }

    httpRequests += 1;
    let acknowledgements = await server.push(batch, {
      omitLastAcknowledgement: fault >= 0.1 && fault < 0.14,
    });
    if (fault >= 0.1 && fault < 0.14) partialAcknowledgements += 1;
    if (fault >= 0.14 && fault < 0.17) {
      invalidAcknowledgements += 1;
      acknowledgements = [
        ...acknowledgements,
        ack('unknown-event-id', 'processed', '2026-08-02T03:00:00.000Z'),
      ];
    }
    if (fault >= 0.17 && fault < 0.25) {
      duplicateRequests += 1;
      httpRequests += 1;
      await server.push(batch);
    }
    const acknowledgementsByEventId =
      indexUnequivocalTransmissionAcknowledgements(
        batch.map((item) => item.eventId),
        acknowledgements,
      );
    for (const item of batch) {
      await markRealSqliteResult(
        sqlite,
        item,
        acknowledgementsByEventId?.get(item.eventId) ?? null,
      );
    }
  };

  try {
    while (countStatus('success') < expected) {
      rounds += 1;
      assert.ok(rounds < 5_000, 'a carga excedeu o limite de ciclos e não convergiu');
      const pendingBatches: Promise<void>[] = [];
      for (let device = 0; device < devices; device += 1) {
        const triggerCount = device === 0 && rounds % 7 === 0 ? 2 : 1;
        if (triggerCount === 2) simultaneousTriggers += 1;
        for (let trigger = 0; trigger < triggerCount; trigger += 1) {
          const claimed = await claimRealSqliteBatch(
            sqlite,
            device + 1,
            `batch-${rounds}-${device}-${trigger}`,
          );
          if (claimed.length > 0) pendingBatches.push(processBatch(claimed));
        }
      }
      await Promise.all(pendingBatches);
      expiredLeasesRecovered += await recoverRealSqliteLeases(sqlite);

      if (rounds % 9 === 0 && countStatus('success') < expected) {
        sqlite.close();
        sqlite = createRealSqliteOutbox(databasePath);
        workerRestarts += 1;
        expiredLeasesRecovered += await recoverRealSqliteLeases(sqlite);
      }
    }

    const attempts = Number(
      (
        sqlite.prepare('SELECT COALESCE(SUM(attempt_count), 0) AS total FROM sync_outbox_events').get() as {
          total: number;
        }
      ).total,
    );
    const pending = countStatus('pending');
    const failed = countStatus('failed');
    const sending = countStatus('sending');
    const success = countStatus('success');
    sqlite.exec(`
      UPDATE transmission_job_items
      SET status = 'transmitted', transmitted_at = '2026-08-03T03:00:06.000Z',
          updated_at = '2026-08-03T03:00:06.000Z'
      WHERE job_id = 'load-job'
        AND event_id IN (
          SELECT event_id FROM sync_outbox_events WHERE status = 'success'
        );
    `);
    const reconciledJob = await updateTransmissionJobCounters(
      createExecutor(sqlite),
      'load-job',
      '2026-08-03T03:00:06.000Z',
    );
    assert.equal(reconciledJob.pending_items, 0);
    sqlite.exec(`
      UPDATE transmission_jobs
      SET status = 'success', completed_at = '2026-08-03T03:00:06.000Z',
          execution_id = NULL, lock_owner = NULL, lock_expires_at = NULL
      WHERE job_id = 'load-job' AND pending_items = 0;
    `);
    const activeJobs = Number(
      (sqlite.prepare(`
        SELECT COUNT(*) AS total FROM transmission_jobs
        WHERE status IN ('pending', 'running', 'waiting_network', 'retry', 'cancelling')
      `).get() as { total: number }).total,
    );
    const stuckJobs = Number(
      (sqlite.prepare(`
        SELECT COUNT(DISTINCT job.job_id) AS total
        FROM transmission_jobs job
        JOIN transmission_job_items item ON item.job_id = job.job_id
        WHERE job.status IN ('success', 'partial_success', 'failed', 'cancelled')
          AND item.status IN ('pending', 'transmitting', 'retry')
      `).get() as { total: number }).total,
    );
    const summary = {
      seed: `0x${seed.toString(16)}`,
      logicalDevices: devices,
      eventsPerDevice,
      collectedUniqueEvents: expected,
      transmittedEvents: success,
      persistedBusinessEffects: server.effects.size,
      processedReceipts: server.receipts.size,
      duplicateBusinessEffects: server.duplicateBusinessEffects,
      lostEvents: expected - server.effects.size,
      permanentlyStuckEvents: pending + failed + sending,
      pendingEvents: pending,
      failedEvents: failed,
      sendingEvents: sending,
      activeJobs,
      stuckJobs,
      batchRequests,
      httpRequests,
      retries: attempts - expected,
      lostAfterCommit,
      duplicateRequests,
      networkFailuresBeforeServer,
      http500BeforeCommit,
      timeoutsWithoutResponse,
      partialAcknowledgements,
      invalidAcknowledgements,
      workerRestarts,
      expiredLeasesRecovered,
      simultaneousTriggers,
      maxBatchSize,
      batchesOver25,
    };
    t.diagnostic(JSON.stringify(summary));

    assert.equal(summary.transmittedEvents, expected);
    assert.equal(summary.persistedBusinessEffects, expected);
    assert.equal(summary.processedReceipts, expected);
    assert.equal(summary.duplicateBusinessEffects, 0);
    assert.equal(summary.lostEvents, 0);
    assert.equal(summary.permanentlyStuckEvents, 0);
    assert.equal(summary.activeJobs, 0);
    assert.equal(summary.stuckJobs, 0);
    assert.equal(summary.maxBatchSize, 25);
    assert.equal(summary.batchesOver25, 0);
  } finally {
    sqlite.close();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
