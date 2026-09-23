export interface PrintWhenExpressionContext {
  fields?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  variables?: Record<string, unknown>;
}

export interface PrintWhenExpressionValidationResult {
  valid: boolean;
  error?: string;
}

type PrintWhenScope = "F" | "P" | "V";

type Token =
  | { type: "reference"; scope: PrintWhenScope; name: string }
  | { type: "string"; value: string }
  | { type: "number"; value: number }
  | { type: "boolean"; value: boolean }
  | { type: "null"; value: null }
  | { type: "operator"; value: "==" | "!=" | ">" | ">=" | "<" | "<=" | "&&" | "||" | "!" }
  | { type: "leftParen" }
  | { type: "rightParen" }
  | { type: "eof" };

type PrintWhenOperator = Extract<Token, { type: "operator" }>["value"];

export class PrintWhenExpressionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrintWhenExpressionError";
  }
}

export function evaluatePrintWhenExpression(
  expression: string | null | undefined,
  context: PrintWhenExpressionContext = {}
): boolean {
  const trimmed = expression?.trim();
  if (!trimmed) {
    return true;
  }

  const parser = new PrintWhenExpressionParser(tokenizePrintWhenExpression(trimmed), context);
  return toBoolean(parser.parse());
}

export function validatePrintWhenExpression(expression: string | null | undefined): PrintWhenExpressionValidationResult {
  try {
    evaluatePrintWhenExpression(expression, {});
    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : "Expressão inválida."
    };
  }
}

function tokenizePrintWhenExpression(expression: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const char = expression[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === "$" && ["F", "P", "V"].includes(expression[index + 1]) && expression[index + 2] === "{") {
      const scope = expression[index + 1] as PrintWhenScope;
      const end = expression.indexOf("}", index + 3);
      if (end === -1) {
        throw new PrintWhenExpressionError(`Referência $${scope}{...} sem fechamento.`);
      }

      const name = expression.slice(index + 3, end).trim();
      if (!name) {
        throw new PrintWhenExpressionError(`Referência $${scope}{...} sem nome.`);
      }

      tokens.push({ type: "reference", scope, name });
      index = end + 1;
      continue;
    }

    if (char === "'" || char === "\"") {
      const quote = char;
      let value = "";
      index += 1;
      while (index < expression.length) {
        const current = expression[index];
        if (current === "\\") {
          const next = expression[index + 1];
          if (next === undefined) {
            throw new PrintWhenExpressionError("String com escape incompleto.");
          }
          value += next;
          index += 2;
          continue;
        }
        if (current === quote) {
          break;
        }
        value += current;
        index += 1;
      }
      if (expression[index] !== quote) {
        throw new PrintWhenExpressionError("String sem fechamento.");
      }
      tokens.push({ type: "string", value });
      index += 1;
      continue;
    }

    if (/\d/.test(char) || (char === "-" && /\d/.test(expression[index + 1] ?? ""))) {
      const match = /^-?\d+(?:\.\d+)?/.exec(expression.slice(index));
      if (!match) {
        throw new PrintWhenExpressionError("Número inválido.");
      }
      tokens.push({ type: "number", value: Number(match[0]) });
      index += match[0].length;
      continue;
    }

    const twoCharOperator = expression.slice(index, index + 2);
    if (["==", "!=", ">=", "<=", "&&", "||"].includes(twoCharOperator)) {
      tokens.push({ type: "operator", value: twoCharOperator as PrintWhenOperator });
      index += 2;
      continue;
    }

    if ([">", "<", "!"].includes(char)) {
      tokens.push({ type: "operator", value: char as PrintWhenOperator });
      index += 1;
      continue;
    }

    if (char === "(") {
      tokens.push({ type: "leftParen" });
      index += 1;
      continue;
    }

    if (char === ")") {
      tokens.push({ type: "rightParen" });
      index += 1;
      continue;
    }

    if (/[A-Za-z_]/.test(char)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expression.slice(index));
      const value = match?.[0] ?? "";
      if (value === "true" || value === "false") {
        tokens.push({ type: "boolean", value: value === "true" });
        index += value.length;
        continue;
      }
      if (value === "null") {
        tokens.push({ type: "null", value: null });
        index += value.length;
        continue;
      }
      throw new PrintWhenExpressionError(`Token não permitido: "${value}".`);
    }

    throw new PrintWhenExpressionError(`Caractere não permitido: "${char}".`);
  }

  tokens.push({ type: "eof" });
  return tokens;
}

class PrintWhenExpressionParser {
  private position = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly context: PrintWhenExpressionContext
  ) {}

  parse(): unknown {
    const value = this.parseOr();
    if (this.current().type !== "eof") {
      throw new PrintWhenExpressionError("Expressão possui conteúdo inesperado.");
    }
    return value;
  }

  private parseOr(): unknown {
    let left = this.parseAnd();
    while (this.matchOperator("||")) {
      const right = this.parseAnd();
      left = toBoolean(left) || toBoolean(right);
    }
    return left;
  }

  private parseAnd(): unknown {
    let left = this.parseEquality();
    while (this.matchOperator("&&")) {
      const right = this.parseEquality();
      left = toBoolean(left) && toBoolean(right);
    }
    return left;
  }

  private parseEquality(): unknown {
    let left = this.parseComparison();
    while (true) {
      if (this.matchOperator("==")) {
        left = valuesEqual(left, this.parseComparison());
        continue;
      }
      if (this.matchOperator("!=")) {
        left = !valuesEqual(left, this.parseComparison());
        continue;
      }
      return left;
    }
  }

  private parseComparison(): unknown {
    let left = this.parseUnary();
    while (true) {
      if (this.matchOperator(">")) {
        left = compareValues(left, this.parseUnary()) > 0;
        continue;
      }
      if (this.matchOperator(">=")) {
        left = compareValues(left, this.parseUnary()) >= 0;
        continue;
      }
      if (this.matchOperator("<")) {
        left = compareValues(left, this.parseUnary()) < 0;
        continue;
      }
      if (this.matchOperator("<=")) {
        left = compareValues(left, this.parseUnary()) <= 0;
        continue;
      }
      return left;
    }
  }

  private parseUnary(): unknown {
    if (this.matchOperator("!")) {
      return !toBoolean(this.parseUnary());
    }
    return this.parsePrimary();
  }

  private parsePrimary(): unknown {
    const token = this.current();
    this.position += 1;

    if (token.type === "reference") {
      return this.resolveReference(token.scope, token.name);
    }
    if (token.type === "string" || token.type === "number" || token.type === "boolean" || token.type === "null") {
      return token.value;
    }
    if (token.type === "leftParen") {
      const value = this.parseOr();
      if (this.current().type !== "rightParen") {
        throw new PrintWhenExpressionError("Parênteses sem fechamento.");
      }
      this.position += 1;
      return value;
    }

    throw new PrintWhenExpressionError("Expressão incompleta.");
  }

  private current(): Token {
    return this.tokens[this.position] ?? { type: "eof" };
  }

  private matchOperator(operator: PrintWhenOperator): boolean {
    const token = this.current();
    if (token.type !== "operator" || token.value !== operator) {
      return false;
    }
    this.position += 1;
    return true;
  }

  private resolveReference(scope: PrintWhenScope, name: string): unknown {
    const source =
      scope === "F" ? this.context.fields :
      scope === "P" ? this.context.parameters :
      this.context.variables;

    if (source && Object.prototype.hasOwnProperty.call(source, name)) {
      return source[name] ?? null;
    }

    return null;
  }
}

function valuesEqual(left: unknown, right: unknown): boolean {
  const normalizedLeft = normalizeNullish(left);
  const normalizedRight = normalizeNullish(right);

  if (normalizedLeft === null || normalizedRight === null) {
    return normalizedLeft === normalizedRight;
  }

  const leftNumber = toFiniteNumber(normalizedLeft);
  const rightNumber = toFiniteNumber(normalizedRight);
  if (leftNumber !== null && rightNumber !== null) {
    return leftNumber === rightNumber;
  }

  if (typeof normalizedLeft === "boolean" || typeof normalizedRight === "boolean") {
    return toBoolean(normalizedLeft) === toBoolean(normalizedRight);
  }

  return String(normalizedLeft) === String(normalizedRight);
}

function compareValues(left: unknown, right: unknown): number {
  const normalizedLeft = normalizeNullish(left);
  const normalizedRight = normalizeNullish(right);

  if (normalizedLeft === null || normalizedRight === null) {
    return normalizedLeft === normalizedRight ? 0 : normalizedLeft === null ? -1 : 1;
  }

  const leftNumber = toFiniteNumber(normalizedLeft);
  const rightNumber = toFiniteNumber(normalizedRight);
  if (leftNumber !== null && rightNumber !== null) {
    return leftNumber - rightNumber;
  }

  const leftDate = normalizedLeft instanceof Date ? normalizedLeft.getTime() : Date.parse(String(normalizedLeft));
  const rightDate = normalizedRight instanceof Date ? normalizedRight.getTime() : Date.parse(String(normalizedRight));
  if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
    return leftDate - rightDate;
  }

  return String(normalizedLeft).localeCompare(String(normalizedRight));
}

function normalizeNullish(value: unknown): unknown {
  return value === undefined ? null : value;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) ? numberValue : null;
  }
  return null;
}

function toBoolean(value: unknown): boolean {
  const normalized = normalizeNullish(value);
  if (normalized === null) return false;
  if (typeof normalized === "boolean") return normalized;
  if (typeof normalized === "number") return normalized !== 0;
  if (typeof normalized === "string") return normalized.length > 0 && normalized.toLowerCase() !== "false";
  return true;
}
