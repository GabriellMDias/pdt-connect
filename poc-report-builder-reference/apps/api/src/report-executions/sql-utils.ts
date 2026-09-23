import { BadRequestException } from "@nestjs/common";
import type { FieldDef } from "pg";
import type {
  ReportField,
  ReportFieldType,
  ReportParameterType,
  ReportSqlFieldDefinition
} from "@poc-report-builder/shared";
import {
  extractNamedParameters,
  replaceNamedParameters
} from "@poc-report-builder/shared";

const DANGEROUS_COMMANDS = [
  "INSERT",
  "UPDATE",
  "DELETE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "CREATE",
  "GRANT",
  "REVOKE",
  "COPY",
  "CALL",
  "DO",
  "VACUUM",
  "ANALYZE",
  "MERGE"
] as const;

const DANGEROUS_FUNCTIONS = [
  "PG_READ_FILE",
  "PG_READ_BINARY_FILE",
  "PG_LS_DIR",
  "PG_STAT_FILE",
  "LO_IMPORT",
  "LO_EXPORT",
  "DBLINK_EXEC",
  "PG_TERMINATE_BACKEND",
  "PG_CANCEL_BACKEND",
  "SET_CONFIG"
] as const;

const TYPE_BY_OID: Record<number, { type: ReportFieldType; pgTypeName: string }> = {
  16: { type: "boolean", pgTypeName: "bool" },
  17: { type: "unknown", pgTypeName: "bytea" },
  20: { type: "integer", pgTypeName: "int8" },
  21: { type: "integer", pgTypeName: "int2" },
  23: { type: "integer", pgTypeName: "int4" },
  25: { type: "text", pgTypeName: "text" },
  26: { type: "integer", pgTypeName: "oid" },
  700: { type: "decimal", pgTypeName: "float4" },
  701: { type: "decimal", pgTypeName: "float8" },
  1042: { type: "text", pgTypeName: "bpchar" },
  1043: { type: "text", pgTypeName: "varchar" },
  1082: { type: "date", pgTypeName: "date" },
  1083: { type: "time", pgTypeName: "time" },
  1114: { type: "datetime", pgTypeName: "timestamp" },
  1184: { type: "datetime", pgTypeName: "timestamptz" },
  114: { type: "json", pgTypeName: "json" },
  3802: { type: "json", pgTypeName: "jsonb" },
  2950: { type: "uuid", pgTypeName: "uuid" },
  1700: { type: "decimal", pgTypeName: "numeric" }
};

export interface CompiledSql {
  text: string;
  values: unknown[];
  parameterNames: string[];
}

export interface SqlParameterValue {
  name: string;
  type?: ReportParameterType;
  required?: boolean;
  defaultValue?: unknown;
  sampleValue?: unknown;
}

export function normalizeAuthorSql(sql?: string | null): string {
  if (!sql || sql.trim().length === 0) {
    throw new BadRequestException("Informe a SQL do relatório.");
  }

  const trimmed = stripAllowedTrailingSemicolon(sql.trim());
  const withoutLeadingComments = stripLeadingCommentsAndWhitespace(trimmed);

  if (!/^(select|with)\b/i.test(withoutLeadingComments)) {
    throw new BadRequestException("A SQL deve iniciar com SELECT ou WITH.");
  }

  const validationText = maskCommentsAndLiterals(trimmed);
  for (const command of DANGEROUS_COMMANDS) {
    if (new RegExp(`\\b${command}\\b`, "i").test(validationText)) {
      throw new BadRequestException(`Comando SQL nao permitido: ${command}.`);
    }
  }

  for (const functionName of DANGEROUS_FUNCTIONS) {
    if (new RegExp(`\\b${functionName}\\s*\\(`, "i").test(validationText)) {
      throw new BadRequestException(`Funcao SQL nao permitida: ${functionName}.`);
    }
  }

  return trimmed;
}

export function compileReportSql(sql: string, parameters: Record<string, unknown> = {}): CompiledSql {
  const normalized = normalizeAuthorSql(sql);
  const parameterNames = extractNamedParameters(normalized);

  for (const name of parameterNames) {
    if (!Object.prototype.hasOwnProperty.call(parameters, name)) {
      throw new BadRequestException(`O parâmetro ":${name}" foi usado na SQL, mas nenhum valor foi informado.`);
    }
  }

  return toCompiledSql(replaceNamedParameters(normalized, parameters));
}

export function compileNamedParameterSql(sql: string, parameters: SqlParameterValue[] = []): CompiledSql {
  const normalized = normalizeAuthorSql(sql);
  const definitions = new Map(parameters.map((parameter) => [parameter.name, parameter]));
  const resolvedValues: Record<string, unknown> = {};

  for (const name of extractNamedParameters(normalized)) {
    const definition = definitions.get(name);
    if (!definition) {
      throw new BadRequestException(
        `O parâmetro ":${name}" foi usado na SQL, mas não está cadastrado no relatório.`
      );
    }

    const rawValue = firstPresentValue(definition.sampleValue, definition.defaultValue);
    if (isMissingParameterValue(rawValue)) {
      throw new BadRequestException(
        `Informe um valor de teste para o parâmetro "${name}" antes de validar a SQL.`
      );
    }

    resolvedValues[name] = convertParameterValue(name, definition.type ?? "text", rawValue);
  }

  return toCompiledSql(replaceNamedParameters(normalized, resolvedValues));
}

export function compileReportSqlWithDefinitions(
  sql: string,
  parameters: SqlParameterValue[],
  providedValues: Record<string, unknown> = {}
): CompiledSql {
  const normalized = normalizeAuthorSql(sql);
  const definitions = new Map(parameters.map((parameter) => [parameter.name, parameter]));
  const resolvedValues: Record<string, unknown> = {};

  for (const name of extractNamedParameters(normalized)) {
    const definition = definitions.get(name);
    if (!definition) {
      throw new BadRequestException(
        `O parâmetro ":${name}" foi usado na SQL, mas não está cadastrado no relatório.`
      );
    }

    const providedValue = Object.prototype.hasOwnProperty.call(providedValues, name)
      ? providedValues[name]
      : undefined;
    const rawValue = firstPresentValue(providedValue, definition.defaultValue);

    if (isMissingParameterValue(rawValue)) {
      if (definition.required) {
        throw new BadRequestException(`O parâmetro "${name}" é obrigatório.`);
      }
      resolvedValues[name] = null;
      continue;
    }

    resolvedValues[name] = convertParameterValue(name, definition.type ?? "text", rawValue, "runtime");
  }

  return toCompiledSql(replaceNamedParameters(normalized, resolvedValues));
}

export function convertParameterValue(
  name: string,
  type: ReportParameterType,
  value: unknown,
  context: "test" | "runtime" = "test"
): unknown {
  const fail = () => {
    throw new BadRequestException(
      context === "test"
        ? `O valor de teste do parâmetro "${name}" não é compatível com o tipo ${type}.`
        : `O valor do parâmetro "${name}" não é compatível com o tipo ${type}.`
    );
  };

  if (type === "integer") {
    const converted = typeof value === "number" ? value : Number(String(value).trim());
    if (!Number.isInteger(converted)) fail();
    return converted;
  }

  if (type === "decimal" || type === "number") {
    const converted = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
    if (!Number.isFinite(converted)) fail();
    return converted;
  }

  if (type === "boolean") {
    if (typeof value === "boolean") return value;
    const normalized = String(value).trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
    return fail();
  }

  if (type === "date") {
    const normalized = String(value).trim();
    if (!isValidDate(normalized)) fail();
    return normalized;
  }

  if (type === "datetime") {
    const normalized = String(value).trim();
    if (!normalized || !Number.isFinite(Date.parse(normalized))) fail();
    return normalized;
  }

  if (type === "time") {
    const normalized = String(value).trim();
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:[+-]\d{2}(?::?\d{2})?)?$/.test(normalized)) {
      fail();
    }
    return normalized;
  }

  if (type === "uuid") {
    const normalized = String(value).trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)) {
      fail();
    }
    return normalized;
  }

  if (type === "multiSelect") {
    const values = (Array.isArray(value)
      ? value
      : String(value)
          .split(",")
    )
      .map((item) => (typeof item === "string" ? item.trim() : item))
      .filter((item) => !isMissingParameterValue(item));
    if (values.length === 0) fail();
    return values;
  }

  if (type === "text" || type === "string") {
    return String(value);
  }

  return value;
}

export function wrapSqlForPreview(compiledSql: string, limit: number): string {
  const safeLimit = normalizeSampleLimit(limit);
  return `select * from (${compiledSql}) as report_source limit ${safeLimit}`;
}

export function wrapSqlWithLimit(compiledSql: string, limit: number): string {
  const safeLimit = Math.max(1, Math.trunc(limit));
  return `select * from (${compiledSql}) as report_source limit ${safeLimit}`;
}

export function wrapSqlForFieldDetection(compiledSql: string): string {
  return `select * from (${compiledSql}) as report_source limit 0`;
}

export function normalizeSampleLimit(limit?: number): number {
  if (limit === undefined || Number.isNaN(limit)) {
    return 50;
  }

  return Math.min(Math.max(Math.trunc(limit), 1), 500);
}

export function mapPostgresOidToReportType(pgTypeId: number): ReportFieldType {
  return TYPE_BY_OID[pgTypeId]?.type ?? "unknown";
}

export function mapPostgresOidToTypeName(pgTypeId: number): string {
  return TYPE_BY_OID[pgTypeId]?.pgTypeName ?? `oid:${pgTypeId}`;
}

export function pgFieldsToDiscoveredFields(
  fields: FieldDef[],
  typeNames: Map<number, string> = new Map()
): ReportSqlFieldDefinition[] {
  return fields.map((field) => {
    const pgTypeName = typeNames.get(field.dataTypeID) ?? mapPostgresOidToTypeName(field.dataTypeID);

    return {
      name: field.name,
      label: field.name,
      pgTypeId: field.dataTypeID,
      pgTypeName,
      type: mapPostgresOidToReportType(field.dataTypeID)
    };
  });
}

export function pgFieldsToReportFields(fields: FieldDef[], typeNames: Map<number, string> = new Map()): ReportField[] {
  return pgFieldsToDiscoveredFields(fields, typeNames).map((field) => ({
    name: field.name,
    label: field.label,
    pgTypeId: field.pgTypeId,
    pgTypeName: field.pgTypeName,
    type: field.type,
    databaseType: field.pgTypeName,
    nullable: true
  }));
}

function stripAllowedTrailingSemicolon(sql: string): string {
  const semicolonIndexes = findSemicolonsOutsideSyntax(sql);
  if (semicolonIndexes.length === 0) {
    return sql;
  }

  const lastNonWhitespaceIndex = findLastNonWhitespaceIndex(sql);
  if (semicolonIndexes.length === 1 && semicolonIndexes[0] === lastNonWhitespaceIndex) {
    return sql.slice(0, semicolonIndexes[0]).trimEnd();
  }

  throw new BadRequestException("Apenas uma instrucao SQL e permitida.");
}

function findSemicolonsOutsideSyntax(sql: string): number[] {
  const semicolons: number[] = [];

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];

    if (char === "'") {
      index = consumeSingleQuotedString(sql, index);
      continue;
    }

    if (char === '"') {
      index = consumeDoubleQuotedIdentifier(sql, index);
      continue;
    }

    if (char === "$") {
      const dollarQuote = tryConsumeDollarQuotedString(sql, index);
      if (dollarQuote) {
        index = dollarQuote.end;
        continue;
      }
    }

    if (char === "-" && next === "-") {
      index = consumeLineComment(sql, index);
      continue;
    }

    if (char === "/" && next === "*") {
      index = consumeBlockComment(sql, index);
      continue;
    }

    if (char === ";") {
      semicolons.push(index);
    }
  }

  return semicolons;
}

function stripLeadingCommentsAndWhitespace(sql: string): string {
  let index = 0;

  while (index < sql.length) {
    while (/\s/.test(sql[index] ?? "")) {
      index += 1;
    }

    if (sql[index] === "-" && sql[index + 1] === "-") {
      index = consumeLineComment(sql, index) + 1;
      continue;
    }

    if (sql[index] === "/" && sql[index + 1] === "*") {
      index = consumeBlockComment(sql, index) + 1;
      continue;
    }

    break;
  }

  return sql.slice(index);
}

function maskCommentsAndLiterals(sql: string): string {
  let output = "";

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    const next = sql[index + 1];

    if (char === "'") {
      const end = consumeSingleQuotedString(sql, index);
      output += " ".repeat(end - index + 1);
      index = end;
      continue;
    }

    if (char === '"') {
      const end = consumeDoubleQuotedIdentifier(sql, index);
      output += " ".repeat(end - index + 1);
      index = end;
      continue;
    }

    if (char === "$") {
      const dollarQuote = tryConsumeDollarQuotedString(sql, index);
      if (dollarQuote) {
        output += " ".repeat(dollarQuote.end - index + 1);
        index = dollarQuote.end;
        continue;
      }
    }

    if (char === "-" && next === "-") {
      const end = consumeLineComment(sql, index);
      output += " ".repeat(end - index + 1);
      index = end;
      continue;
    }

    if (char === "/" && next === "*") {
      const end = consumeBlockComment(sql, index);
      output += " ".repeat(end - index + 1);
      index = end;
      continue;
    }

    output += char;
  }

  return output;
}

function consumeSingleQuotedString(sql: string, start: number): number {
  for (let index = start + 1; index < sql.length; index += 1) {
    if (sql[index] === "'" && sql[index + 1] === "'") {
      index += 1;
      continue;
    }

    if (sql[index] === "'") {
      return index;
    }
  }

  return sql.length - 1;
}

function consumeDoubleQuotedIdentifier(sql: string, start: number): number {
  for (let index = start + 1; index < sql.length; index += 1) {
    if (sql[index] === '"' && sql[index + 1] === '"') {
      index += 1;
      continue;
    }

    if (sql[index] === '"') {
      return index;
    }
  }

  return sql.length - 1;
}

function tryConsumeDollarQuotedString(sql: string, start: number): { end: number } | null {
  const match = /^\$[a-zA-Z_][a-zA-Z0-9_]*\$|^\$\$/.exec(sql.slice(start));
  if (!match) {
    return null;
  }

  const tag = match[0];
  const end = sql.indexOf(tag, start + tag.length);
  return { end: end === -1 ? sql.length - 1 : end + tag.length - 1 };
}

function consumeLineComment(sql: string, start: number): number {
  const end = sql.indexOf("\n", start + 2);
  return end === -1 ? sql.length - 1 : end;
}

function consumeBlockComment(sql: string, start: number): number {
  const end = sql.indexOf("*/", start + 2);
  return end === -1 ? sql.length - 1 : end + 1;
}

function findLastNonWhitespaceIndex(sql: string): number {
  for (let index = sql.length - 1; index >= 0; index -= 1) {
    if (!/\s/.test(sql[index])) {
      return index;
    }
  }

  return -1;
}

function firstPresentValue(...values: unknown[]): unknown {
  return values.find((value) => !isMissingParameterValue(value));
}

function isMissingParameterValue(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function toCompiledSql(result: ReturnType<typeof replaceNamedParameters>): CompiledSql {
  return {
    text: result.sql,
    values: result.values,
    parameterNames: result.parameterOrder
  };
}

function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
