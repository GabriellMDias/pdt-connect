import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ReportDataSourceRegistry } from "src/report-data-sources/report-data-source.registry";
import { DataDictionarySource } from "@prisma/client";
import { QueryParameterDto } from "./dto/report-builder.dto";
import type { ReportParameterDefinition } from "./report-layout.types";
import {
  compileReportBlock,
  compileReportDistinct,
  compileReportExport,
  ReportDistinctQuery,
  ReportQueryBlocks,
} from "./report-sql-blocks";

const forbidden =
  /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|call|do|vacuum|analyze|merge)\b/i;
const dangerousFunction =
  /\b(pg_read_file|pg_read_binary_file|pg_ls_dir|pg_ls_logdir|pg_ls_waldir|pg_ls_archive_statusdir|pg_stat_file|pg_file_write|pg_file_rename|pg_file_unlink|lo_import|lo_export|dblink(?:_[a-z0-9_]+)?|pg_terminate_backend|pg_cancel_backend|pg_sleep|pg_advisory_lock(?:_shared)?|pg_try_advisory_lock(?:_shared)?|set_config)\s*\(/i;

export type CompiledReportSql = {
  text: string;
  values: unknown[];
  parameterNames: string[];
};

@Injectable()
export class ReportSqlService {
  constructor(
    private readonly sources: ReportDataSourceRegistry,
    private readonly config: ConfigService,
  ) {}

  validate(sql: string) {
    const normalized = normalizeSql(sql);
    return {
      ok: true as const,
      sqlText: normalized,
      parameterNames: extractParameters(normalized),
    };
  }

  parameterNames(
    sql: string,
    definitions: Array<QueryParameterDto | ReportParameterDefinition>,
  ): string[] {
    const byName = new Map(definitions.map((item) => [item.name, item]));
    return [
      ...new Set(
        this.validate(sql).parameterNames.map((name) => {
          const direct = byName.get(name);
          if (direct?.type === "dateRange")
            throw new BadRequestException(
              `Use :${name}_start e :${name}_end para o período ${name}.`,
            );
          if (direct) return name;
          const match = /^(.*)_(start|end)$/.exec(name);
          const definition = match ? byName.get(match[1]) : undefined;
          if (definition?.type === "dateRange") return definition.name;
          throw new BadRequestException(
            `O parâmetro :${name} não está cadastrado.`,
          );
        }),
      ),
    ];
  }

  compile(sql: string, definitions: QueryParameterDto[]): CompiledReportSql {
    return this.compileValues(
      sql,
      definitions,
      Object.fromEntries(
        definitions.map((definition) => [
          definition.name,
          definition.sampleValue ?? definition.defaultValue,
        ]),
      ),
    );
  }

  compileValues(
    sql: string,
    definitions: Array<QueryParameterDto | ReportParameterDefinition>,
    inputs: Record<string, unknown>,
  ): CompiledReportSql {
    const normalized = normalizeSql(sql);
    const byName = new Map(definitions.map((item) => [item.name, item]));
    const values: unknown[] = [];
    const dependencies = new Set<string>();
    const positions = new Map<string, number>();
    const text = transformSql(normalized, (name) => {
      let definition = byName.get(name);
      let inputName = name;
      let raw = inputs[name];
      let valueType = definition?.type;
      if (definition?.type === "dateRange")
        throw new BadRequestException(
          `Use :${name}_start e :${name}_end para o período ${name}.`,
        );
      if (!definition) {
        const match = /^(.*)_(start|end)$/.exec(name);
        const rangeDefinition = match ? byName.get(match[1]) : undefined;
        if (rangeDefinition?.type === "dateRange" && match) {
          definition = rangeDefinition;
          inputName = rangeDefinition.name;
          valueType = "date";
          const range = inputs[inputName];
          raw =
            range === null && definition.required === false
              ? null
              : range && typeof range === "object" && !Array.isArray(range)
                ? (range as Record<string, unknown>)[match[2]]
                : undefined;
        }
      }
      if (!definition)
        throw new BadRequestException(
          `O parâmetro :${name} não está cadastrado.`,
        );
      let position = positions.get(name);
      if (!position) {
        if (
          raw === undefined ||
          raw === "" ||
          (raw === null && definition.required !== false) ||
          (Array.isArray(raw) &&
            raw.length === 0 &&
            definition.required !== false)
        ) {
          throw new BadRequestException(
            `Informe valor de teste para o parâmetro ${name}.`,
          );
        }
        values.push(
          convertParameterValue(name, valueType ?? definition.type, raw),
        );
        dependencies.add(inputName);
        position = values.length;
        positions.set(name, position);
      }
      return `$${position}`;
    });
    return { text, values, parameterNames: [...dependencies] };
  }

  async executeValues(
    source: DataDictionarySource,
    sql: string,
    definitions: ReportParameterDefinition[],
    values: Record<string, unknown>,
    limit: number,
    timeoutMs?: number,
  ) {
    const compiled = this.compileValues(sql, definitions, values);
    const timeout =
      timeoutMs ??
      this.config.get<number>("REPORT_EXECUTION_QUERY_TIMEOUT_MS") ??
      this.config.get<number>("REPORT_DESIGNER_QUERY_TIMEOUT_MS") ??
      10_000;
    return this.sources
      .get(source)
      .executeReadOnly(compiled.text, compiled.values, limit, timeout);
  }

  async executeDistinctValues(
    source: DataDictionarySource,
    sql: string,
    definitions: ReportParameterDefinition[],
    values: Record<string, unknown>,
    options: ReportDistinctQuery,
  ) {
    const query = compileReportDistinct(
      this.compileValues(sql, definitions, values),
      options,
    );
    const result = await this.sources
      .get(source)
      .executeReadOnly(query.text, query.values, options.limit + 1, 10000);
    return {
      values: result.rows.slice(0, options.limit).map((row) => row.value),
      hasMore: result.rows.length > options.limit,
    };
  }

  async consumeExportValues(
    source: DataDictionarySource,
    sql: string,
    definitions: ReportParameterDefinition[],
    values: Record<string, unknown>,
    options: Omit<
      ReportQueryBlocks,
      "offset" | "limit" | "count" | "aggregates"
    >,
    consume: (
      batch: import("src/report-data-sources/report-data-source.types").ReadOnlyQueryResult,
    ) => Promise<void>,
    signal?: AbortSignal,
  ) {
    const query = compileReportExport(
      this.compileValues(sql, definitions, values),
      options,
      1048575,
    );
    await this.sources
      .get(source)
      .consumeReadOnly(query.text, query.values, consume, signal);
  }

  async executeExportValues(
    source: DataDictionarySource,
    sql: string,
    definitions: ReportParameterDefinition[],
    values: Record<string, unknown>,
    options: Omit<
      ReportQueryBlocks,
      "offset" | "limit" | "count" | "aggregates"
    >,
    maxRows: number,
  ) {
    const query = compileReportExport(
      this.compileValues(sql, definitions, values),
      options,
      maxRows,
    );
    const result = await this.sources
      .get(source)
      .executeReadOnly(
        query.text,
        query.values,
        maxRows + 1,
        30000,
        maxRows + 1,
      );
    if (result.rows.length > maxRows)
      throw new BadRequestException(
        `A exportação excede ${maxRows} linhas. Restrinja os filtros e tente novamente.`,
      );
    return result;
  }

  async executeBlockValues(
    source: DataDictionarySource,
    sql: string,
    definitions: ReportParameterDefinition[],
    values: Record<string, unknown>,
    options: ReportQueryBlocks,
  ) {
    const query = compileReportBlock(
      this.compileValues(sql, definitions, values),
      options,
    );
    const adapter = this.sources.get(source);
    const timeout = Math.min(
      Number(
        this.config.get<number>("REPORT_EXECUTION_QUERY_TIMEOUT_MS") ?? 10000,
      ),
      30000,
    );
    const result = await adapter.executeReadOnly(
      query.text,
      query.values,
      options.limit + 1,
      timeout,
    );
    const stats = query.stats
      ? await adapter.executeReadOnly(
          query.stats.text,
          query.stats.values,
          1,
          timeout,
        )
      : undefined;
    const rawTotal = stats?.rows[0]?.total;
    const total = rawTotal === undefined ? undefined : Number(rawTotal);
    if (total !== undefined && !Number.isSafeInteger(total))
      throw new BadRequestException(
        "Quantidade de registros excede o limite suportado.",
      );
    return {
      rows: result.rows.slice(0, options.limit),
      fields: result.fields,
      hasMore: result.rows.length > options.limit,
      total,
      aggregates: options.aggregates?.length
        ? Object.fromEntries(
            options.aggregates.map((a, index) => [
              a.field,
              stats?.rows[0]?.[`aggregate_${index}`] ?? null,
            ]),
          )
        : undefined,
    };
  }

  async execute(
    source: DataDictionarySource,
    sql: string,
    parameters: QueryParameterDto[],
    limit = 20,
  ) {
    const compiled = this.compile(sql, parameters);
    const timeout =
      this.config.get<number>("REPORT_DESIGNER_QUERY_TIMEOUT_MS") ?? 10_000;
    const sampleMaxRows = Math.min(
      Math.max(
        Math.trunc(this.config.get<number>("REPORT_SAMPLE_MAX_ROWS") ?? 100),
        1,
      ),
      50_000,
    );
    const safeLimit = limit === 0 ? 0 : Math.min(limit, sampleMaxRows);
    return this.sources
      .get(source)
      .executeReadOnly(compiled.text, compiled.values, safeLimit, timeout);
  }
}

export function normalizeSql(input: string): string {
  if (!input?.trim())
    throw new BadRequestException("Informe a SQL do relatório.");
  const sql = input.trim();
  const semicolons = positionsOutsideSyntax(sql, ";");
  let normalized = sql;
  if (semicolons.length) {
    const last = sql.trimEnd().length - 1;
    if (semicolons.length !== 1 || semicolons[0] !== last) {
      throw new BadRequestException("Apenas uma instrução SQL é permitida.");
    }
    normalized = sql.slice(0, last).trimEnd();
  }
  const masked = maskSyntax(normalized);
  const functionScan = maskSyntax(normalized, true);
  if (
    !/^\s*(?:--[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*(select|with)\b/i.test(
      normalized,
    )
  ) {
    throw new BadRequestException("A SQL deve iniciar com SELECT ou WITH.");
  }
  if (forbidden.test(masked))
    throw new BadRequestException("A SQL contém comando não permitido.");
  if (dangerousFunction.test(functionScan))
    throw new BadRequestException("A SQL contém função não permitida.");
  return normalized;
}

export function extractParameters(sql: string): string[] {
  const names: string[] = [];
  transformSql(sql, (name) => {
    if (!names.includes(name)) names.push(name);
    return `:${name}`;
  });
  return names;
}

function transformSql(sql: string, replace: (name: string) => string): string {
  let out = "";
  for (let i = 0; i < sql.length; ) {
    const end = syntaxEnd(sql, i);
    if (end !== i) {
      out += sql.slice(i, end);
      i = end;
      continue;
    }
    if (
      sql[i] === ":" &&
      sql[i - 1] !== ":" &&
      sql[i + 1] !== ":" &&
      /[A-Za-z_]/.test(sql[i + 1] ?? "")
    ) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i + 1))!;
      out += replace(match[0]);
      i += match[0].length + 1;
      continue;
    }
    out += sql[i++];
  }
  return out;
}

function syntaxEnd(sql: string, start: number): number {
  const c = sql[start],
    n = sql[start + 1];
  if (c === "'") {
    for (let i = start + 1; i < sql.length; i++) {
      if (sql[i] === "'" && sql[i + 1] === "'") i++;
      else if (sql[i] === "'") return i + 1;
    }
    return sql.length;
  }
  if (c === '"') {
    for (let i = start + 1; i < sql.length; i++) {
      if (sql[i] === '"' && sql[i + 1] === '"') i++;
      else if (sql[i] === '"') return i + 1;
    }
    return sql.length;
  }
  if (c === "-" && n === "-") {
    const end = sql.indexOf("\n", start + 2);
    return end < 0 ? sql.length : end + 1;
  }
  if (c === "/" && n === "*") {
    const end = sql.indexOf("*/", start + 2);
    return end < 0 ? sql.length : end + 2;
  }
  if (c === "$") {
    const m = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(start));
    if (m) {
      const end = sql.indexOf(m[0], start + m[0].length);
      return end < 0 ? sql.length : end + m[0].length;
    }
  }
  return start;
}

function maskSyntax(sql: string, preserveQuotedIdentifiers = false): string {
  let out = "";
  for (let i = 0; i < sql.length; ) {
    const end = syntaxEnd(sql, i);
    if (end !== i) {
      if (preserveQuotedIdentifiers && sql[i] === '"') {
        out += sql.slice(i + 1, Math.max(i + 1, end - 1)).replaceAll('""', '"');
      } else out += " ".repeat(end - i);
      i = end;
    } else out += sql[i++];
  }
  return out;
}

function positionsOutsideSyntax(sql: string, char: string): number[] {
  const result: number[] = [];
  for (let i = 0; i < sql.length; ) {
    const end = syntaxEnd(sql, i);
    if (end !== i) i = end;
    else {
      if (sql[i] === char) result.push(i);
      i++;
    }
  }
  return result;
}

export function convertParameterValue(
  name: string,
  type: string,
  value: unknown,
): unknown {
  const invalid = () => {
    throw new BadRequestException(
      `Valor incompatível com o tipo ${type} do parâmetro ${name}.`,
    );
  };
  if (value === null) return null;
  if (type === "integer") {
    const n = Number(value);
    if (!Number.isInteger(n)) return invalid();
    return n;
  }
  if (type === "decimal" || type === "number") {
    const n = Number(String(value).replace(",", "."));
    if (!Number.isFinite(n)) return invalid();
    return n;
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return value;
    if (["true", "1"].includes(String(value).toLowerCase())) return true;
    if (["false", "0"].includes(String(value).toLowerCase())) return false;
    return invalid();
  }
  if (type === "multiSelect") {
    const values = (Array.isArray(value) ? value : String(value).split(","))
      .map((item) => (typeof item === "string" ? item.trim() : item))
      .filter((item) => item !== "");
    return values;
  }
  if (
    type === "uuid" &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(value),
    )
  )
    return invalid();
  if (type === "date") {
    const text = String(value);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const date = match
      ? new Date(
          Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
        )
      : null;
    if (
      !match ||
      !date ||
      date.getUTCFullYear() !== Number(match[1]) ||
      date.getUTCMonth() !== Number(match[2]) - 1 ||
      date.getUTCDate() !== Number(match[3])
    )
      return invalid();
    return text;
  }
  if (type === "dateRange") {
    const range =
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    if (!range) return invalid();
    const start = convertParameterValue(`${name}_start`, "date", range.start);
    const end = convertParameterValue(`${name}_end`, "date", range.end);
    if (String(start) > String(end)) return invalid();
    return { start, end };
  }
  if (type === "datetime") {
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return invalid();
    return date.toISOString();
  }
  if (type === "time") {
    const text = String(value);
    if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(text)) return invalid();
    return text;
  }
  return String(value);
}
