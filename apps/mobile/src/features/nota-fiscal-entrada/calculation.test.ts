import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateNotaFiscalEntradaTotal,
  isIncomingInvoiceKgPackaging,
} from './calculation';

test('NF Entrada mantém o cálculo KG com desconto de caixas', () => {
  const result = calculateNotaFiscalEntradaTotal({
    quantityInput: '1',
    packageCountInput: '10',
    boxQuantityInput: '1',
    boxWeightInput: '1',
    isKgPackaging: true,
  });
  assert.equal(result.total, 9);
  assert.equal(result.hasNegativeResult, false);
});

test('NF Entrada calcula o líquido antes da transmissão', () => {
  const result = calculateNotaFiscalEntradaTotal({
    quantityInput: '1',
    packageCountInput: '10',
    boxQuantityInput: '2',
    boxWeightInput: '0,5',
    isKgPackaging: true,
  });

  assert.equal(result.baseTotal, 10);
  assert.equal(result.boxDeduction, 1);
  assert.equal(result.total, 9);
});

test('NF Entrada ignora caixas fora de KG e bloqueia total negativo', () => {
  assert.equal(isIncomingInvoiceKgPackaging(' kg '), true);
  assert.equal(isIncomingInvoiceKgPackaging('UN'), false);
  assert.equal(
    calculateNotaFiscalEntradaTotal({
      quantityInput: '1',
      packageCountInput: '1',
      boxQuantityInput: '5',
      boxWeightInput: '5',
      isKgPackaging: false,
    }).total,
    1,
  );
  assert.equal(
    calculateNotaFiscalEntradaTotal({
      quantityInput: '1',
      packageCountInput: '1',
      boxQuantityInput: '2',
      boxWeightInput: '1',
      isKgPackaging: true,
    }).total,
    null,
  );
});
