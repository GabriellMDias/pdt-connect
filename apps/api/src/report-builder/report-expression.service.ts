import { Injectable } from "@nestjs/common";
import { evaluatePrintWhenExpression } from "./print-when-expression";
import type { ReportFieldDefinition, ReportValue } from "./report-layout.types";

export type ReportExpressionContext = {
  fields: Record<string, unknown>;
  parameters: Record<string, unknown>;
  variables: Record<string, ReportValue>;
  pageNumber: number;
  totalPages: number;
  generatedAt: Date;
};

@Injectable()
export class ReportExpressionService {
  printWhen(
    expression: string | null | undefined,
    context: ReportExpressionContext,
  ) {
    return evaluatePrintWhenExpression(expression, {
      F: context.fields,
      P: context.parameters,
      V: context.variables,
    });
  }

  evaluate(value: unknown, context: ReportExpressionContext): unknown {
    if (typeof value !== "string") return value;
    if (value === "$PAGE_NUMBER") return context.pageNumber;
    if (value === "$TOTAL_PAGES") return context.totalPages;
    if (value === "$NOW") return context.generatedAt;
    const exact = /^\$([FPV])\{([^}]+)\}$/.exec(value.trim());
    if (exact) return this.reference(exact[1], exact[2].trim(), context);
    return value
      .replace(/\$([FPV])\{([^}]+)\}/g, (_all, scope, name) =>
        stringify(this.reference(scope, String(name).trim(), context)),
      )
      .replaceAll("$PAGE_NUMBER", String(context.pageNumber))
      .replaceAll("$TOTAL_PAGES", String(context.totalPages))
      .replaceAll("$NOW", context.generatedAt.toISOString());
  }

  evaluateRichText(value: unknown, context: ReportExpressionContext): string {
    if (typeof value !== "string") return escapeHtml(stringify(value));
    return value
      .replace(/\$([FPV])\{([^}]+)\}/g, (_all, scope, name) =>
        escapeHtml(
          stringify(this.reference(scope, String(name).trim(), context)),
        ),
      )
      .replaceAll("$PAGE_NUMBER", String(context.pageNumber))
      .replaceAll("$TOTAL_PAGES", String(context.totalPages))
      .replaceAll("$NOW", escapeHtml(context.generatedAt.toISOString()));
  }

  format(
    value: unknown,
    format: string | undefined,
    field?: ReportFieldDefinition,
  ): string {
    if (value === null || value === undefined) return "";
    const pattern = (format || field?.format || "").toLowerCase();
    const logicalType = (field?.type || "").toUpperCase();
    if (pattern === "money" || logicalType === "MONEY")
      return numberFormat(value, { style: "currency", currency: "BRL" });
    if (pattern === "percent" || logicalType === "PERCENT")
      return numberFormat(value, {
        style: "percent",
        maximumFractionDigits: 2,
      });
    if (
      pattern === "number" ||
      pattern === "decimal" ||
      ["INTEGER", "DECIMAL"].includes(logicalType)
    )
      return numberFormat(value, {
        maximumFractionDigits:
          pattern === "number" || logicalType === "INTEGER" ? 0 : 6,
      });
    if (pattern === "date" || logicalType === "DATE")
      return dateFormat(value, { dateStyle: "short" });
    if (pattern === "datetime" || logicalType === "DATETIME")
      return dateFormat(value, { dateStyle: "short", timeStyle: "medium" });
    if (pattern === "time" || logicalType === "TIME")
      return dateFormat(`1970-01-01T${String(value)}`, { timeStyle: "medium" });
    return stringify(value);
  }

  private reference(
    scope: string,
    name: string,
    context: ReportExpressionContext,
  ) {
    if (scope === "F") return context.fields[name];
    if (scope === "P") return context.parameters[name];
    return context.variables[name];
  }
}

function numberFormat(value: unknown, options: Intl.NumberFormatOptions) {
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("pt-BR", options).format(number)
    : stringify(value);
}

function dateFormat(value: unknown, options: Intl.DateTimeFormatOptions) {
  const text = String(value);
  const date =
    value instanceof Date
      ? value
      : /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? new Date(`${text}T12:00:00-03:00`)
        : new Date(text);
  return Number.isNaN(date.getTime())
    ? stringify(value)
    : new Intl.DateTimeFormat("pt-BR", {
        ...options,
        timeZone: "America/Sao_Paulo",
      }).format(date);
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stringify).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
