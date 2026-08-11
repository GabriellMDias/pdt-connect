const TRANSMISSION_QUANTITY_SCALE = 6;

export function calculateInvoiceCollectorQuantity(input: {
  totalQuantity: number;
  collectedQuantity: number;
}): number {
  if (
    !Number.isFinite(input.totalQuantity) ||
    input.totalQuantity < 0 ||
    !Number.isFinite(input.collectedQuantity) ||
    input.collectedQuantity <= 0
  ) {
    throw new Error('Quantidade inválida para transmissão da Nota Fiscal.');
  }

  return Number(
    (input.totalQuantity / input.collectedQuantity).toFixed(
      TRANSMISSION_QUANTITY_SCALE,
    ),
  );
}
