import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateTransmissionProgress,
  calculateTransmissionPendingItems,
  classifyTransmissionError,
  computeTransmissionBackoffMs,
  findUnequivocalTransmissionAcknowledgement,
  indexUnequivocalTransmissionAcknowledgements,
  isActiveTransmissionStatus,
  limitTransmissionRequestBatch,
  normalizeTransmissionBatchSize,
  resolveTransmissionTerminalStatus,
  resolveTransmissionAcknowledgement,
  shouldStartTransmissionWorker,
} from './transmission-policy';

test('calcula progresso somente com itens confirmados e trata total zero', () => {
  assert.equal(calculateTransmissionProgress(0, 0), 0);
  assert.equal(calculateTransmissionProgress(10, 100), 10);
  assert.equal(calculateTransmissionProgress(37, 100), 37);
  assert.equal(calculateTransmissionProgress(3, 7), 42);
  assert.equal(calculateTransmissionProgress(110, 100), 100);
});

test('resolve sucesso, sucesso parcial e falha sem mascarar pendencias', () => {
  assert.equal(
    resolveTransmissionTerminalStatus({
      transmittedItems: 100,
      failedItems: 0,
      pendingItems: 0,
    }),
    'success',
  );
  assert.equal(
    resolveTransmissionTerminalStatus({
      transmittedItems: 92,
      failedItems: 8,
      pendingItems: 0,
    }),
    'partial_success',
  );
  assert.equal(
    resolveTransmissionTerminalStatus({
      transmittedItems: 0,
      failedItems: 8,
      pendingItems: 0,
    }),
    'failed',
  );
  assert.equal(
    resolveTransmissionTerminalStatus({
      transmittedItems: 37,
      failedItems: 0,
      pendingItems: 63,
    }),
    'failed',
  );
});

test('cancelamento preserva confirmados e mantem somente o restante pendente', () => {
  assert.equal(calculateTransmissionPendingItems(100, 37, 0), 63);
  assert.equal(calculateTransmissionPendingItems(100, 92, 8), 0);
});

test('ACK processado ou duplicado confirma; erro encerra o item do job sem confirmar a outbox', () => {
  assert.deepEqual(resolveTransmissionAcknowledgement('processed', 1), {
    itemStatus: 'transmitted',
    confirmed: true,
    retryable: false,
    exhausted: false,
  });
  assert.equal(resolveTransmissionAcknowledgement('duplicate', 2).itemStatus, 'transmitted');
  assert.equal(resolveTransmissionAcknowledgement('temporary_error', 1).itemStatus, 'failed');
  assert.equal(resolveTransmissionAcknowledgement(null, 1).itemStatus, 'failed');
  assert.equal(resolveTransmissionAcknowledgement('permanent_error', 1).itemStatus, 'failed');
  assert.deepEqual(resolveTransmissionAcknowledgement('temporary_error', 8), {
    itemStatus: 'failed',
    confirmed: false,
    retryable: true,
    exhausted: false,
  });
});

test('limita qualquer lote solicitado a no maximo 25 eventos', () => {
  assert.equal(normalizeTransmissionBatchSize(undefined), 25);
  assert.equal(normalizeTransmissionBatchSize(Number.NaN), 25);
  assert.equal(normalizeTransmissionBatchSize(-5), 1);
  assert.equal(normalizeTransmissionBatchSize(0), 1);
  assert.equal(normalizeTransmissionBatchSize(1), 1);
  assert.equal(normalizeTransmissionBatchSize(24), 24);
  assert.equal(normalizeTransmissionBatchSize(25), 25);
  assert.equal(normalizeTransmissionBatchSize(26), 25);
  assert.equal(normalizeTransmissionBatchSize(100), 25);
  assert.equal(normalizeTransmissionBatchSize(1_000), 25);

  const events = Array.from({ length: 100 }, (_, index) => index);
  assert.deepEqual(limitTransmissionRequestBatch(events), events.slice(0, 25));
});

test('aceita ACK somente quando a associacao por eventId e inequivoca', () => {
  const processed = {
    eventId: 'event-1',
    status: 'processed' as const,
    receiptId: 'receipt-1',
    processedAt: '2026-08-02T03:00:00.000Z',
    errorCode: null,
    errorMessage: null,
    retryable: false,
  };

  assert.deepEqual(
    findUnequivocalTransmissionAcknowledgement('event-1', [processed]),
    processed,
  );
  assert.equal(
    findUnequivocalTransmissionAcknowledgement('event-1', [processed, processed]),
    null,
  );
  assert.equal(
    findUnequivocalTransmissionAcknowledgement('event-1', [
      { ...processed, eventId: 'event-2' },
    ]),
    null,
  );
  assert.equal(
    findUnequivocalTransmissionAcknowledgement('event-1', [
      { ...processed, receiptId: '' },
    ]),
    null,
  );
  assert.equal(
    findUnequivocalTransmissionAcknowledgement('event-1', [
      { ...processed, processedAt: null },
    ]),
    null,
  );
  assert.equal(
    findUnequivocalTransmissionAcknowledgement('event-1', [
      { ...processed, processedAt: 'not-a-date' },
    ]),
    null,
  );
  assert.equal(findUnequivocalTransmissionAcknowledgement('event-1', []), null);
  assert.equal(findUnequivocalTransmissionAcknowledgement('event-1', null), null);
});

test('ACK desconhecido ou duplicado invalida o conjunto sem associacao por posicao', () => {
  const processed = (eventId: string) => ({
    eventId,
    status: 'processed' as const,
    receiptId: `receipt-${eventId}`,
    processedAt: '2026-08-02T03:00:00.000Z',
    errorCode: null,
    errorMessage: null,
    retryable: false,
  });

  assert.equal(
    indexUnequivocalTransmissionAcknowledgements(
      ['event-1', 'event-2'],
      [processed('event-1'), processed('unknown')],
    ),
    null,
  );
  assert.equal(
    indexUnequivocalTransmissionAcknowledgements(
      ['event-1', 'event-2'],
      [processed('event-1'), processed('event-1')],
    ),
    null,
  );
  assert.equal(
    indexUnequivocalTransmissionAcknowledgements(
      ['event-1'],
      [{ ...processed('event-1'), receiptId: '' }, processed('event-1')],
    ),
    null,
  );

  const partial = indexUnequivocalTransmissionAcknowledgements(
    ['event-1', 'event-2'],
    [processed('event-2')],
  );
  assert.equal(partial?.get('event-1'), undefined);
  assert.deepEqual(partial?.get('event-2'), processed('event-2'));
});

test('reconhece todos os estados ativos usados pelo lock e cancelamento', () => {
  for (const status of [
    'pending',
    'running',
    'waiting_network',
    'retry',
    'cancelling',
  ] as const) {
    assert.equal(isActiveTransmissionStatus(status), true);
  }
  for (const status of [
    'success',
    'partial_success',
    'failed',
    'cancelled',
  ] as const) {
    assert.equal(isActiveTransmissionStatus(status), false);
  }
});

test('retoma jobs pendentes, em retry e waiting_network sem concorrer com sync ativo', () => {
  assert.equal(shouldStartTransmissionWorker('pending', false), true);
  assert.equal(shouldStartTransmissionWorker('retry', false), true);
  assert.equal(shouldStartTransmissionWorker('waiting_network', false), true);
  assert.equal(shouldStartTransmissionWorker('waiting_network', true), false);
  assert.equal(shouldStartTransmissionWorker('running', false), false);
  assert.equal(shouldStartTransmissionWorker('cancelling', false), false);
});

test('backoff cresce e permanece limitado para retries sucessivos', () => {
  const first = computeTransmissionBackoffMs(1);
  const second = computeTransmissionBackoffMs(2);
  const last = computeTransmissionBackoffMs(50);
  assert.ok(first >= 15_000 && first <= 20_000);
  assert.ok(second >= 30_000 && second <= 35_000);
  assert.ok(last >= 3_600_000 && last <= 3_605_000);
});

test('classifica rede, timeout, HTTP transitorio, conflito e validacao', () => {
  assert.deepEqual(classifyTransmissionError({ code: 'ERR_NETWORK', message: 'network' }).errorClass, 'network');
  assert.equal(classifyTransmissionError({ code: 'ECONNABORTED', message: 'timeout' }).retryable, true);
  assert.equal(classifyTransmissionError({ response: { status: 503 }, message: 'offline' }).errorClass, 'http_transient');
  assert.equal(classifyTransmissionError({ response: { status: 409 }, message: 'conflict' }).errorClass, 'conflict');
  assert.equal(classifyTransmissionError({ response: { status: 422 }, message: 'invalid' }).errorClass, 'validation');
  assert.equal(classifyTransmissionError({ response: { status: 403 }, message: 'forbidden' }).errorClass, 'permission');
});
