import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateNotaFiscalSaidaTotal,
  isKgPackagingDescription,
  isNonNegativeDecimalInput,
  isNonNegativeIntegerInput,
} from '@/src/features/nota-fiscal-saida/calculation';

test('calcula a dedução de caixas para produto KG', () => {
  const result = calculateNotaFiscalSaidaTotal({
    quantityInput: '1',
    packageCountInput: '10',
    boxQuantityInput: '1',
    boxWeightInput: '1',
    isKgPackaging: true,
  });

  assert.deepEqual(result, {
    baseTotal: 10,
    boxDeduction: 1,
    total: 9,
    hasNegativeResult: false,
  });
});

test('recalcula com decimal pt-BR e aceita resultado zero', () => {
  assert.deepEqual(
    calculateNotaFiscalSaidaTotal({
      quantityInput: '2',
      packageCountInput: '1,5',
      boxQuantityInput: '2',
      boxWeightInput: '1,5',
      isKgPackaging: true,
    }),
    {
      baseTotal: 3,
      boxDeduction: 3,
      total: 0,
      hasNegativeResult: false,
    },
  );
});

test('bloqueia resultado negativo', () => {
  const result = calculateNotaFiscalSaidaTotal({
    quantityInput: '1',
    packageCountInput: '2',
    boxQuantityInput: '3',
    boxWeightInput: '1',
    isKgPackaging: true,
  });

  assert.equal(result.total, null);
  assert.equal(result.hasNegativeResult, true);
});

test('ignora campos de caixa quando a embalagem não é KG', () => {
  assert.deepEqual(
    calculateNotaFiscalSaidaTotal({
      quantityInput: '2',
      packageCountInput: '4',
      boxQuantityInput: '99',
      boxWeightInput: '99',
      isKgPackaging: false,
    }),
    {
      baseTotal: 8,
      boxDeduction: 0,
      total: 8,
      hasNegativeResult: false,
    },
  );
});

test('normaliza a identificação KG e valida entradas não negativas', () => {
  assert.equal(isKgPackagingDescription(' kg '), true);
  assert.equal(isKgPackagingDescription('K.G.'), true);
  assert.equal(isKgPackagingDescription('UN'), false);
  assert.equal(isNonNegativeIntegerInput('0'), true);
  assert.equal(isNonNegativeIntegerInput('12'), true);
  assert.equal(isNonNegativeIntegerInput('1,5'), false);
  assert.equal(isNonNegativeIntegerInput('-1'), false);
  assert.equal(isNonNegativeDecimalInput('0'), true);
  assert.equal(isNonNegativeDecimalInput('1,250'), true);
  assert.equal(isNonNegativeDecimalInput('-0,5'), false);
  assert.equal(isNonNegativeDecimalInput('1,2345'), false);
});
