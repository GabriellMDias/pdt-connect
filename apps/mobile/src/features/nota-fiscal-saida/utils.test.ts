import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isValidInvoicePassword,
  normalizeInvoicePasswordInput,
} from '@/src/features/nota-fiscal-saida/utils';

test('senha da NF Saída aceita somente dígitos sem remover zeros à esquerda', () => {
  assert.equal(normalizeInvoicePasswordInput('00 12A3-4'), '001234');
  assert.equal(normalizeInvoicePasswordInput('0007'), '0007');
  assert.equal(isValidInvoicePassword('0007'), true);
  assert.equal(isValidInvoicePassword(''), false);
  assert.equal(isValidInvoicePassword('12A3'), false);
});
