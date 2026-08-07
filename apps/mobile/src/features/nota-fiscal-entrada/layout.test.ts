import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isNotaFiscalEntradaCompactLayout,
  NOTA_FISCAL_ENTRADA_COMPACT_WIDTH,
} from './layout';

test('seção de validades adapta as linhas somente em telas compactas', () => {
  assert.equal(isNotaFiscalEntradaCompactLayout(320), true);
  assert.equal(isNotaFiscalEntradaCompactLayout(360), true);
  assert.equal(
    isNotaFiscalEntradaCompactLayout(NOTA_FISCAL_ENTRADA_COMPACT_WIDTH),
    false,
  );
  assert.equal(isNotaFiscalEntradaCompactLayout(430), false);
});
