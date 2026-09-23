import { BadRequestException } from "@nestjs/common";

type Token =
  | { kind: "value"; value: unknown }
  | { kind: "ref"; scope: "F" | "P" | "V"; name: string }
  | { kind: "op"; value: string }
  | { kind: "lp" | "rp" | "eof" };

export function validatePrintWhenExpression(expression?: string | null): void {
  if (!expression?.trim()) return;
  try {
    new ExpressionParser(tokenize(expression), {}).parse();
  } catch (error) {
    throw new BadRequestException(
      error instanceof Error
        ? error.message
        : "Print When Expression inválida.",
    );
  }
}

export function evaluatePrintWhenExpression(
  expression: string | null | undefined,
  context: Record<"F" | "P" | "V", Record<string, unknown>>,
): boolean {
  if (!expression?.trim()) return true;
  return Boolean(new ExpressionParser(tokenize(expression), context).parse());
}

function tokenize(input: string): Token[] {
  const result: Token[] = [];
  for (let i = 0; i < input.length; ) {
    if (/\s/.test(input[i])) {
      i++;
      continue;
    }
    const ref = /^\$([FPV])\{([^}]+)\}/.exec(input.slice(i));
    if (ref) {
      result.push({
        kind: "ref",
        scope: ref[1] as "F" | "P" | "V",
        name: ref[2].trim(),
      });
      i += ref[0].length;
      continue;
    }
    if (input[i] === "'" || input[i] === '"') {
      const q = input[i++];
      let value = "";
      while (i < input.length && input[i] !== q) {
        value += input[i] === "\\" ? (input[++i] ?? "") : input[i];
        i++;
      }
      if (input[i++] !== q) throw new Error("String sem fechamento.");
      result.push({ kind: "value", value });
      continue;
    }
    const number = /^-?\d+(?:\.\d+)?/.exec(input.slice(i));
    if (number) {
      result.push({ kind: "value", value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const literal = /^(true|false|null)\b/.exec(input.slice(i));
    if (literal) {
      result.push({
        kind: "value",
        value: literal[1] === "null" ? null : literal[1] === "true",
      });
      i += literal[0].length;
      continue;
    }
    const op = /^(==|!=|>=|<=|&&|\|\||>|<|!)/.exec(input.slice(i));
    if (op) {
      result.push({ kind: "op", value: op[0] });
      i += op[0].length;
      continue;
    }
    if (input[i] === "(") {
      result.push({ kind: "lp" });
      i++;
      continue;
    }
    if (input[i] === ")") {
      result.push({ kind: "rp" });
      i++;
      continue;
    }
    throw new Error(
      `Token não permitido próximo de "${input.slice(i, i + 12)}".`,
    );
  }
  return [...result, { kind: "eof" }];
}

class ExpressionParser {
  private index = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly context: Partial<
      Record<"F" | "P" | "V", Record<string, unknown>>
    >,
  ) {}
  parse() {
    const value = this.or();
    if (this.current().kind !== "eof")
      throw new Error("Conteúdo inesperado na expressão.");
    return value;
  }
  private or(): unknown {
    let value = this.and();
    while (this.op("||")) {
      const right = this.and();
      value = Boolean(value) || Boolean(right);
    }
    return value;
  }
  private and(): unknown {
    let value = this.equality();
    while (this.op("&&")) {
      const right = this.equality();
      value = Boolean(value) && Boolean(right);
    }
    return value;
  }
  private equality(): unknown {
    let value = this.comparison();
    while (true) {
      if (this.op("==")) value = compare(value, this.comparison()) === 0;
      else if (this.op("!=")) value = compare(value, this.comparison()) !== 0;
      else return value;
    }
  }
  private comparison(): unknown {
    let value = this.unary();
    while (true) {
      if (this.op(">")) value = compare(value, this.unary()) > 0;
      else if (this.op(">=")) value = compare(value, this.unary()) >= 0;
      else if (this.op("<")) value = compare(value, this.unary()) < 0;
      else if (this.op("<=")) value = compare(value, this.unary()) <= 0;
      else return value;
    }
  }
  private unary(): unknown {
    return this.op("!") ? !Boolean(this.unary()) : this.primary();
  }
  private primary(): unknown {
    const token = this.current();
    this.index++;
    if (token.kind === "value") return token.value;
    if (token.kind === "ref")
      return this.context[token.scope]?.[token.name] ?? null;
    if (token.kind === "lp") {
      const value = this.or();
      if (this.current().kind !== "rp")
        throw new Error("Parênteses sem fechamento.");
      this.index++;
      return value;
    }
    throw new Error("Expressão incompleta.");
  }
  private current() {
    return this.tokens[this.index] ?? ({ kind: "eof" } as Token);
  }
  private op(value: string) {
    const token = this.current();
    if (token.kind !== "op" || token.value !== value) return false;
    this.index++;
    return true;
  }
}

function compare(a: unknown, b: unknown): number {
  if (a == null || b == null) return a === b ? 0 : a == null ? -1 : 1;
  const an = Number(a),
    bn = Number(b);
  if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
  return String(a).localeCompare(String(b));
}
