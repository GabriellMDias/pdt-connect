import { useEffect, useRef, useState, type RefObject } from 'react';
import type { TextInput } from 'react-native';
import { MovementMetricField } from '@/src/features/shared/stock-movement/components/movement-metric-field';
import {
  DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
  applyDecimalShift,
  canonicalQuantityToDigits,
  formatQuantityForInput,
  getQuantityScale,
  normalizeManualQuantityInput,
  resolveAutomaticQuantityChange,
} from '@/src/features/shared/quantity-input/quantity-input.utils';

export type QuantityInputProps = {
  label: string;
  value: string;
  onValueChange: (canonicalValue: string) => void;
  allowDecimal: boolean;
  decimalScale: number;
  autoDecimalShift: boolean;
  maxIntegerDigits?: number;
  disabled?: boolean;
  error?: string | null;
  inputRef?: RefObject<TextInput | null>;
  onFocus?: () => void;
  onSubmitEditing?: () => void;
  testID?: string;
};

export function QuantityInput({
  label,
  value,
  onValueChange,
  allowDecimal,
  decimalScale,
  autoDecimalShift,
  maxIntegerDigits = DEFAULT_QUANTITY_MAX_INTEGER_DIGITS,
  disabled = false,
  error,
  inputRef,
  onFocus,
  onSubmitEditing,
  testID,
}: QuantityInputProps) {
  const scale = getQuantityScale(allowDecimal, decimalScale);
  const automaticMode = autoDecimalShift && allowDecimal && scale > 0;
  const configurationKey = `${automaticMode}:${scale}:${maxIntegerDigits}`;
  const configurationKeyRef = useRef(configurationKey);
  const lastEmittedValueRef = useRef<string | null>(null);
  const [automaticDigits, setAutomaticDigits] = useState(() =>
    automaticMode ? canonicalQuantityToDigits(value, scale) : '',
  );

  useEffect(() => {
    if (configurationKeyRef.current !== configurationKey) {
      configurationKeyRef.current = configurationKey;
      lastEmittedValueRef.current = null;
      setAutomaticDigits(
        automaticMode ? canonicalQuantityToDigits(value, scale) : '',
      );
      return;
    }

    if (
      automaticMode &&
      value !== lastEmittedValueRef.current
    ) {
      setAutomaticDigits(canonicalQuantityToDigits(value, scale));
    }
  }, [automaticMode, configurationKey, scale, value]);

  const displayValue = automaticMode
    ? applyDecimalShift(automaticDigits, scale).displayValue
    : formatQuantityForInput(value);

  return (
    <MovementMetricField
      accessibilityHint={
        automaticMode
          ? `Os dígitos são posicionados automaticamente em ${scale} casas decimais.`
          : allowDecimal
            ? `Use vírgula ou ponto para informar até ${scale} casas decimais.`
            : 'Este item aceita apenas quantidade inteira.'
      }
      accessibilityLabel={label}
      editable={!disabled}
      error={error}
      inputRef={inputRef}
      keyboardType={allowDecimal ? 'decimal-pad' : 'number-pad'}
      label={label}
      testID={testID}
      value={displayValue}
      onChangeText={(nextDisplayValue) => {
        if (automaticMode) {
          const next = resolveAutomaticQuantityChange({
            currentDigits: automaticDigits,
            nextDisplayValue,
            decimalScale: scale,
            maxIntegerDigits,
          });
          setAutomaticDigits(next.digits);
          lastEmittedValueRef.current = next.canonicalValue;
          onValueChange(next.canonicalValue);
          return;
        }

        const nextCanonicalValue = normalizeManualQuantityInput({
          rawValue: nextDisplayValue,
          allowDecimal,
          decimalScale: scale,
          maxIntegerDigits,
        });
        lastEmittedValueRef.current = nextCanonicalValue;
        onValueChange(nextCanonicalValue);
      }}
      onFocus={onFocus}
      onSubmitEditing={onSubmitEditing}
    />
  );
}
