export function normalizeInvoicePasswordInput(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidInvoicePassword(value: string): boolean {
  return /^\d+$/.test(value);
}

export function parseSingleParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function parsePositiveIntParam(value: string | string[] | undefined): number | null {
  const parsed = Number(parseSingleParam(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function buildNotaFiscalSaidaScanContextKey(
  storeId: number,
  conferenceId: string,
): string {
  return `nota-fiscal-saída:${storeId}:${conferenceId}`;
}
