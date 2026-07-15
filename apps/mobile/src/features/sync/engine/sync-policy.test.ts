import assert from 'node:assert/strict';
import test from 'node:test';
import type { SyncJobRow } from '@/src/database/types';
import {
  appendCompletedPhase,
  canAcquireSyncJobLease,
  canTransitionSyncJob,
  classifyHttpFailure,
  computeSyncBackoffMs,
  emptySyncCheckpoint,
  getRemainingPhases,
  isActiveSyncJobStatus,
  isRunnableSyncJob,
  phasesForJobType,
  selectNextRunnableSyncJob,
} from '@/src/features/sync/engine/sync-policy';

function job(overrides: Partial<SyncJobRow> = {}): SyncJobRow {
  return {
    job_id: 'job-1',
    job_type: 'full',
    reason: 'test',
    user_id: 10,
    store_id: 1,
    status: 'pending',
    phase: 'queued',
    total_operations: 9,
    completed_operations: 0,
    created_at: '2026-07-14T10:00:00.000Z',
    started_at: null,
    updated_at: '2026-07-14T10:00:00.000Z',
    completed_at: null,
    attempt_count: 0,
    next_attempt_at: null,
    last_error_message: null,
    error_class: 'none',
    checkpoint_json: null,
    execution_id: null,
    lease_expires_at: null,
    cancel_requested_at: null,
    result_acknowledged_at: null,
    ...overrides,
    trigger_source: overrides.trigger_source ?? 'user',
    operation_progress_json: overrides.operation_progress_json ?? '[]',
  };
}

test('seleciona o proximo job elegivel na ordem persistida', () => {
  const now = Date.parse('2026-07-14T10:05:00.000Z');
  const futureRetry = job({
    job_id: 'future',
    status: 'retry',
    created_at: '2026-07-14T09:00:00.000Z',
    next_attempt_at: '2026-07-14T11:00:00.000Z',
  });
  const second = job({ job_id: 'second', created_at: '2026-07-14T10:01:00.000Z' });
  const first = job({ job_id: 'first', created_at: '2026-07-14T10:00:00.000Z' });

  assert.equal(selectNextRunnableSyncJob([futureRetry, second, first], now)?.job_id, 'first');
});

test('valida transicoes de estado e impede reabrir sucesso automaticamente', () => {
  assert.equal(canTransitionSyncJob('pending', 'running'), true);
  assert.equal(canTransitionSyncJob('running', 'waiting_network'), true);
  assert.equal(canTransitionSyncJob('running', 'cancelling'), true);
  assert.equal(canTransitionSyncJob('waiting_network', 'cancelling'), true);
  assert.equal(canTransitionSyncJob('retry', 'cancelling'), true);
  assert.equal(canTransitionSyncJob('cancelling', 'cancelled'), true);
  assert.equal(canTransitionSyncJob('cancelling', 'running'), false);
  assert.equal(canTransitionSyncJob('success', 'running'), false);
});

test('recupera job running abandonado quando o lease expira', () => {
  const abandoned = job({
    status: 'running',
    execution_id: 'old-execution',
    lease_expires_at: '2026-07-14T10:00:00.000Z',
  });
  assert.equal(isRunnableSyncJob(abandoned, Date.parse('2026-07-14T10:01:00.000Z')), true);
});

test('reutilizacao idempotente reconhece todos os estados ativos', () => {
  for (const status of [
    'pending',
    'running',
    'waiting_network',
    'waiting_auth',
    'retry',
    'cancelling',
  ] as const) {
    assert.equal(isActiveSyncJobStatus(status), true);
  }
  assert.equal(isActiveSyncJobStatus('success'), false);
});

test('backoff cresce progressivamente e respeita o teto', () => {
  assert.equal(computeSyncBackoffMs(1, 0), 15_000);
  assert.equal(computeSyncBackoffMs(4, 0), 120_000);
  assert.equal(computeSyncBackoffMs(99, 0), 3_600_000);
});

test('classifica erros HTTP transitorios e permanentes', () => {
  assert.deepEqual(classifyHttpFailure(503), {
    errorClass: 'http_transient',
    retryable: true,
  });
  assert.deepEqual(classifyHttpFailure(422), {
    errorClass: 'validation',
    retryable: false,
  });
  assert.deepEqual(classifyHttpFailure(401), {
    errorClass: 'auth',
    retryable: false,
  });
});

test('lock impede segunda execucao enquanto o lease atual estiver valido', () => {
  const locked = job({
    status: 'running',
    execution_id: 'execution-a',
    lease_expires_at: '2026-07-14T10:10:00.000Z',
  });
  const now = Date.parse('2026-07-14T10:05:00.000Z');
  assert.equal(canAcquireSyncJobLease(locked, 'execution-b', now), false);
  assert.equal(canAcquireSyncJobLease(locked, 'execution-a', now), true);
  assert.equal(
    canAcquireSyncJobLease(locked, 'execution-b', Date.parse('2026-07-14T10:11:00.000Z')),
    true,
  );
});

test('retoma pelo checkpoint sem repetir fases confirmadas', () => {
  let checkpoint = emptySyncCheckpoint();
  checkpoint = appendCompletedPhase(checkpoint, 'users', 'cursor-users');
  checkpoint = appendCompletedPhase(checkpoint, 'push_outbox', 'cursor-push');

  const remaining = getRemainingPhases('full', checkpoint);
  assert.equal(remaining.includes('users'), false);
  assert.equal(remaining.includes('push_outbox'), false);
  assert.equal(remaining[0], 'bootstrap');
});

test('sincronizacao nunca inclui a fase de transmissao da outbox', () => {
  assert.equal(phasesForJobType('full').includes('push_outbox'), false);
  assert.deepEqual(phasesForJobType('push'), []);
});
