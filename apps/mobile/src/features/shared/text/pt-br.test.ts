import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPtBrCount } from './pt-br';

test('formata singular e plural em Português Brasileiro', () => {
  assert.equal(formatPtBrCount(1, 'item transmitido', 'itens transmitidos'), '1 item transmitido');
  assert.equal(formatPtBrCount(2, 'item transmitido', 'itens transmitidos'), '2 itens transmitidos');
  assert.equal(formatPtBrCount(22_540, 'produto', 'produtos'), '22.540 produtos');
});
