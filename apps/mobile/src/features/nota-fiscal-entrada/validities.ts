import type { NotaFiscalEntradaItemValidityInput } from '@/src/features/nota-fiscal-entrada/types';
import { getQuantityScale } from '@/src/features/shared/quantity-input/quantity-input.utils';
import { parseInputNumber } from '@/src/features/shared/stock-movement/utils';

export type NotaFiscalEntradaValidityDraft = {
  clientId: string;
  expirationDateInput: string;
  quantityInput: string;
};

type ValidityQuantityConfiguration = {
  allowDecimal: boolean;
  decimalScale: number;
};

export type IncomingInvoiceValidityBalance = {
  status: 'empty' | 'unavailable' | 'remaining' | 'complete' | 'exceeded';
  difference: string;
  message: string | null;
};

function quantityInputToScaledUnits(
  input: string,
  decimalScale: number,
): number | null {
  const normalized = input.trim().replace(',', '.');
  const match = /^(\d+)(?:\.(\d*))?$/.exec(normalized);
  if (!match) return null;

  const fraction = match[2] ?? '';
  if (fraction.length > decimalScale) return null;
  const unitDigits = `${match[1]}${fraction.padEnd(decimalScale, '0')}`;
  const units = Number(unitDigits);
  return Number.isSafeInteger(units) ? units : null;
}

function quantityNumberToScaledUnits(
  value: number | null,
  decimalScale: number,
): number | null {
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  return quantityInputToScaledUnits(value.toFixed(decimalScale), decimalScale);
}

function scaledUnitsToCanonical(units: number, decimalScale: number): string {
  if (!Number.isSafeInteger(units) || units < 0) return '';
  if (decimalScale === 0) return String(units);

  const digits = String(units).padStart(decimalScale + 1, '0');
  const integerPart = digits.slice(0, -decimalScale);
  const fractionPart = digits.slice(-decimalScale).replace(/0+$/, '');
  return fractionPart ? `${integerPart}.${fractionPart}` : integerPart;
}

function formatScaledUnits(units: number, decimalScale: number): string {
  return scaledUnitsToCanonical(units, decimalScale).replace('.', ',');
}

function getValidityDecimalScale(
  configuration: ValidityQuantityConfiguration,
): number {
  return getQuantityScale(
    configuration.allowDecimal,
    configuration.decimalScale,
  );
}

export function calculateIncomingInvoiceValidityBalance(
  drafts: NotaFiscalEntradaValidityDraft[],
  totalCollected: number | null,
  quantityConfiguration: ValidityQuantityConfiguration,
): IncomingInvoiceValidityBalance {
  if (drafts.length === 0) {
    return { status: 'empty', difference: '', message: null };
  }

  const decimalScale = getValidityDecimalScale(quantityConfiguration);
  const totalUnits = quantityNumberToScaledUnits(
    totalCollected,
    decimalScale,
  );
  if (totalUnits == null) {
    return {
      status: 'unavailable',
      difference: '',
      message: 'Informe o total coletado para conferir as validades.',
    };
  }

  let collectedUnits = 0;
  for (const draft of drafts) {
    if (!draft.quantityInput.trim()) continue;
    const quantityUnits = quantityInputToScaledUnits(
      draft.quantityInput,
      decimalScale,
    );
    if (quantityUnits != null) collectedUnits += quantityUnits;
  }

  const differenceUnits = totalUnits - collectedUnits;
  const difference = formatScaledUnits(
    Math.abs(differenceUnits),
    decimalScale,
  );
  if (differenceUnits > 0) {
    return {
      status: 'remaining',
      difference,
      message: `Ainda faltam ${difference} nas validades para completar o total coletado.`,
    };
  }
  if (differenceUnits < 0) {
    return {
      status: 'exceeded',
      difference,
      message: `As validades excedem o total coletado em ${difference}.`,
    };
  }
  return {
    status: 'complete',
    difference: '0',
    message: 'A soma das validades corresponde ao total coletado.',
  };
}

export function getIncomingInvoiceRemainingValidityQuantity(
  drafts: NotaFiscalEntradaValidityDraft[],
  currentClientId: string,
  totalCollected: number | null,
  quantityConfiguration: ValidityQuantityConfiguration,
): string | null {
  const currentDraft = drafts.find(
    (draft) => draft.clientId === currentClientId,
  );
  if (
    !currentDraft?.expirationDateInput.trim() ||
    currentDraft.quantityInput.trim()
  ) {
    return null;
  }

  const decimalScale = getValidityDecimalScale(quantityConfiguration);
  const totalUnits = quantityNumberToScaledUnits(
    totalCollected,
    decimalScale,
  );
  if (totalUnits == null) return null;

  let otherValidityUnits = 0;
  for (const draft of drafts) {
    if (draft.clientId === currentClientId || !draft.quantityInput.trim()) {
      continue;
    }
    const quantityUnits = quantityInputToScaledUnits(
      draft.quantityInput,
      decimalScale,
    );
    if (quantityUnits == null) return null;
    otherValidityUnits += quantityUnits;
  }

  const remainingUnits = totalUnits - otherValidityUnits;
  return remainingUnits > 0
    ? scaledUnitsToCanonical(remainingUnits, decimalScale)
    : null;
}

export function normalizeIncomingInvoiceExpirationDateInput(
  rawValue: string,
): string {
  const digits = rawValue.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function formatIncomingInvoiceExpirationDate(
  isoDate: string,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatIncomingInvoiceExpirationDatePickerValue(
  date: Date,
): string {
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

export function getIncomingInvoiceExpirationDatePickerValue(
  input: string,
  fallbackDate: Date = new Date(),
): Date {
  try {
    const isoDate = parseIncomingInvoiceExpirationDate(input);
    const [year, month, day] = isoDate.split('-').map(Number);
    return new Date(year, month - 1, day);
  } catch {
    const safeFallback = Number.isNaN(fallbackDate.getTime())
      ? new Date()
      : fallbackDate;
    return new Date(
      safeFallback.getFullYear(),
      safeFallback.getMonth(),
      safeFallback.getDate(),
    );
  }
}

export function parseIncomingInvoiceExpirationDate(
  input: string,
): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!match) {
    throw new Error('Informe a data de validade no formato DD/MM/AAAA.');
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    throw new Error('Informe uma data de validade válida.');
  }

  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parseIncomingInvoiceValidityDrafts(
  drafts: NotaFiscalEntradaValidityDraft[],
  quantityConfiguration: ValidityQuantityConfiguration,
  totalCollected: number | null,
): NotaFiscalEntradaItemValidityInput[] {
  if (drafts.length === 0) return [];

  const parsed: NotaFiscalEntradaItemValidityInput[] = [];
  const decimalScale = getValidityDecimalScale(quantityConfiguration);
  let validityTotalUnits = 0;

  for (const draft of drafts) {
    const expirationDateInput = draft.expirationDateInput.trim();
    const quantityInput = draft.quantityInput.trim();
    if (!expirationDateInput || !quantityInput) {
      throw new Error(
        'Preencha a data e a quantidade de cada validade adicionada.',
      );
    }

    const quantityUnits = quantityInputToScaledUnits(
      quantityInput,
      decimalScale,
    );
    if (quantityUnits == null || quantityUnits <= 0) {
      throw new Error('A quantidade da validade deve ser maior que zero.');
    }
    const quantity = parseInputNumber(quantityInput);
    if (
      !isValidIncomingInvoiceValidityQuantity(
        quantity,
        quantityConfiguration,
      )
    ) {
      throw new Error(
        'A quantidade da validade deve seguir a precisão permitida para o produto.',
      );
    }

    parsed.push({
      expirationDate: parseIncomingInvoiceExpirationDate(expirationDateInput),
      quantity,
    });
    validityTotalUnits += quantityUnits;
  }

  const totalCollectedUnits = quantityNumberToScaledUnits(
    totalCollected,
    decimalScale,
  );
  if (totalCollectedUnits == null) {
    throw new Error('Informe o total coletado antes de salvar as validades.');
  }

  const differenceUnits = totalCollectedUnits - validityTotalUnits;
  if (differenceUnits > 0) {
    const difference = formatScaledUnits(differenceUnits, decimalScale);
    throw new Error(
      `Ainda faltam ${difference} nas validades para completar o total coletado.`,
    );
  }
  if (differenceUnits < 0) {
    const difference = formatScaledUnits(-differenceUnits, decimalScale);
    throw new Error(
      `As validades excedem o total coletado em ${difference}.`,
    );
  }

  return parsed;
}

export function isValidIncomingInvoiceValidityInput(
  validity: NotaFiscalEntradaItemValidityInput,
  quantityConfiguration: ValidityQuantityConfiguration,
): boolean {
  if (
    !isValidIncomingInvoiceValidityQuantity(
      validity.quantity,
      quantityConfiguration,
    )
  ) {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(validity.expirationDate);
  if (!match) return false;
  const candidate = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return (
    candidate.getUTCFullYear() === Number(match[1]) &&
    candidate.getUTCMonth() === Number(match[2]) - 1 &&
    candidate.getUTCDate() === Number(match[3])
  );
}

export function isValidIncomingInvoiceValidityQuantity(
  quantity: number,
  configuration: ValidityQuantityConfiguration,
): boolean {
  if (!Number.isFinite(quantity) || quantity <= 0) return false;
  const scale = getQuantityScale(
    configuration.allowDecimal,
    configuration.decimalScale,
  );
  const factor = 10 ** scale;
  return Math.abs(quantity * factor - Math.round(quantity * factor)) < 1e-7;
}
