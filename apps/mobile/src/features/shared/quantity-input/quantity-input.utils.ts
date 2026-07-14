export const DEFAULT_QUANTITY_SCALE = 3;
// Quantidades operacionais do dominio usam numeric(12,3): 9 digitos inteiros.
export const DEFAULT_QUANTITY_MAX_INTEGER_DIGITS = 9;
export const MAX_SUPPORTED_QUANTITY_SCALE = 6;

export type ShiftedQuantity = {
  digits: string;
  canonicalValue: string;
  displayValue: string;
};

export type AutomaticQuantityChange = ShiftedQuantity & {
  limitReached: boolean;
};

function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function stripLeadingZeros(value: string): string {
  return value.replace(/^0+(?=\d)/, '');
}

export function getQuantityScale(
  allowDecimal: boolean,
  decimalScale: number,
): number {
  if (!allowDecimal) return 0;
  if (!Number.isFinite(decimalScale)) return DEFAULT_QUANTITY_SCALE;
  return Math.max(
    0,
    Math.min(MAX_SUPPORTED_QUANTITY_SCALE, Math.trunc(decimalScale)),
  );
}

export function normalizeManualQuantityInput(payload: {
  rawValue: string;
  allowDecimal: boolean;
  decimalScale: number;
  maxIntegerDigits?: number;
}): string {
  if (!payload.rawValue) return '';

  const maxIntegerDigits = Math.max(
    1,
    Math.trunc(
      payload.maxIntegerDigits ?? DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
    ),
  );
  const decimalScale = getQuantityScale(
    payload.allowDecimal,
    payload.decimalScale,
  );
  const normalizedSeparators = payload.rawValue.replace(/,/g, '.');

  if (decimalScale === 0) {
    const separatorIndex = normalizedSeparators.indexOf('.');
    const integerSource =
      separatorIndex >= 0
        ? normalizedSeparators.slice(0, separatorIndex)
        : normalizedSeparators;
    return onlyDigits(integerSource).slice(0, maxIntegerDigits);
  }

  let integerDigits = '';
  let fractionalDigits = '';
  let hasSeparator = false;

  for (const char of normalizedSeparators) {
    if (/\d/.test(char)) {
      if (hasSeparator) {
        if (fractionalDigits.length < decimalScale) {
          fractionalDigits += char;
        }
      } else if (integerDigits.length < maxIntegerDigits) {
        integerDigits += char;
      }
      continue;
    }

    if (char === '.' && !hasSeparator) {
      hasSeparator = true;
    }
  }

  if (!integerDigits && !hasSeparator) return '';

  const canonicalInteger = integerDigits || '0';
  return hasSeparator
    ? `${canonicalInteger}.${fractionalDigits}`
    : canonicalInteger;
}

export function formatQuantityForInput(
  canonicalValue: string,
): string {
  return canonicalValue.replace('.', ',');
}

export function quantityNumberToCanonical(
  value: number,
  decimalScale: number,
): string {
  if (!Number.isFinite(value)) return '';
  const scale = getQuantityScale(decimalScale > 0, decimalScale);
  return value.toFixed(scale);
}

export function canonicalQuantityToDigits(
  canonicalValue: string,
  decimalScale: number,
): string {
  if (!canonicalValue.trim()) return '';

  const scale = getQuantityScale(decimalScale > 0, decimalScale);
  const normalized = normalizeManualQuantityInput({
    rawValue: canonicalValue,
    allowDecimal: scale > 0,
    decimalScale: scale,
    maxIntegerDigits: Number.MAX_SAFE_INTEGER,
  });
  if (!normalized) return '';

  const [integerPart = '0', fractionalPart = ''] = normalized.split('.');
  if (scale === 0) return stripLeadingZeros(integerPart) || '0';

  const scaledDigits = `${integerPart}${fractionalPart
    .padEnd(scale, '0')
    .slice(0, scale)}`;
  return stripLeadingZeros(scaledDigits) || '0';
}

export function applyDecimalShift(
  rawDigits: string,
  decimalScale: number,
): ShiftedQuantity {
  const digits = onlyDigits(rawDigits);
  if (!digits) {
    return {
      digits: '',
      canonicalValue: '',
      displayValue: '',
    };
  }

  const scale = getQuantityScale(decimalScale > 0, decimalScale);
  if (scale === 0) {
    const integerValue = stripLeadingZeros(digits) || '0';
    return {
      digits,
      canonicalValue: integerValue,
      displayValue: integerValue,
    };
  }

  const paddedDigits = digits.padStart(scale + 1, '0');
  const integerPart =
    stripLeadingZeros(paddedDigits.slice(0, -scale)) || '0';
  const fractionalPart = paddedDigits.slice(-scale);

  return {
    digits,
    canonicalValue: `${integerPart}.${fractionalPart}`,
    displayValue: `${integerPart},${fractionalPart}`,
  };
}

export function resolveAutomaticQuantityChange(payload: {
  currentDigits: string;
  nextDisplayValue: string;
  decimalScale: number;
  maxIntegerDigits?: number;
}): AutomaticQuantityChange {
  const scale = getQuantityScale(true, payload.decimalScale);
  const maxIntegerDigits = Math.max(
    1,
    Math.trunc(
      payload.maxIntegerDigits ?? DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
    ),
  );
  const maximumDigits = maxIntegerDigits + scale;
  const currentDigits = onlyDigits(payload.currentDigits).slice(
    0,
    maximumDigits,
  );
  const currentDisplay = applyDecimalShift(currentDigits, scale).displayValue;
  const nextDisplay = payload.nextDisplayValue.replace(/\./g, ',');

  let candidateDigits: string;

  if (!nextDisplay) {
    candidateDigits = '';
  } else if (!currentDisplay && nextDisplay.includes(',')) {
    candidateDigits = canonicalQuantityToDigits(nextDisplay, scale);
  } else if (nextDisplay.startsWith(currentDisplay)) {
    const appendedDigits = onlyDigits(nextDisplay.slice(currentDisplay.length));
    candidateDigits = `${currentDigits}${appendedDigits}`;
  } else if (currentDisplay.startsWith(nextDisplay)) {
    const removedDigitCount = onlyDigits(
      currentDisplay.slice(nextDisplay.length),
    ).length;
    candidateDigits =
      removedDigitCount > 0
        ? currentDigits.slice(0, -removedDigitCount)
        : currentDigits;
  } else {
    candidateDigits = nextDisplay.includes(',')
      ? canonicalQuantityToDigits(nextDisplay, scale)
      : onlyDigits(nextDisplay);
  }

  const limitReached = candidateDigits.length > maximumDigits;
  const limitedDigits = candidateDigits.slice(0, maximumDigits);
  return {
    ...applyDecimalShift(limitedDigits, scale),
    limitReached,
  };
}
