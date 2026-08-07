import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isValidIncomingInvoicePassword,
  isValidIncomingInvoicePalletQuantityInput,
  buildNotaFiscalEntradaScanContextKey,
  normalizeIncomingInvoicePasswordInput,
  normalizeIncomingInvoicePalletQuantityInput,
  parseIncomingInvoicePalletQuantity,
  parsePositiveIncomingInvoiceParam,
  parseSingleIncomingInvoiceParam,
} from './utils';

test('senha da NF Entrada aceita somente dígitos e preserva zeros à esquerda', () => {
  assert.equal(normalizeIncomingInvoicePasswordInput(' 00A1-23 '), '00123');
  assert.equal(isValidIncomingInvoicePassword('00123'), true);
  assert.equal(isValidIncomingInvoicePassword(''), false);
  assert.equal(isValidIncomingInvoicePassword('12A3'), false);
  assert.equal(parseSingleIncomingInvoiceParam(['incoming-1', 'incoming-2']), 'incoming-1');
});

test('quantidade de paletes aceita inteiro não negativo e converte vazio para null', () => {
  assert.equal(normalizeIncomingInvoicePalletQuantityInput(' 1A2-3 '), '123');
  assert.equal(isValidIncomingInvoicePalletQuantityInput(''), true);
  assert.equal(isValidIncomingInvoicePalletQuantityInput('0'), true);
  assert.equal(isValidIncomingInvoicePalletQuantityInput('12'), true);
  assert.equal(isValidIncomingInvoicePalletQuantityInput('1.5'), false);
  assert.equal(isValidIncomingInvoicePalletQuantityInput('-1'), false);
  assert.equal(isValidIncomingInvoicePalletQuantityInput('99999999999999999'), false);
  assert.equal(parseIncomingInvoicePalletQuantity(''), null);
  assert.equal(parseIncomingInvoicePalletQuantity('0'), 0);
  assert.equal(parseIncomingInvoicePalletQuantity('12'), 12);
});

test('parâmetros da coleta identificam loja e contexto do scanner', () => {
  assert.equal(parsePositiveIncomingInvoiceParam('7'), 7);
  assert.equal(parsePositiveIncomingInvoiceParam('0'), null);
  assert.equal(parsePositiveIncomingInvoiceParam('abc'), null);
  assert.equal(
    buildNotaFiscalEntradaScanContextKey(7, 'incoming-1'),
    'nota-fiscal-entrada:7:incoming-1',
  );
});
