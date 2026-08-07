import { parseInputNumber } from '@/src/features/shared/stock-movement/utils';

const CALCULATION_SCALE = 6;

export type NotaFiscalEntradaTotalInput = {
  quantityInput: string;
  packageCountInput: string;
  boxQuantityInput: string;
  boxWeightInput: string;
  isKgPackaging: boolean;
};

export type NotaFiscalEntradaTotalResult = {
  baseTotal: number;
  boxDeduction: number;
  total: number | null;
  hasNegativeResult: boolean;
};

function roundCalculation(value: number): number {
  return Number(value.toFixed(CALCULATION_SCALE));
}

export function isIncomingInvoiceKgPackaging(
  description: string | null | undefined,
): boolean {
  const normalized = description
    ?.trim()
    .toLocaleUpperCase('pt-BR')
    .replace(/[^A-Z]/g, '');
  return normalized === 'KG';
}

export function isNonNegativeIncomingInvoiceIntegerInput(value: string): boolean {
  return value.trim() === '' || /^\d+$/.test(value.trim());
}

export function isNonNegativeIncomingInvoiceDecimalInput(value: string): boolean {
  return value.trim() === '' || /^\d+(?:[.,]\d{0,3})?$/.test(value.trim());
}

export function calculateNotaFiscalEntradaTotal(
  input: NotaFiscalEntradaTotalInput,
): NotaFiscalEntradaTotalResult {
  const quantity = parseInputNumber(input.quantityInput);
  const packageCount = parseInputNumber(input.packageCountInput);
  const boxQuantity = input.isKgPackaging
    ? parseInputNumber(input.boxQuantityInput)
    : 0;
  const boxWeight = input.isKgPackaging
    ? parseInputNumber(input.boxWeightInput)
    : 0;
  const baseTotal = roundCalculation(quantity * packageCount);
  const boxDeduction = roundCalculation(boxQuantity * boxWeight);
  const rawTotal = roundCalculation(baseTotal - boxDeduction);
  const hasNegativeResult = rawTotal < 0;

  return {
    baseTotal,
    boxDeduction,
    total: hasNegativeResult ? null : Math.max(0, rawTotal),
    hasNegativeResult,
  };
}
