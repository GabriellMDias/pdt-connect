export function normalizeIncomingInvoicePasswordInput(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidIncomingInvoicePassword(value: string): boolean {
  return /^\d+$/.test(value);
}

export function normalizeIncomingInvoicePalletQuantityInput(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidIncomingInvoicePalletQuantityInput(value: string): boolean {
  if (value === '') return true;
  if (!/^\d+$/.test(value)) return false;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= 0;
}

export function parseIncomingInvoicePalletQuantity(value: string): number | null {
  if (value === '') return null;
  if (!isValidIncomingInvoicePalletQuantityInput(value)) {
    throw new Error('A quantidade de paletes deve ser um inteiro não negativo.');
  }
  return Number(value);
}

export function parseSingleIncomingInvoiceParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function parsePositiveIncomingInvoiceParam(
  value: string | string[] | undefined,
): number | null {
  const parsed = Number(parseSingleIncomingInvoiceParam(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function buildNotaFiscalEntradaScanContextKey(
  storeId: number,
  conferenceId: string,
): string {
  return `nota-fiscal-entrada:${storeId}:${conferenceId}`;
}
