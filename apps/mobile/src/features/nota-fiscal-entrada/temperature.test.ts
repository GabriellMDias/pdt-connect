import assert from "node:assert/strict";
import test from "node:test";
import {
  formatIncomingInvoiceTemperatureInput,
  incomingInvoiceTemperatureNumberToCanonical,
  isValidIncomingInvoiceTemperatureInput,
  normalizeIncomingInvoiceTemperatureInput,
  parseIncomingInvoiceTemperature,
  validateIncomingInvoiceTemperatureLimit,
} from "./temperature";

test("temperatura usa normalização decimal do mobile e preserva o sinal", () => {
  assert.equal(normalizeIncomingInvoiceTemperatureInput("-18,5678"), "-18.567");
  assert.equal(normalizeIncomingInvoiceTemperatureInput("4.25"), "4.25");
  assert.equal(normalizeIncomingInvoiceTemperatureInput("-,5"), "-0.5");
  assert.equal(formatIncomingInvoiceTemperatureInput("-18.5"), "-18,5");
  assert.equal(incomingInvoiceTemperatureNumberToCanonical(-18.5), "-18.500");
});

test("temperatura vazia vira null e valores negativos são válidos", () => {
  assert.equal(isValidIncomingInvoiceTemperatureInput(""), true);
  assert.equal(isValidIncomingInvoiceTemperatureInput("-18.5"), true);
  assert.equal(isValidIncomingInvoiceTemperatureInput("4"), true);
  assert.equal(isValidIncomingInvoiceTemperatureInput("-"), false);
  assert.equal(parseIncomingInvoiceTemperature(""), null);
  assert.equal(parseIncomingInvoiceTemperature("4"), 4);
  assert.equal(parseIncomingInvoiceTemperature("4.25"), 4.25);
  assert.equal(parseIncomingInvoiceTemperature("-18.5"), -18.5);
  assert.equal(parseIncomingInvoiceTemperature("0"), 0);
});

test("produto sem limite permite temperatura vazia", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(null, null));
});

test("produto sem limite permite temperatura informada", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(20, null));
  assert.doesNotThrow(() =>
    validateIncomingInvoiceTemperatureLimit(-18, undefined),
  );
});

test("limite cadastrado exige temperatura", () => {
  assert.throws(() => validateIncomingInvoiceTemperatureLimit(null, 4.5), {
    message: "A temperatura é obrigatória para este produto.",
  });
});

test("temperatura abaixo do limite permite salvar", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(4.49, 4.5));
});

test("temperatura exatamente no limite permite salvar", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(4.5, 4.5));
});

test("temperatura acima do limite usa a mensagem definida", () => {
  assert.throws(() => validateIncomingInvoiceTemperatureLimit(5.25, 4.5), {
    message: "Temperatura informada 5,25 maior que o valor permitido 4,5",
  });
});

test("temperatura zero é tratada como valor informado", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(0, 0));
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(0, 1));
});

test("temperaturas negativas respeitam o limite máximo", () => {
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(-19, -18));
  assert.doesNotThrow(() => validateIncomingInvoiceTemperatureLimit(-18, -18));
  assert.throws(() => validateIncomingInvoiceTemperatureLimit(-17.5, -18), {
    message: "Temperatura informada -17,5 maior que o valor permitido -18",
  });
});
