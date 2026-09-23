import { describe, expect, it } from "vitest";
import {
  evaluatePrintWhenExpression,
  PrintWhenExpressionError,
  validatePrintWhenExpression
} from "@poc-report-builder/shared";

describe("print when expression evaluator", () => {
  const context = {
    fields: {
      valor: 10,
      status: "A",
      quantidade: 3
    },
    parameters: {
      ativo: true
    },
    variables: {
      total: 25
    }
  };

  it("returns true for empty expressions", () => {
    expect(evaluatePrintWhenExpression("")).toBe(true);
    expect(evaluatePrintWhenExpression(null)).toBe(true);
  });

  it("evaluates field numeric comparisons", () => {
    expect(evaluatePrintWhenExpression("$F{valor} > 0", context)).toBe(true);
    expect(evaluatePrintWhenExpression("$F{valor} <= 0", context)).toBe(false);
  });

  it("evaluates parameter boolean comparisons", () => {
    expect(evaluatePrintWhenExpression("$P{ativo} == true", context)).toBe(true);
    expect(evaluatePrintWhenExpression("$P{ativo} != true", context)).toBe(false);
  });

  it("evaluates string comparisons", () => {
    expect(evaluatePrintWhenExpression("$F{status} == 'A'", context)).toBe(true);
    expect(evaluatePrintWhenExpression('$F{status} == "I"', context)).toBe(false);
  });

  it("evaluates &&", () => {
    expect(evaluatePrintWhenExpression("$F{quantidade} > 0 && $F{valor} > 0", context)).toBe(true);
    expect(evaluatePrintWhenExpression("$F{quantidade} > 0 && $F{valor} < 0", context)).toBe(false);
  });

  it("evaluates ||", () => {
    expect(evaluatePrintWhenExpression("$F{quantidade} < 0 || $F{valor} > 0", context)).toBe(true);
    expect(evaluatePrintWhenExpression("$F{quantidade} < 0 || $F{valor} < 0", context)).toBe(false);
  });

  it("evaluates !", () => {
    expect(evaluatePrintWhenExpression("!$P{ativo}", context)).toBe(false);
    expect(evaluatePrintWhenExpression("!($F{valor} < 0)", context)).toBe(true);
  });

  it("supports parentheses", () => {
    expect(evaluatePrintWhenExpression("($F{valor} > 0 && $P{ativo} == true) || $V{total} < 0", context)).toBe(true);
  });

  it("treats missing fields as null", () => {
    expect(evaluatePrintWhenExpression("$F{inexistente} == null", context)).toBe(true);
    expect(evaluatePrintWhenExpression("$F{inexistente} > 0", context)).toBe(false);
  });

  it("rejects invalid expressions", () => {
    expect(() => evaluatePrintWhenExpression("$F{valor} >", context)).toThrow(PrintWhenExpressionError);
    expect(validatePrintWhenExpression("$F{valor} >").valid).toBe(false);
  });

  it("rejects arbitrary JavaScript attempts", () => {
    expect(() => evaluatePrintWhenExpression("process.exit()", context)).toThrow(PrintWhenExpressionError);
    expect(() => evaluatePrintWhenExpression("constructor.constructor('return true')()", context)).toThrow(PrintWhenExpressionError);
    expect(() => evaluatePrintWhenExpression("$F{valor} > 0; true", context)).toThrow(PrintWhenExpressionError);
  });
});
