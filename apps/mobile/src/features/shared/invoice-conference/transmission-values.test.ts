import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateInvoiceCollectorQuantity } from './transmission-values';

test('converte Total 120 e Quantidade 4 nos valores esperados pelo coletor', () => {
  assert.equal(
    calculateInvoiceCollectorQuantity({
      totalQuantity: 120,
      collectedQuantity: 4,
    }),
    30,
  );
});

test('preserva o líquido KG quando existe uma embalagem coletada', () => {
  assert.equal(
    calculateInvoiceCollectorQuantity({
      totalQuantity: 9,
      collectedQuantity: 1,
    }),
    9,
  );
});
