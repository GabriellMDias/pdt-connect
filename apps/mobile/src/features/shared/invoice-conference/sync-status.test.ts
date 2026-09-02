import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveInvoiceConferenceSyncStatus } from './sync-status';

test('evento pending aguarda na fila sem aparecer como transmissão ativa', () => {
  assert.equal(
    resolveInvoiceConferenceSyncStatus({
      outboxStatus: 'pending',
      transmissionStatus: 'sending',
      failureClass: 'none',
      serverAckStatus: null,
    }),
    'pending',
  );
  assert.equal(
    resolveInvoiceConferenceSyncStatus({
      outboxStatus: 'pending',
      transmissionStatus: 'sent',
      failureClass: 'none',
      serverAckStatus: null,
    }),
    'pending',
  );
});

test('somente sending real aparece enviando e apenas ACK confirmado aparece enviado', () => {
  assert.equal(
    resolveInvoiceConferenceSyncStatus({
      outboxStatus: 'sending',
      transmissionStatus: 'sending',
      failureClass: 'none',
      serverAckStatus: null,
    }),
    'sending',
  );
  assert.equal(
    resolveInvoiceConferenceSyncStatus({
      outboxStatus: 'success',
      transmissionStatus: 'sent',
      failureClass: 'none',
      serverAckStatus: 'duplicate',
    }),
    'sent',
  );
});
