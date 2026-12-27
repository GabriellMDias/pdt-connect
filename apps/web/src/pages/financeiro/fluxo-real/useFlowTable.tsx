import { useMemo, useState } from "react";
import ColumnMultiSelectFilter from "../../../components/table/ColumnMultiSelectFilter";
import type { Column, SortState } from "../../../components/table/SimpleTable";

type Value = string | number | null;
export type FlowField<T> = {
  key: string;
  header: string;
  width: number;
  align?: "right";
  value: (row: T) => Value;
  label?: (row: T) => string;
  options?: { value: string; label: string }[];
  cell?: Column<T>["cell"];
};

const collator = new Intl.Collator("pt-BR", {
  numeric: true,
  sensitivity: "base",
});

function compare(a: Value, b: Value) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return typeof a === "number" && typeof b === "number"
    ? a - b
    : collator.compare(String(a), String(b));
}

function display<T>(field: FlowField<T>, row: T) {
  return field.label?.(row) ?? String(field.value(row) ?? "—");
}

// Filter on the original value so date shortcuts and exports use the same ISO dates.
function filterValue(value: Value) {
  return String(value ?? "—");
}

export function useFlowTable<T>(rows: T[], fields: FlowField<T>[]) {
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [sortState, onSortChange] = useState<SortState | null>(null);
  const options = useMemo(
    () =>
      fields.map((field) => {
        if (field.options) return field.options;
        const unique = new Map<string, Value>();
        for (const row of rows)
          unique.set(display(field, row), field.value(row));
        return [...unique]
          .sort((a, b) => compare(a[1], b[1]))
          .map(([label, value]) => ({ label, value: filterValue(value) }));
      }),
    [fields, rows],
  );

  const columns = fields.map<Column<T>>((field, index) => ({
    key: field.key,
    header: field.header,
    width: field.width,
    minWidth: 88,
    align: field.align,
    cell: field.cell ?? ((row) => display(field, row)),
    sortable: true,
    resizable: true,
    expandOnDblClick: true,
    fullFormatter: (_, row) => display(field, row),
    headerAction: (
      <ColumnMultiSelectFilter
        triggerVariant="icon"
        label={field.header}
        align={field.align}
        searchable
        options={options[index]}
        selectedValues={filters[field.key] ?? []}
        onChange={(values) =>
          setFilters((current) => ({
            ...current,
            [field.key]: values.map(String),
          }))
        }
      />
    ),
  }));
  const active = useMemo(
    () =>
      fields
        .filter((field) => filters[field.key]?.length)
        .map((field) => ({ field, selected: new Set(filters[field.key]) })),
    [fields, filters],
  );
  const matching = useMemo(
    () =>
      active.length
        ? rows.filter((row) =>
            active.every(({ field, selected }) =>
              selected.has(filterValue(field.value(row))),
            ),
          )
        : rows,
    [rows, active],
  );
  // The table, footer and exported files all consume the same ordered subset.
  const data = useMemo(() => {
    const field = fields.find((item) => item.key === sortState?.key);
    if (!field || !sortState) return matching;
    const direction = sortState.direction === "asc" ? 1 : -1;
    return [...matching].sort(
      (a, b) => direction * compare(field.value(a), field.value(b)),
    );
  }, [matching, fields, sortState]);

  return {
    props: { columns, data, sortState, onSortChange, disableLocalSort: true },
    matching,
    filters,
    filtered: active.length > 0,
    reset(nextFilters: Record<string, string[]> = {}) {
      setFilters(nextFilters);
      onSortChange(null);
    },
  };
}

export type FlowTable<T> = ReturnType<typeof useFlowTable<T>>;
