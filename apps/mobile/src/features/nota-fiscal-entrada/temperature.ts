import {
  DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
  DEFAULT_QUANTITY_SCALE,
  formatQuantityForInput,
  normalizeManualQuantityInput,
  quantityNumberToCanonical,
} from '@/src/features/shared/quantity-input/quantity-input.utils';
import { parseInputNumber } from '@/src/features/shared/stock-movement/utils';

export function normalizeIncomingInvoiceTemperatureInput(
  rawValue: string,
): string {
  if (!rawValue) return '';
  const trimmedStart = rawValue.trimStart();
  const isNegative = trimmedStart.startsWith('-');
  const unsignedValue = isNegative ? trimmedStart.slice(1) : trimmedStart;
  const normalized = normalizeManualQuantityInput({
    rawValue: unsignedValue,
    allowDecimal: true,
    decimalScale: DEFAULT_QUANTITY_SCALE,
    maxIntegerDigits: DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
  });
  if (!normalized) return isNegative ? '-' : '';
  return isNegative ? `-${normalized}` : normalized;
}

export function formatIncomingInvoiceTemperatureInput(value: string): string {
  return formatQuantityForInput(value);
}

export function isValidIncomingInvoiceTemperatureInput(value: string): boolean {
  return value === '' || /^-?\d+(?:\.\d{0,3})?$/.test(value);
}

export function parseIncomingInvoiceTemperature(value: string): number | null {
  if (value === '') return null;
  if (!isValidIncomingInvoiceTemperatureInput(value)) {
    throw new Error('Informe uma temperatura decimal válida.');
  }
  return parseInputNumber(value);
}

export function incomingInvoiceTemperatureNumberToCanonical(
  value: number | null,
): string {
  return value == null
    ? ''
    : quantityNumberToCanonical(value, DEFAULT_QUANTITY_SCALE);
}

function formatIncomingInvoiceTemperatureMessageValue(value: number): string {
  const fixedValue = value.toFixed(DEFAULT_QUANTITY_SCALE);
  const withoutTrailingZeros = fixedValue
    .replace(/0+$/, '')
    .replace(/\.$/, '');
  return formatQuantityForInput(withoutTrailingZeros);
}

export function validateIncomingInvoiceTemperatureLimit(
  collectedTemperature: number | null,
  productTemperature: number | null | undefined,
): void {
  if (productTemperature == null || !Number.isFinite(productTemperature)) {
    return;
  }

  if (collectedTemperature == null) {
    throw new Error('A temperatura é obrigatória para este produto.');
  }

  if (collectedTemperature <= productTemperature) return;

  throw new Error(
    `Temperatura informada ${formatIncomingInvoiceTemperatureMessageValue(collectedTemperature)} maior que o valor permitido ${formatIncomingInvoiceTemperatureMessageValue(productTemperature)}`,
  );
}
