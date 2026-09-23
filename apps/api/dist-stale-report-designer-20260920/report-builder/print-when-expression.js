"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validatePrintWhenExpression = validatePrintWhenExpression;
exports.evaluatePrintWhenExpression = evaluatePrintWhenExpression;
const common_1 = require("@nestjs/common");
function validatePrintWhenExpression(expression) {
    if (!expression?.trim())
        return;
    try {
        new ExpressionParser(tokenize(expression), {}).parse();
    }
    catch (error) {
        throw new common_1.BadRequestException(error instanceof Error
            ? error.message
            : "Print When Expression inválida.");
    }
}
function evaluatePrintWhenExpression(expression, context) {
    if (!expression?.trim())
        return true;
    return Boolean(new ExpressionParser(tokenize(expression), context).parse());
}
function tokenize(input) {
    const result = [];
    for (let i = 0; i < input.length;) {
        if (/\s/.test(input[i])) {
            i++;
            continue;
        }
        const ref = /^\$([FPV])\{([^}]+)\}/.exec(input.slice(i));
        if (ref) {
            result.push({
                kind: "ref",
                scope: ref[1],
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
            if (input[i++] !== q)
                throw new Error("String sem fechamento.");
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
        throw new Error(`Token não permitido próximo de "${input.slice(i, i + 12)}".`);
    }
    return [...result, { kind: "eof" }];
}
class ExpressionParser {
    constructor(tokens, context) {
        this.tokens = tokens;
        this.context = context;
        this.index = 0;
    }
    parse() {
        const value = this.or();
        if (this.current().kind !== "eof")
            throw new Error("Conteúdo inesperado na expressão.");
        return value;
    }
    or() {
        let value = this.and();
        while (this.op("||"))
            value = Boolean(value) || Boolean(this.and());
        return value;
    }
    and() {
        let value = this.equality();
        while (this.op("&&"))
            value = Boolean(value) && Boolean(this.equality());
        return value;
    }
    equality() {
        let value = this.comparison();
        while (true) {
            if (this.op("=="))
                value = compare(value, this.comparison()) === 0;
            else if (this.op("!="))
                value = compare(value, this.comparison()) !== 0;
            else
                return value;
        }
    }
    comparison() {
        let value = this.unary();
        while (true) {
            if (this.op(">"))
                value = compare(value, this.unary()) > 0;
            else if (this.op(">="))
                value = compare(value, this.unary()) >= 0;
            else if (this.op("<"))
                value = compare(value, this.unary()) < 0;
            else if (this.op("<="))
                value = compare(value, this.unary()) <= 0;
            else
                return value;
        }
    }
    unary() {
        return this.op("!") ? !Boolean(this.unary()) : this.primary();
    }
    primary() {
        const token = this.current();
        this.index++;
        if (token.kind === "value")
            return token.value;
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
    current() {
        return this.tokens[this.index] ?? { kind: "eof" };
    }
    op(value) {
        const token = this.current();
        if (token.kind !== "op" || token.value !== value)
            return false;
        this.index++;
        return true;
    }
}
function compare(a, b) {
    if (a == null || b == null)
        return a === b ? 0 : a == null ? -1 : 1;
    const an = Number(a), bn = Number(b);
    if (Number.isFinite(an) && Number.isFinite(bn))
        return an - bn;
    return String(a).localeCompare(String(b));
}
//# sourceMappingURL=print-when-expression.js.map