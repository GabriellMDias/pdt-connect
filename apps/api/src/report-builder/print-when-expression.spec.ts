import { BadRequestException } from "@nestjs/common";
import {
  evaluatePrintWhenExpression,
  validatePrintWhenExpression,
} from "./print-when-expression";

describe("Print When Expression", () => {
  it.each([
    ["false && true", false],
    ["true || false", true],
    ["false && true || true", true],
    ["true || (false && true)", true],
    ["$F{total} > 0 && $P{enabled}", false],
  ])("consumes every operand in %s", (expression, expected) => {
    expect(() => validatePrintWhenExpression(expression)).not.toThrow();
    expect(
      evaluatePrintWhenExpression(expression, {
        F: { total: 0 },
        P: { enabled: true },
        V: {},
      }),
    ).toBe(expected);
  });

  it("still validates the syntax of a logically skipped operand", () => {
    expect(() => validatePrintWhenExpression("true || (false &&)")).toThrow(
      BadRequestException,
    );
  });

  it("evaluates fields, parameters, variables and boolean operators without JavaScript", () => {
    expect(
      evaluatePrintWhenExpression("$F{total} >= $P{minimum} && !$V{empty}", {
        F: { total: 12 },
        P: { minimum: 10 },
        V: { empty: false },
      }),
    ).toBe(true);
  });

  it("rejects calls and arbitrary JavaScript tokens", () => {
    expect(() => validatePrintWhenExpression("process.exit()")).toThrow(
      BadRequestException,
    );
    expect(() =>
      validatePrintWhenExpression('new Function("return 1")'),
    ).toThrow(BadRequestException);
  });
});
