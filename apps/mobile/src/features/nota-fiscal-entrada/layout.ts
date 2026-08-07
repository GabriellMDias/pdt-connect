export const NOTA_FISCAL_ENTRADA_COMPACT_WIDTH = 390;

export function isNotaFiscalEntradaCompactLayout(width: number): boolean {
  return Number.isFinite(width) && width < NOTA_FISCAL_ENTRADA_COMPACT_WIDTH;
}
