import assert from 'node:assert/strict';
import test from 'node:test';
import {
  shouldAutoDismissTransmissionModal,
  shouldShowTransmissionModal,
  shouldSilentlyAcknowledgeTransmissionResult,
} from './transmission-modal-policy';

test('fecha automaticamente depois de uma transmissao concluida', () => {
  assert.equal(shouldAutoDismissTransmissionModal('success'), true);
  assert.equal(shouldAutoDismissTransmissionModal('partial_success'), true);
});

test('fecha automaticamente depois que o cancelamento termina', () => {
  assert.equal(shouldAutoDismissTransmissionModal('cancelled'), true);
});

test('fecha automaticamente depois de uma falha terminal', () => {
  assert.equal(shouldAutoDismissTransmissionModal('failed'), true);
});

test('mantem o modal aberto enquanto a transmissao esta ativa', () => {
  assert.equal(shouldAutoDismissTransmissionModal('pending'), false);
  assert.equal(shouldAutoDismissTransmissionModal('running'), false);
  assert.equal(shouldAutoDismissTransmissionModal('waiting_network'), false);
  assert.equal(shouldAutoDismissTransmissionModal('retry'), false);
  assert.equal(shouldAutoDismissTransmissionModal('cancelling'), false);
});

test('mostra o modal somente para transmissoes iniciadas manualmente', () => {
  assert.equal(
    shouldShowTransmissionModal({ status: 'running', trigger_source: 'user' }),
    true,
  );
  assert.equal(
    shouldShowTransmissionModal({
      status: 'running',
      trigger_source: 'auto_after_save',
    }),
    false,
  );
});

test('reconhece silenciosamente somente resultados automaticos terminais', () => {
  assert.equal(
    shouldSilentlyAcknowledgeTransmissionResult({
      status: 'success',
      trigger_source: 'auto_after_save',
    }),
    true,
  );
  assert.equal(
    shouldSilentlyAcknowledgeTransmissionResult({
      status: 'running',
      trigger_source: 'auto_after_save',
    }),
    false,
  );
  assert.equal(
    shouldSilentlyAcknowledgeTransmissionResult({
      status: 'success',
      trigger_source: 'user',
    }),
    false,
  );
});
