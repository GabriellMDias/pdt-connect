import type { Column } from "../../components/table/SimpleTable";
import type { ReportField } from "../report-builder/types";
import type { Component, DashboardColumn, DashboardTableConfig } from "./api";

export function tableConfig(
  component: Pick<Component, "fields" | "tableConfig">,
): DashboardTableConfig {
  const saved = component.tableConfig;
  const columns = component.fields
    .map((field, index): DashboardColumn => {
      const numeric = ["INTEGER", "DECIMAL", "MONEY", "PERCENT"].includes(
        field.type,
      );
      const column: DashboardColumn = {
        field: field.name,
        label: field.label || field.name,
        visible: field.visible !== false,
        order: index,
        width: 160,
        alignment: ["INTEGER", "DECIMAL", "MONEY", "PERCENT"].includes(
          field.type,
        )
          ? "right"
          : "left",
        format: field.format ?? "",
        sortable: true,
        ...saved?.columns?.find((column) => column.field === field.name),
      };
      if (!numeric) {
        column.format = "";
        if (column.aggregate === "sum" || column.aggregate === "avg")
          column.aggregate = undefined;
      }
      if (
        ["JSON", "BOOLEAN"].includes(field.type) &&
        column.aggregate !== "count"
      )
        column.aggregate = undefined;
      return column;
    })
    .sort((a, b) => a.order - b.order);
  return {
    mode: "PAGINATED",
    pageSize: 20,
    pageSizeOptions: [20, 50, 100],
    chunkSize: 100,
    overscan: 6,
    preloadThreshold: 20,
    maxCachedChunks: 8,
    rowHeight: 40,
    sortDirection: "asc",
    ...saved,
    columns,
  };
}

export function aggregateFormatter(
  field: ReportField,
  column: DashboardColumn,
) {
  const type =
    column.aggregate === "count"
      ? "INTEGER"
      : column.aggregate === "avg" && field.type === "INTEGER"
        ? "DECIMAL"
        : field.type;
  return cellFormatter(
    { ...field, type },
    column.aggregate === "count" ? "" : column.format,
  );
}

// Formatters are built once per column definition, never for each cell render.
export function cellFormatter(
  field: ReportField,
  format = field.format,
): (value: unknown) => string {
  if (["INTEGER", "DECIMAL", "MONEY", "PERCENT"].includes(field.type)) {
    const formatter = new Intl.NumberFormat(
      "pt-BR",
      format === "currency" || (!format && field.type === "MONEY")
        ? { style: "currency", currency: "BRL" }
        : format === "percent" || (!format && field.type === "PERCENT")
          ? { style: "percent", maximumFractionDigits: 2 }
          : { maximumFractionDigits: field.type === "INTEGER" ? 0 : 4 },
    );
    return (value) =>
      value == null
        ? ""
        : Number.isFinite(Number(value))
          ? formatter.format(Number(value))
          : String(value);
  }
  if (field.type === "DATE" || field.type === "DATETIME") {
    const formatter = new Intl.DateTimeFormat(
      "pt-BR",
      field.type === "DATE"
        ? { timeZone: "UTC" }
        : { dateStyle: "short", timeStyle: "medium" },
    );
    return (value) => {
      if (value == null) return "";
      const date = new Date(String(value));
      return Number.isNaN(date.getTime())
        ? String(value)
        : formatter.format(date);
    };
  }
  return (value) =>
    value == null
      ? ""
      : field.type === "BOOLEAN"
        ? value
          ? "Sim"
          : "Não"
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
}

export function dashboardColumns(
  fields: ReportField[],
  config: DashboardTableConfig,
): Column<Record<string, unknown>>[] {
  const metadata = new Map(fields.map((field) => [field.name, field]));
  return config.columns
    .filter((column) => column.visible && metadata.has(column.field))
    .map((column) => {
      const format = cellFormatter(metadata.get(column.field)!, column.format);
      return {
        key: column.field,
        field: column.field,
        header: column.label || column.field,
        width: column.width,
        align: column.alignment,
        sortable: column.sortable,
        resizable: true,
        sticky: column.sticky ? ("left" as const) : undefined,
        cell: (row) => format(row[column.field]),
      };
    });
}
