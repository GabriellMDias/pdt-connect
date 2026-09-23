import { BadRequestException } from "@nestjs/common";
import type { CompiledReportSql } from "./report-sql.service";

export type ReportQueryBlocks = {
  fields: string[];
  offset: number;
  limit: number;
  sort?: { field: string; direction: "asc" | "desc" };
  stableSort?: { field: string; direction: "asc" | "desc" };
  filters?: Array<{
    field: string;
    operator: "eq" | "contains" | "gte" | "lte" | "isNull" | "in" | "notIn";
    value?: unknown;
    values?: unknown[];
  }>;
  count: boolean;
  aggregates?: Array<{
    field: string;
    operation: "count" | "sum" | "avg" | "min" | "max";
  }>;
};

/** Wrap already-validated SQL; only metadata identifiers and fixed operators enter SQL text. */
export function compileReportBlock(
  compiled: CompiledReportSql,
  options: ReportQueryBlocks,
) {
  const fail = (message: string): never => {
    throw new BadRequestException(message);
  };
  if (
    !Number.isInteger(options.offset) ||
    options.offset < 0 ||
    options.offset > 10000000 ||
    !Number.isInteger(options.limit) ||
    options.limit < 1 ||
    options.limit > 500
  )
    return fail("Limites do bloco inválidos.");
  return compileTableQuery(compiled, options);
}

/** Export uses the same filters/sorting, with an independently bounded row ceiling. */
export function compileReportExport(
  compiled: CompiledReportSql,
  options: Omit<ReportQueryBlocks, "offset" | "limit" | "count" | "aggregates">,
  maxRows: number,
) {
  if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > 1048575)
    throw new BadRequestException("Limite de exportação inválido.");
  return compileTableQuery(compiled, {
    ...options,
    offset: 0,
    limit: maxRows,
    count: false,
  });
}

export type ReportDistinctQuery = Pick<
  ReportQueryBlocks,
  "fields" | "filters" | "offset" | "limit"
> & {
  field: string;
  search?: string;
};

export function compileReportDistinct(
  compiled: CompiledReportSql,
  options: ReportDistinctQuery,
) {
  if (
    typeof options.search !== "undefined" &&
    (typeof options.search !== "string" || options.search.length > 200)
  )
    throw new BadRequestException("Pesquisa inválida.");
  if (options.limit > 100)
    throw new BadRequestException("Limite de valores distintos inválido.");
  if (!options.fields.includes(options.field) || options.field.includes("\0"))
    throw new BadRequestException("Field de consulta não permitido.");
  // Validate even the target-column filter before excluding it from facets.
  compileReportBlock(compiled, { ...options, count: false });
  const query = compileReportBlock(compiled, {
    ...options,
    count: false,
    sort: { field: options.field, direction: "asc" },
    filters: [
      ...(options.filters ?? []).filter(
        (filter) => filter.field !== options.field,
      ),
      ...(options.search
        ? [
            {
              field: options.field,
              operator: "contains" as const,
              value: options.search,
            },
          ]
        : []),
    ],
  });
  const column = `dashboard_rows."${options.field.replaceAll('"', '""')}"`;
  return {
    text: query.text.replace(
      "SELECT dashboard_rows.*",
      `SELECT DISTINCT ${column} AS "value"`,
    ),
    values: query.values,
  };
}

function compileTableQuery(
  compiled: CompiledReportSql,
  options: ReportQueryBlocks,
) {
  const fail = (message: string): never => {
    throw new BadRequestException(message);
  };
  const allowed = new Set(options.fields);
  if (allowed.size !== options.fields.length)
    return fail("Fields duplicados; use aliases únicos na SQL.");
  const identifier = (field: string) => {
    if (!allowed.has(field) || field.includes("\0"))
      return fail("Field de consulta não permitido.");
    return `dashboard_rows."${field.replaceAll('"', '""')}"`;
  };
  const values = [...compiled.values];
  const bind = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  if ((options.filters?.length ?? 0) > 20) return fail("Muitos filtros.");
  const predicates = (options.filters ?? []).map((filter) => {
    const column = identifier(filter.field);
    if (filter.operator === "isNull") return `${column} IS NULL`;
    if (filter.operator === "in" || filter.operator === "notIn") {
      if (!Array.isArray(filter.values) || filter.values.length > 1000)
        return fail("Seleção de filtro inválida (máximo 1000 valores).");
      for (const value of filter.values) {
        if (
          value !== null &&
          !["string", "number", "boolean"].includes(typeof value)
        )
          return fail("O filtro exige valores simples.");
        if (
          (typeof value === "string" && value.length > 2000) ||
          (typeof value === "number" && !Number.isFinite(value))
        )
          return fail("Valor de filtro inválido.");
      }
      const excluded = filter.operator === "notIn";
      const hasNull = filter.values.includes(null);
      const nonNull = [
        ...new Set(filter.values.filter((value) => value !== null)),
      ];
      if (!nonNull.length)
        return hasNull
          ? `${column} IS ${excluded ? "NOT " : ""}NULL`
          : excluded
            ? "TRUE"
            : "FALSE";
      const membership = `${column} ${excluded ? "NOT IN" : "IN"} (${nonNull.map(bind).join(", ")})`;
      // Treat NULL as a selectable distinct value, including the complement (all except).
      return excluded
        ? `(${membership} ${hasNull ? "AND" : "OR"} ${column} IS ${hasNull ? "NOT " : ""}NULL)`
        : hasNull
          ? `(${membership} OR ${column} IS NULL)`
          : membership;
    }
    if (
      filter.value !== null &&
      !["string", "number", "boolean"].includes(typeof filter.value)
    )
      return fail("O filtro exige um valor simples.");
    if (
      (typeof filter.value === "string" && filter.value.length > 2000) ||
      (typeof filter.value === "number" && !Number.isFinite(filter.value))
    )
      return fail("Valor de filtro inválido.");
    if (filter.operator === "eq" && filter.value === null)
      return `${column} IS NULL`;
    if (filter.operator === "contains") {
      if (typeof filter.value !== "string")
        return fail("Filtro contém exige texto.");
      const literal = filter.value.replace(/[\\%_]/g, (c) => `\\${c}`);
      return `${column}::text ILIKE ${bind(`%${literal}%`)} ESCAPE E'\\\\'`;
    }
    const operation = new Map([
      ["eq", "="],
      ["gte", ">="],
      ["lte", "<="],
    ]).get(filter.operator);
    if (!operation) return fail("Operador de filtro inválido.");
    return `${column} ${operation} ${bind(filter.value)}`;
  });
  const from = `FROM (\n${compiled.text}\n) AS dashboard_rows${predicates.length ? ` WHERE ${predicates.join(" AND ")}` : ""}`;
  const orders = [options.sort, options.stableSort]
    .filter(
      (s, index, all) =>
        s && all.findIndex((v) => v?.field === s.field) === index,
    )
    .map((s) => {
      if (!s || !["asc", "desc"].includes(s.direction))
        return fail("Ordenação inválida.");
      return `${identifier(s.field)} ${s.direction.toUpperCase()} NULLS LAST`;
    });
  const statsValues = [...values];
  const statsColumns: string[] = options.count
    ? ['COUNT(*)::text AS "total"']
    : [];
  const aggregates = options.aggregates ?? [];
  if (aggregates.length > 100) return fail("Muitas agregações.");
  aggregates.forEach((a, index) => {
    if (!["count", "sum", "avg", "min", "max"].includes(a.operation))
      return fail("Agregação inválida.");
    statsColumns.push(
      `${a.operation.toUpperCase()}(${identifier(a.field)}) AS "aggregate_${index}"`,
    );
  });
  return {
    text: `SELECT dashboard_rows.* ${from}${orders.length ? ` ORDER BY ${orders.join(", ")}` : ""} LIMIT ${bind(options.limit + 1)} OFFSET ${bind(options.offset)}`,
    values,
    stats: statsColumns.length
      ? {
          text: `SELECT ${statsColumns.join(", ")} ${from}`,
          values: statsValues,
        }
      : undefined,
  };
}
