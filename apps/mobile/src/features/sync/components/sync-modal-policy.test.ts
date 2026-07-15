import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldAutoDismissSyncModal } from './sync-modal-policy';

test('fecha automaticamente quando a sincronizacao termina com sucesso', () => {
  assert.equal(shouldAutoDismissSyncModal('success'), true);
});

test('fecha automaticamente depois que o cancelamento termina', () => {
  assert.equal(shouldAutoDismissSyncModal('cancelled'), true);
});

test('mantem falha importante visivel para diagnostico', () => {
  assert.equal(shouldAutoDismissSyncModal('failed'), false);
});
