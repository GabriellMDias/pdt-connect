import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SyntheticEvent } from "react";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import ExcelIcon from "../../../assets/excel.png";
import InfoHint from "../../../components/InfoHint";
import Layout from "../../../components/Layout";
import Tag from "../../../components/Tag";
import DefaultCheckbox from "../../../components/inputs/DefaultCheckbox";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import { fieldMenuSurfaceClass } from "../../../components/inputs/styles";
import ContentLoader from "../../../components/loading/ContentLoader";
import SimpleTable, {
  type Column,
  type SortState,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { exportToPDF } from "../../../services/tableExport";
import MercadologicoHierarchyMultiSelect from "../curva-abc/components/MercadologicoHierarchyMultiSelect";
import type {
  CurvaAbcClassificacao,
  MercadologicoFiltroValor,
} from "../curva-abc/types";
import { useControleQuebras } from "./hooks/useControleQuebras";
import type { ControleQuebrasRow, GetControleQuebrasParams } from "./types";

type AbcColumnKey =
  | "curva_abc_volume_mercadologico1"
  | "curva_abc_valor_mercadologico1"
  | "curva_abc_volume_mercadologico2"
  | "curva_abc_valor_mercadologico2";

type AbcColumnFilters = Partial<Record<AbcColumnKey, CurvaAbcClassificacao[]>>;

const PERMISSION_CODE = "controle-quebras:consultar";
const DEFAULT_SORT: SortState = { key: "descricao", direction: "asc" };
const ABC_COLUMN_KEYS: AbcColumnKey[] = [
  "curva_abc_volume_mercadologico1",
  "curva_abc_valor_mercadologico1",
  "curva_abc_volume_mercadologico2",
  "curva_abc_valor_mercadologico2",
];
const ABC_FILTER_OPTIONS: CurvaAbcClassificacao[] = ["A", "B", "C"];
const CONTROLE_QUEBRAS_INFO_TEXT = {
  title: "Sobre o relatorio de quebras",
  paragraphs: [
    "Este relatorio apresenta a Curva ABC das quebras registradas no periodo filtrado.",
    "A classificacao ABC e calculada com base no volume e no valor das quebras, considerando separadamente os agrupamentos por Mercadologico 1 e Mercadologico 2.",
    "O valor da quebra e calculado pela quantidade multiplicada pelo custo medio com imposto. Os percentuais indicam a participacao do produto no total filtrado.",
  ],
};

function formatInteger(value: unknown) {
  if (value == null || value === "") return "0";
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return "0";
  return Math.trunc(numberValue).toLocaleString("pt-BR");
}

function formatQuantity(value: unknown) {
  if (value == null || value === "") return "0";
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return "0";

  return numberValue.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

function formatCurrency(value: unknown) {
  if (value == null || value === "") return "0,00";
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return "0,00";

  return numberValue.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatPercent(value: unknown) {
  if (value == null || value === "") return "0,0000%";
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return "0,0000%";

  return `${numberValue.toLocaleString("pt-BR", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  })}%`;
}

function formatNullable(value: unknown) {
  if (value == null || value === "") return "-";
  return String(value);
}

function sortAbcSelections(values: CurvaAbcClassificacao[]) {
  const order: Record<CurvaAbcClassificacao, number> = {
    A: 0,
    B: 1,
    C: 2,
  };

  return [...values].sort((current, next) => order[current] - order[next]);
}

function abcTagClassName(classificacao: CurvaAbcClassificacao) {
  switch (classificacao) {
    case "A":
      return "border-emerald-400 bg-emerald-100 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300";
    case "B":
      return "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300";
    case "C":
      return "border-rose-400 bg-rose-100 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300";
    default:
      return "border-neutral-400 bg-neutral-200 text-neutral-800 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200";
  }
}

function renderAbcTag(classificacao: CurvaAbcClassificacao) {
  return <Tag className={abcTagClassName(classificacao)}>{classificacao}</Tag>;
}

function getControleQuebrasExportHeader(columnKey: string) {
  switch (columnKey) {
    case "mercadologico1Descricao":
      return "Descricao Merc. 1";
    case "mercadologico2Descricao":
      return "Descricao Merc. 2";
    case "produto":
      return "Produto";
    case "descricao":
      return "Descricao";
    case "curva_abc_volume_mercadologico1":
      return "ABC Mercadologico 1 - Curva ABC Volume Quebra";
    case "curva_abc_valor_mercadologico1":
      return "ABC Mercadologico 1 - Curva ABC Valor Quebra";
    case "curva_abc_volume_mercadologico2":
      return "ABC Mercadologico 2 - Curva ABC Volume Quebra";
    case "curva_abc_valor_mercadologico2":
      return "ABC Mercadologico 2 - Curva ABC Valor Quebra";
    case "volumeQuebra":
      return "Quantidade/Valores - Volume Quebra";
    case "valorQuebra":
      return "Quantidade/Valores - Valor Quebra";
    case "percentualVolume":
      return "Quantidade/Valores - % Volume";
    case "percentualValor":
      return "Quantidade/Valores - % Valor";
    case "faturamento":
      return "Quantidade/Valores - Faturamento";
    case "percentualQuebraFaturamento":
      return "Quantidade/Valores - % Quebra/Faturamento";
    default:
      return columnKey;
  }
}

function getExportValue(row: ControleQuebrasRow, columnKey: string) {
  switch (columnKey) {
    case "mercadologico1Descricao":
      return row.mercadologico1Descricao ?? "";
    case "mercadologico2Descricao":
      return row.mercadologico2Descricao ?? "";
    case "produto":
      return row.produto;
    case "descricao":
      return row.descricao;
    case "curva_abc_volume_mercadologico1":
      return row.curva_abc_volume_mercadologico1;
    case "curva_abc_valor_mercadologico1":
      return row.curva_abc_valor_mercadologico1;
    case "curva_abc_volume_mercadologico2":
      return row.curva_abc_volume_mercadologico2;
    case "curva_abc_valor_mercadologico2":
      return row.curva_abc_valor_mercadologico2;
    case "volumeQuebra":
      return row.volumeQuebra;
    case "valorQuebra":
      return row.valorQuebra;
    case "percentualVolume":
      return row.percentualVolume;
    case "percentualValor":
      return row.percentualValor;
    case "faturamento":
      return row.faturamento;
    case "percentualQuebraFaturamento":
      return row.percentualQuebraFaturamento;
    default:
      return "";
  }
}

function buildExportFilename(initialDate: string, finalDate: string) {
  if (!initialDate || !finalDate) {
    return "controle-quebras";
  }

  return `controle-quebras-${initialDate}-${finalDate}`;
}

function buildVisibleRowsLabel(visibleRows: number, totalRows: number) {
  const visibleLabel = visibleRows.toLocaleString("pt-BR");
  const totalLabel = totalRows.toLocaleString("pt-BR");

  if (visibleRows === totalRows) {
    return `Exibindo ${visibleLabel} registros`;
  }

  return `Exibindo ${visibleLabel} de ${totalLabel} registros`;
}

function defaultCompare(a: unknown, b: unknown) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const aString = a == null ? "" : String(a);
  const bString = b == null ? "" : String(b);
  return aString.localeCompare(bString, "pt-BR", {
    numeric: true,
    sensitivity: "base",
  });
}

function sortRows<T>(
  rows: T[],
  columns: Column<T>[],
  sortState: SortState | null,
) {
  if (!sortState) return rows;
  const column = columns.find((item) => item.key === sortState.key);
  if (!column) return rows;

  const direction = sortState.direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((current, next) => {
      const currentValue = column.sortAccessor
        ? column.sortAccessor(current.row)
        : undefined;
      const nextValue = column.sortAccessor
        ? column.sortAccessor(next.row)
        : undefined;
      return (
        defaultCompare(currentValue, nextValue) * direction ||
        current.index - next.index
      );
    })
    .map((item) => item.row);
}

function AbcColumnQuickFilter({
  label,
  selectedValues,
  onChange,
}: {
  label: string;
  selectedValues: CurvaAbcClassificacao[];
  onChange: (nextValues: CurvaAbcClassificacao[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const hasActiveFilter = selectedValues.length > 0;

  useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleDocumentClick);
    return () => document.removeEventListener("mousedown", handleDocumentClick);
  }, []);

  function stopEvent(event: SyntheticEvent) {
    event.stopPropagation();
  }

  function toggleOption(option: CurvaAbcClassificacao) {
    if (selectedValues.includes(option)) {
      onChange(selectedValues.filter((value) => value !== option));
      return;
    }

    onChange(sortAbcSelections([...selectedValues, option]));
  }

  function clearFilter() {
    onChange([]);
  }

  return (
    <div
      ref={rootRef}
      className="relative flex min-w-0 items-center justify-center gap-1"
    >
      <span className="truncate">{label}</span>

      <button
        type="button"
        className={[
          "relative inline-flex h-5 w-5 items-center justify-center rounded transition-colors",
          hasActiveFilter
            ? "bg-pilar-green/20 text-emerald-800 ring-1 ring-pilar-green/30 dark:bg-pilar-green/15 dark:text-pilar-green dark:ring-0 dark:ring-transparent"
            : "text-neutral-700 hover:bg-neutral-300/80 dark:text-neutral-300 dark:hover:bg-neutral-700/70",
        ].join(" ")}
        onClick={(event) => {
          stopEvent(event);
          setOpen((current) => !current);
        }}
        aria-label={`Filtrar classificacoes ABC da coluna ${label}`}
        title={
          hasActiveFilter
            ? `Filtro ativo: ${selectedValues.join(", ")}`
            : "Filtrar coluna ABC"
        }
      >
        <svg width="12" height="12" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 4h14l-5.5 6v4.5l-3-1.8V10L3 4z" fill="currentColor" />
        </svg>
        {hasActiveFilter && (
          <span className="absolute -right-1 -top-1 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-pilar-green px-1 text-[9px] font-semibold text-white">
            {selectedValues.length}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`${fieldMenuSurfaceClass} absolute right-0 top-full z-30 mt-2 w-40 border-neutral-300 bg-neutral-50 p-2 text-neutral-900 shadow-xl dark:border-neutral-700 dark:bg-pilar-default-bg-dark dark:text-neutral-100`}
          onClick={stopEvent}
          onMouseDown={stopEvent}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300">
              Filtrar
            </span>
            <button
              type="button"
              className="text-[11px] font-medium text-neutral-700 hover:text-neutral-950 disabled:opacity-40 dark:text-neutral-300 dark:hover:text-neutral-100"
              onClick={clearFilter}
              disabled={!hasActiveFilter}
            >
              Limpar
            </button>
          </div>

          <div className="space-y-2">
            {ABC_FILTER_OPTIONS.map((option) => (
              <DefaultCheckbox
                key={option}
                label={option}
                checked={selectedValues.includes(option)}
                onChange={() => toggleOption(option)}
                className="w-full"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ExportControls({
  onExcel,
  onPDF,
}: {
  onExcel: () => void;
  onPDF: () => void;
}) {
  return (
    <div className="mb-2 flex gap-2">
      <button
        type="button"
        onClick={onExcel}
        className="cursor-pointer rounded bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-700"
        title="Exportar Excel (.xlsx)"
      >
        <img src={ExcelIcon} className="w-6" />
      </button>
      <button
        type="button"
        onClick={onPDF}
        className="cursor-pointer rounded bg-indigo-600 px-3 py-1.5 text-white hover:bg-indigo-700"
        title="Exportar PDF (.pdf)"
      >
        <PictureAsPdfIcon className="text-black" />
      </button>
    </div>
  );
}

export default function ControleQuebrasPage() {
  const { token } = useAuth();
  const [sp, setSearchParams] = useSearchParams();
  const { fetchControleQuebras } = useControleQuebras(token);

  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [initialDate, setInitialDate] = useState("");
  const [finalDate, setFinalDate] = useState("");
  const [mercadologicos, setMercadologicos] =
    useState<MercadologicoFiltroValor>({ pares: [] });
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ControleQuebrasRow[]>([]);
  const [abcColumnFilters, setAbcColumnFilters] = useState<AbcColumnFilters>(
    {},
  );
  const [sortState, setSortState] = useState<SortState | null>(DEFAULT_SORT);

  const applyAbcColumnFilter = useCallback(
    (columnKey: AbcColumnKey, nextValues: CurvaAbcClassificacao[]) => {
      setAbcColumnFilters((current) => {
        if (nextValues.length === 0) {
          const next = { ...current };
          delete next[columnKey];
          return next;
        }

        return {
          ...current,
          [columnKey]: sortAbcSelections(nextValues),
        };
      });
    },
    [],
  );

  const filteredRows = useMemo(
    () =>
      rows.filter((row) =>
        ABC_COLUMN_KEYS.every((columnKey) => {
          const selectedValues = abcColumnFilters[columnKey];
          if (!selectedValues?.length) {
            return true;
          }

          return selectedValues.includes(row[columnKey]);
        }),
      ),
    [abcColumnFilters, rows],
  );
  const totals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, row) => ({
          volumeQuebra: acc.volumeQuebra + Number(row.volumeQuebra ?? 0),
          valorQuebra: acc.valorQuebra + Number(row.valorQuebra ?? 0),
          faturamento: acc.faturamento + Number(row.faturamento ?? 0),
        }),
        {
          volumeQuebra: 0,
          valorQuebra: 0,
          faturamento: 0,
        },
      ),
    [filteredRows],
  );
  const visibleRowsLabel = useMemo(
    () => buildVisibleRowsLabel(filteredRows.length, rows.length),
    [filteredRows.length, rows.length],
  );

  const columns = useMemo<Column<ControleQuebrasRow>[]>(
    () => [
      {
        key: "mercadologico1Descricao",
        header: "Descricao Merc. 1",
        width: 220,
        overflow: "wrap",
        cell: (row) => formatNullable(row.mercadologico1Descricao),
        sortAccessor: (row) => row.mercadologico1Descricao ?? "",
        sortable: true,
        resizable: true,
      },
      {
        key: "mercadologico2Descricao",
        header: "Descricao Merc. 2",
        width: 220,
        overflow: "wrap",
        cell: (row) => formatNullable(row.mercadologico2Descricao),
        sortAccessor: (row) => row.mercadologico2Descricao ?? "",
        sortable: true,
        resizable: true,
      },
      {
        key: "produto",
        header: "Produto",
        align: "right",
        width: 110,
        cell: (row) => formatInteger(row.produto),
        sortAccessor: (row) => Number(row.produto ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "descricao",
        header: "Descricao",
        width: 280,
        overflow: "wrap",
        cell: (row) => row.descricao,
        sortAccessor: (row) => row.descricao ?? "",
        sortable: true,
        resizable: true,
      },
      {
        key: "curva_abc_volume_mercadologico1",
        header: (
          <AbcColumnQuickFilter
            label="Curva ABC Volume Quebra"
            selectedValues={
              abcColumnFilters.curva_abc_volume_mercadologico1 ?? []
            }
            onChange={(nextValues) =>
              applyAbcColumnFilter(
                "curva_abc_volume_mercadologico1",
                nextValues,
              )
            }
          />
        ),
        groupHeader: "ABC MERCADOLOGICO 1",
        groupHeaderKey: "abc-mercadologico-1",
        align: "center",
        width: 190,
        cell: (row) => renderAbcTag(row.curva_abc_volume_mercadologico1),
        sortAccessor: (row) => row.curva_abc_volume_mercadologico1,
        sortable: true,
        resizable: true,
      },
      {
        key: "curva_abc_valor_mercadologico1",
        header: (
          <AbcColumnQuickFilter
            label="Curva ABC Valor Quebra"
            selectedValues={
              abcColumnFilters.curva_abc_valor_mercadologico1 ?? []
            }
            onChange={(nextValues) =>
              applyAbcColumnFilter("curva_abc_valor_mercadologico1", nextValues)
            }
          />
        ),
        groupHeader: "ABC MERCADOLOGICO 1",
        groupHeaderKey: "abc-mercadologico-1",
        align: "center",
        width: 180,
        cell: (row) => renderAbcTag(row.curva_abc_valor_mercadologico1),
        sortAccessor: (row) => row.curva_abc_valor_mercadologico1,
        sortable: true,
        resizable: true,
      },
      {
        key: "curva_abc_volume_mercadologico2",
        header: (
          <AbcColumnQuickFilter
            label="Curva ABC Volume Quebra"
            selectedValues={
              abcColumnFilters.curva_abc_volume_mercadologico2 ?? []
            }
            onChange={(nextValues) =>
              applyAbcColumnFilter(
                "curva_abc_volume_mercadologico2",
                nextValues,
              )
            }
          />
        ),
        groupHeader: "ABC MERCADOLOGICO 2",
        groupHeaderKey: "abc-mercadologico-2",
        align: "center",
        width: 190,
        cell: (row) => renderAbcTag(row.curva_abc_volume_mercadologico2),
        sortAccessor: (row) => row.curva_abc_volume_mercadologico2,
        sortable: true,
        resizable: true,
      },
      {
        key: "curva_abc_valor_mercadologico2",
        header: (
          <AbcColumnQuickFilter
            label="Curva ABC Valor Quebra"
            selectedValues={
              abcColumnFilters.curva_abc_valor_mercadologico2 ?? []
            }
            onChange={(nextValues) =>
              applyAbcColumnFilter("curva_abc_valor_mercadologico2", nextValues)
            }
          />
        ),
        groupHeader: "ABC MERCADOLOGICO 2",
        groupHeaderKey: "abc-mercadologico-2",
        align: "center",
        width: 180,
        cell: (row) => renderAbcTag(row.curva_abc_valor_mercadologico2),
        sortAccessor: (row) => row.curva_abc_valor_mercadologico2,
        sortable: true,
        resizable: true,
      },
      {
        key: "volumeQuebra",
        header: "Volume Quebra",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 150,
        cell: (row) => formatQuantity(row.volumeQuebra),
        sortAccessor: (row) => Number(row.volumeQuebra ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "valorQuebra",
        header: "Valor Quebra",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 150,
        cell: (row) => formatCurrency(row.valorQuebra),
        sortAccessor: (row) => Number(row.valorQuebra ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "percentualVolume",
        header: "% Volume",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 130,
        cell: (row) => formatPercent(row.percentualVolume),
        sortAccessor: (row) => Number(row.percentualVolume ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "percentualValor",
        header: "% Valor",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 130,
        cell: (row) => formatPercent(row.percentualValor),
        sortAccessor: (row) => Number(row.percentualValor ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "faturamento",
        header: "Faturamento",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 150,
        cell: (row) => formatCurrency(row.faturamento),
        sortAccessor: (row) => Number(row.faturamento ?? 0),
        sortable: true,
        resizable: true,
      },
      {
        key: "percentualQuebraFaturamento",
        header: "% Quebra/Faturamento",
        groupHeader: "QUANTIDADE/VALORES",
        groupHeaderKey: "quantidade-valores",
        align: "right",
        width: 190,
        cell: (row) => formatPercent(row.percentualQuebraFaturamento),
        sortAccessor: (row) => Number(row.percentualQuebraFaturamento ?? 0),
        sortable: true,
        resizable: true,
      },
    ],
    [abcColumnFilters, applyAbcColumnFilter],
  );

  const pdfColumns = useMemo(
    () =>
      columns.filter((column) =>
        [
          "mercadologico1Descricao",
          "mercadologico2Descricao",
          "produto",
          "descricao",
          "curva_abc_volume_mercadologico1",
          "curva_abc_valor_mercadologico1",
          "curva_abc_volume_mercadologico2",
          "curva_abc_valor_mercadologico2",
          "volumeQuebra",
          "percentualVolume",
        ].includes(column.key),
      ),
    [columns],
  );

  const exportFilename = buildExportFilename(initialDate, finalDate);
  const exportHeaders = useMemo(
    () => columns.map((column) => getControleQuebrasExportHeader(column.key)),
    [columns],
  );

  function exportPDF() {
    const sortedRows = sortRows(filteredRows, columns, sortState);

    exportToPDF<ControleQuebrasRow>(pdfColumns, sortedRows, {
      filename: exportFilename,
      headersOverride: pdfColumns.map((column) =>
        getControleQuebrasExportHeader(column.key),
      ),
      mapCell: (_value, row, column) => getExportValue(row, column.key),
      pdf: {
        orientation: "landscape",
        title: "Controle de Quebras",
      },
    });
  }

  async function onClickConsultar() {
    try {
      if (!initialDate || !finalDate) {
        throw new Error("Informe data inicial e final.");
      }

      const qs = new URLSearchParams(sp);
      setSearchParams(qs, { replace: true });
      setLoading(true);

      const params: GetControleQuebrasParams = {
        initialDate,
        finalDate,
        storeIds: selectedStores,
        mercadologicoPair: mercadologicos.pares,
      };

      const result = await fetchControleQuebras(params);
      setRows(Array.isArray(result) ? result : []);
      setAbcColumnFilters({});
      setSortState(DEFAULT_SORT);
      setHasSearched(true);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Erro ao consultar Controle de Quebras.";

      toast.error(message, {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title="Controle de Quebras">
      <ContentLoader open={loading && !hasSearched} label="Consultando..." />

      <div className="flex h-full min-h-0 flex-col">
        <div className="mb-4 flex-none rounded-2xl border border-neutral-300 bg-neutral-50/95 p-4 shadow-sm shadow-neutral-200/60 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:shadow-none">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            <div className="md:col-span-1">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Lojas
              </label>
              <StoreMultiSelect
                permissionCode={PERMISSION_CODE}
                value={selectedStores}
                onChange={(ids) => setSelectedStores(ids.map(String))}
                placeholder="Selecione as lojas..."
                autoSelectIfSingle
                onlyActive
                className="w-full"
                syncUrl
                urlParamKey="storeIds"
                legacyUrlKeys={["storeId", "lojas"]}
                replaceHistory
              />
            </div>

            <div className="md:col-span-2">
              <DateRange
                start={initialDate}
                end={finalDate}
                onChange={({ start, end }) => {
                  setInitialDate(start);
                  setFinalDate(end);
                }}
                syncUrl
                startKey="initialDate"
                endKey="finalDate"
                startLegacyKeys={["dataInicial", "start"]}
                endLegacyKeys={["dataFinal", "end"]}
                replaceHistory
                autoOrder={false}
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Mercadologicos
              </label>
              <MercadologicoHierarchyMultiSelect
                value={mercadologicos}
                onChange={setMercadologicos}
                className="w-full"
                syncUrl
                urlParamKey="mercadologicoPair"
                clearUrlKeys={["mercadologico1", "mercadologico2"]}
                replaceHistory
              />
            </div>

            <div className="flex items-end md:col-span-1">
              <DefaultButton
                type="submit"
                className="w-full md:w-auto"
                onClick={onClickConsultar}
                disabled={loading}
              >
                {loading ? "Consultando..." : "Consultar"}
              </DefaultButton>
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          {!hasSearched && (
            <div className="rounded-lg border border-dashed border-neutral-400 bg-neutral-100/80 p-8 text-center text-neutral-800 shadow-sm shadow-neutral-200/50 dark:border-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300 dark:shadow-none">
              <p className="text-sm">
                Informe o periodo e consulte o relatorio.
              </p>
            </div>
          )}

          {hasSearched &&
            (rows.length > 0 ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
                <div className="border-b border-neutral-300 bg-neutral-100/90 px-4 py-3 dark:border-neutral-700 dark:bg-transparent">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">
                        Controle de Quebras
                      </h3>
                      <InfoHint
                        ariaLabel="Entenda o relatorio de quebras"
                        title={CONTROLE_QUEBRAS_INFO_TEXT.title}
                        content={CONTROLE_QUEBRAS_INFO_TEXT.paragraphs.map(
                          (paragraph) => (
                            <p key={paragraph}>{paragraph}</p>
                          ),
                        )}
                        placement="bottom-start"
                      />
                    </div>
                    <span className="rounded-full border border-neutral-300 bg-neutral-200/80 px-3 py-1 text-xs font-medium text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200">
                      {visibleRowsLabel}
                    </span>
                  </div>
                </div>

                <div className="relative min-h-0 flex-1">
                  <SimpleTable<ControleQuebrasRow>
                    columns={columns}
                    data={filteredRows}
                    loading={loading}
                    emptyMessage="Nenhum registro encontrado."
                    stickyHeader
                    sortState={sortState}
                    onSortChange={setSortState}
                    getRowKey={(row, index) =>
                      `${row.mercadologico1}-${row.mercadologico2}-${row.produto}-${index}`
                    }
                    wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
                    tableClassName="min-w-[2350px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
                    headerWrapperClassName="bg-neutral-200/95 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
                    headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
                    cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
                    footerRow={{
                      sticky: true,
                      cellClassName:
                        "border-t-2 border-neutral-400 bg-neutral-200 font-semibold text-neutral-900 shadow-[0_-2px_8px_rgba(15,23,42,0.14)] dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100",
                      cells: {
                        mercadologico1Descricao: "TOTAL",
                        volumeQuebra: formatQuantity(totals.volumeQuebra),
                        valorQuebra: formatCurrency(totals.valorQuebra),
                        faturamento: formatCurrency(totals.faturamento),
                      },
                    }}
                    rowClassName={(_row, index) =>
                      `${index % 2 === 0 ? "bg-white dark:bg-transparent" : "bg-neutral-100/75 dark:bg-neutral-900/20"} hover:bg-neutral-200/70 dark:hover:bg-neutral-800/60`
                    }
                    exportOptions={{
                      enabled: true,
                      excel: true,
                      pdf: true,
                      filename: exportFilename,
                      sheetName: "Controle de Quebras",
                      headersOverride: exportHeaders,
                      mapCell: (_value, row, column) =>
                        getExportValue(row, column.key),
                      renderControls: ({ onExcel }) => (
                        <ExportControls onExcel={onExcel} onPDF={exportPDF} />
                      ),
                    }}
                  />
                  <ContentLoader
                    open={loading && hasSearched}
                    label="Consultando..."
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-neutral-400 bg-neutral-100/80 p-8 text-center text-neutral-800 shadow-sm shadow-neutral-200/50 dark:border-neutral-600 dark:bg-neutral-900/40 dark:text-neutral-300 dark:shadow-none">
                <p className="text-sm">Nenhum resultado encontrado.</p>
              </div>
            ))}
        </div>
      </div>
    </Layout>
  );
}
