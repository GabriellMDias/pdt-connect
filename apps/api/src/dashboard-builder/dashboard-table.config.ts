import { BadRequestException } from "@nestjs/common";
import type { ReportFieldDefinition } from "src/report-builder/report-layout.types";

export type DashboardTableColumn = {
  field: string;
  label: string;
  visible: boolean;
  order: number;
  width: number;
  alignment: "left" | "center" | "right";
  format: "" | "currency" | "percent";
  sortable: boolean;
  aggregate?: "count" | "sum" | "avg" | "min" | "max";
  sticky?: boolean;
};
export type DashboardTableConfig = {
  mode: "PAGINATED" | "CONTINUOUS";
  pageSize: number;
  pageSizeOptions: number[];
  chunkSize: number;
  overscan: number;
  preloadThreshold: number;
  maxCachedChunks: number;
  rowHeight: number;
  stableSortField?: string;
  sortDirection: "asc" | "desc";
  columns: DashboardTableColumn[];
};

/** Metadata is persisted, so validate it again at the execution boundary. */
export function dashboardTableConfig(
  input: unknown,
  fields: ReportFieldDefinition[],
  requireStableOrder = false,
): DashboardTableConfig {
  const invalid = (message: string): never => {
    throw new BadRequestException(`Configuração da tabela: ${message}`);
  };
  if (input != null && (typeof input !== "object" || Array.isArray(input)))
    return invalid("objeto inválido.");
  const value = (input ?? {}) as Partial<DashboardTableConfig>;
  const bounded = (
    key: keyof DashboardTableConfig,
    fallback: number,
    min: number,
    max: number,
  ) => {
    const n = value[key] ?? fallback;
    if (!Number.isInteger(n) || Number(n) < min || Number(n) > max)
      return invalid(`${key} deve ser inteiro entre ${min} e ${max}.`);
    return Number(n);
  };
  const mode = value.mode ?? "PAGINATED";
  if (!["PAGINATED", "CONTINUOUS"].includes(mode))
    return invalid("modo inválido.");
  const pageSizeOptions = value.pageSizeOptions ?? [20, 50, 100];
  if (
    !Array.isArray(pageSizeOptions) ||
    !pageSizeOptions.length ||
    pageSizeOptions.length > 10 ||
    pageSizeOptions.some((n) => !Number.isInteger(n) || n < 1 || n > 500)
  )
    return invalid("opções de página inválidas.");
  const pageSize = bounded("pageSize", 20, 1, 500);
  if (!pageSizeOptions.includes(pageSize))
    return invalid("tamanho da página não consta nas opções.");
  const fieldNames = new Set(fields.map((field) => field.name));
  const stableSortField = value.stableSortField || undefined;
  if (stableSortField && !fieldNames.has(stableSortField))
    return invalid("campo de ordenação não encontrado.");
  if (requireStableOrder && mode === "CONTINUOUS" && !stableSortField)
    return invalid("selecione um campo único e estável para rolagem contínua.");
  const sortDirection = value.sortDirection ?? "asc";
  if (!["asc", "desc"].includes(sortDirection))
    return invalid("direção inválida.");
  const columns: DashboardTableColumn[] =
    value.columns ??
    fields.map((f, order) => ({
      field: f.name,
      label: f.label ?? f.name,
      visible: f.visible !== false,
      order,
      width: 160,
      alignment: "left" as const,
      format: (f.format ?? "") as DashboardTableColumn["format"],
      sortable: true,
    }));
  if (!Array.isArray(columns) || columns.length > 100)
    return invalid("colunas inválidas.");
  const seen = new Set<string>();
  for (const c of columns) {
    if (!c || !fieldNames.has(c.field) || seen.has(c.field))
      return invalid("coluna inválida ou duplicada.");
    seen.add(c.field);
    if (
      typeof c.label !== "string" ||
      c.label.length > 200 ||
      typeof c.visible !== "boolean" ||
      typeof c.sortable !== "boolean" ||
      !Number.isInteger(c.order) ||
      c.order < 0 ||
      c.order > 100 ||
      !Number.isInteger(c.width) ||
      c.width < 40 ||
      c.width > 2000 ||
      !["left", "center", "right"].includes(c.alignment) ||
      !["", "currency", "percent"].includes(c.format) ||
      (c.sticky !== undefined && typeof c.sticky !== "boolean") ||
      (c.aggregate !== undefined &&
        !["count", "sum", "avg", "min", "max"].includes(c.aggregate))
    )
      return invalid("propriedades da coluna inválidas.");
    const field = fields.find((f) => f.name === c.field)!;
    if (
      c.aggregate &&
      ["sum", "avg"].includes(c.aggregate) &&
      ![20, 21, 23, 700, 701, 1700, 790].includes(field.pgTypeId ?? 0) &&
      !["integer", "decimal", "number", "money", "percent"].includes(
        (field.type ?? "").toLowerCase(),
      )
    )
      return invalid("soma e média exigem coluna numérica.");
  }
  return {
    mode,
    pageSize,
    pageSizeOptions,
    columns,
    stableSortField,
    sortDirection,
    chunkSize: bounded("chunkSize", 100, 50, 500),
    overscan: bounded("overscan", 6, 0, 30),
    preloadThreshold: bounded("preloadThreshold", 20, 0, 100),
    maxCachedChunks: bounded("maxCachedChunks", 8, 8, 20),
    rowHeight: bounded("rowHeight", 40, 28, 100),
  };
}
