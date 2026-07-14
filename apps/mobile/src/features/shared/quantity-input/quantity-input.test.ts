import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyDecimalShift,
  canonicalQuantityToDigits,
  formatQuantityForInput,
  normalizeManualQuantityInput,
  resolveAutomaticQuantityChange,
} from './quantity-input.utils';

function typeAutomatic(
  keys: string,
  decimalScale: number,
  maxIntegerDigits = 9,
) {
  let state = applyDecimalShift('', decimalScale);

  for (const key of keys) {
    state = resolveAutomaticQuantityChange({
      currentDigits: state.digits,
      nextDisplayValue: `${state.displayValue}${key}`,
      decimalScale,
      maxIntegerDigits,
    });
  }

  return state;
}

test('QuantityInput automatico desloca tres casas sem usar ponto flutuante', () => {
  assert.equal(typeAutomatic('1', 3).displayValue, '0,001');
  assert.equal(typeAutomatic('12', 3).displayValue, '0,012');
  assert.equal(typeAutomatic('124', 3).displayValue, '0,124');
  assert.equal(typeAutomatic('1244', 3).displayValue, '1,244');
  assert.equal(typeAutomatic('1244', 3).canonicalValue, '1.244');
});

test('QuantityInput automatico remove o ultimo digito com backspace', () => {
  const entered = typeAutomatic('1244', 3);
  const firstBackspace = resolveAutomaticQuantityChange({
    currentDigits: entered.digits,
    nextDisplayValue: entered.displayValue.slice(0, -1),
    decimalScale: 3,
  });
  const secondBackspace = resolveAutomaticQuantityChange({
    currentDigits: firstBackspace.digits,
    nextDisplayValue: firstBackspace.displayValue.slice(0, -1),
    decimalScale: 3,
  });

  assert.equal(firstBackspace.displayValue, '0,124');
  assert.equal(secondBackspace.displayValue, '0,012');
});

test('QuantityInput automatico trata vazio, zeros a esquerda e colagem', () => {
  assert.deepEqual(applyDecimalShift('', 3), {
    digits: '',
    canonicalValue: '',
    displayValue: '',
  });

  const leadingZeros = typeAutomatic('001', 3);
  assert.equal(leadingZeros.digits, '001');
  assert.equal(leadingZeros.displayValue, '0,001');

  const pasted = resolveAutomaticQuantityChange({
    currentDigits: '',
    nextDisplayValue: '1.244',
    decimalScale: 3,
  });
  assert.equal(pasted.displayValue, '1,244');
  assert.equal(pasted.canonicalValue, '1.244');

  const pastedSmallValue = resolveAutomaticQuantityChange({
    currentDigits: '',
    nextDisplayValue: '0,001',
    decimalScale: 3,
  });
  assert.equal(pastedSmallValue.digits, '1');
  assert.equal(pastedSmallValue.displayValue, '0,001');
});

test('QuantityInput automatico limita quantidade muito grande', () => {
  const result = resolveAutomaticQuantityChange({
    currentDigits: '',
    nextDisplayValue: '1234567890123',
    decimalScale: 3,
    maxIntegerDigits: 9,
  });

  assert.equal(result.limitReached, true);
  assert.equal(result.digits, '123456789012');
  assert.equal(result.displayValue, '123456789,012');
});

test('QuantityInput automatico suporta duas casas e backspace', () => {
  assert.equal(typeAutomatic('1', 2).displayValue, '0,01');
  assert.equal(typeAutomatic('123', 2).displayValue, '1,23');

  const entered = typeAutomatic('123', 2);
  const backspace = resolveAutomaticQuantityChange({
    currentDigits: entered.digits,
    nextDisplayValue: entered.displayValue.slice(0, -1),
    decimalScale: 2,
  });
  assert.equal(backspace.displayValue, '0,12');
});

test('QuantityInput manual preserva estados intermediarios e aceita ponto ou virgula', () => {
  const normalize = (rawValue: string) =>
    normalizeManualQuantityInput({
      rawValue,
      allowDecimal: true,
      decimalScale: 3,
    });

  assert.equal(normalize('1'), '1');
  assert.equal(normalize('1,'), '1.');
  assert.equal(normalize('1,2'), '1.2');
  assert.equal(normalize('1.2'), '1.2');
  assert.equal(normalize('1,234'), '1.234');
  assert.equal(formatQuantityForInput(normalize('1.234')), '1,234');
});

test('QuantityInput manual ignora segundo separador, excesso e caracteres invalidos', () => {
  const normalize = (rawValue: string) =>
    normalizeManualQuantityInput({
      rawValue,
      allowDecimal: true,
      decimalScale: 3,
    });

  assert.equal(normalize('1,2,3'), '1.23');
  assert.equal(normalize('1,2349'), '1.234');
  assert.equal(normalize('a1x,2kg'), '1.2');
  assert.equal(normalize(' 1.234 '), '1.234');
});

test('QuantityInput inteiro ignora preferencia decimal, separador, backspace e vazio', () => {
  const normalizeInteger = (rawValue: string) =>
    normalizeManualQuantityInput({
      rawValue,
      allowDecimal: false,
      decimalScale: 3,
    });

  assert.equal(normalizeInteger('1244'), '1244');
  assert.equal(normalizeInteger('1,25'), '1');
  assert.equal(normalizeInteger('124'), '124');
  assert.equal(normalizeInteger(''), '');
});

test('conversao pt-BR e canonica preserva precisao e mudanca de modo', () => {
  const canonical = normalizeManualQuantityInput({
    rawValue: '001,230',
    allowDecimal: true,
    decimalScale: 3,
  });
  assert.equal(canonical, '001.230');
  assert.equal(formatQuantityForInput(canonical), '001,230');

  const automaticDigits = canonicalQuantityToDigits('1.244', 3);
  const automatic = applyDecimalShift(automaticDigits, 3);
  assert.equal(automatic.canonicalValue, '1.244');
  assert.equal(formatQuantityForInput('1.244'), '1,244');
});
