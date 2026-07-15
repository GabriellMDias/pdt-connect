import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateTransmissionProgress,
  calculateTransmissionPendingItems,
  classifyTransmissionError,
  computeTransmissionBackoffMs,
  isActiveTransmissionStatus,
  resolveTransmissionTerminalStatus,
  resolveTransmissionAcknowledgement,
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

test('ACK processado ou duplicado confirma sem reenviar e erros seguem a politica de retry', () => {
  assert.deepEqual(resolveTransmissionAcknowledgement('processed', 1), {
    itemStatus: 'transmitted',
    confirmed: true,
    retryable: false,
    exhausted: false,
  });
  assert.equal(resolveTransmissionAcknowledgement('duplicate', 2).itemStatus, 'transmitted');
  assert.equal(resolveTransmissionAcknowledgement('temporary_error', 1).itemStatus, 'retry');
  assert.equal(resolveTransmissionAcknowledgement(null, 1).itemStatus, 'retry');
  assert.equal(resolveTransmissionAcknowledgement('permanent_error', 1).itemStatus, 'failed');
  assert.deepEqual(resolveTransmissionAcknowledgement('temporary_error', 8), {
    itemStatus: 'failed',
    confirmed: false,
    retryable: false,
    exhausted: true,
  });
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
