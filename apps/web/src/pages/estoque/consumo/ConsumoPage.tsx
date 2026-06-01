import CloseIcon from "@mui/icons-material/Close";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import SearchIcon from "@mui/icons-material/Search";
import UndoIcon from "@mui/icons-material/Undo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import ExcelIcon from "../../../assets/excel.png";
import Layout from "../../../components/Layout";
import { ConfirmDialog } from "../../../components/crud/primitives";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import RemoteCodeDescriptionLookup, {
  type RemoteCodeDescriptionOption,
} from "../../../components/lookup/RemoteCodeDescriptionLookup";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable, {
  type Column,
  type SortState,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { hasPermission } from "../../../services/permission";
import { exportToPDF, exportToXLSX } from "../../../services/tableExport";
import {
  listConsumptions,
  reverseConsumptions,
  searchConsumptionProducts,
  searchConsumptionTypes,
} from "./api";
import type {
  ConsumptionFilters,
  ConsumptionRow,
  ReverseConsumptionResponse,
} from "./types";

const VIEW_PERMISSION = "stock-consumption:consultar";
const REVERSE_PERMISSION = "stock-consumption:estornar";
const DEFAULT_SORT: SortState = { key: "date", direction: "desc" };
const ALL_PAGE_SIZE = 0;
const DEFAULT_PAGE_SIZE = ALL_PAGE_SIZE;
const ALL_CONSUMPTIONS_FETCH_PAGE_SIZE = 200;
const CONSUMPTION_PAGE_SIZE_OPTIONS = [
  { value: ALL_PAGE_SIZE, label: "Tudo" },
  10,
  20,
  50,
  100,
];

function toErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function formatDate(input?: string) {
  if (!input) return "";
  const match = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return input;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatNumber(value: number | null | undefined, digits = 3) {
  if (value == null || Number.isNaN(Number(value))) return "";
  return Number(value).toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatMoney(value: number | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "";
  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

function buildExportFilename(filters: ConsumptionFilters | null) {
  if (!filters?.initialDate || !filters?.finalDate) return "consumo";
  return `consumo-${filters.initialDate}-${filters.finalDate}`;
}

function getConsumptionExportValue(row: ConsumptionRow, columnKey: string) {
  switch (columnKey) {
    case "productId":
      return row.productId;
    case "productDescription":
      return row.productDescription;
    case "type":
      return row.type;
    case "date":
      return formatDate(row.date);
    case "quantity":
      return formatNumber(row.quantity, 3);
    case "averageCostWithTax":
      return formatMoney(row.averageCostWithTax);
    case "totalCost":
      return formatMoney(row.totalCost);
    case "storeId":
      return row.storeId;
    case "observation":
      return row.observation;
    case "invoiceOutId":
      return row.invoiceOutId ?? "";
    default:
      return "";
  }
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

export default function ConsumoPage() {
  const { token, permissions, userId } = useAuth();

  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [initialDate, setInitialDate] = useState("");
  const [finalDate, setFinalDate] = useState("");
  const [consumptionType, setConsumptionType] =
    useState<RemoteCodeDescriptionOption | null>(null);
  const [product, setProduct] = useState<RemoteCodeDescriptionOption | null>(
    null,
  );

  const [appliedFilters, setAppliedFilters] =
    useState<ConsumptionFilters | null>(null);
  const [rows, setRows] = useState<ConsumptionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortState, setSortState] = useState<SortState | null>(DEFAULT_SORT);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [reverseResult, setReverseResult] =
    useState<ReverseConsumptionResponse | null>(null);

  const canReverse = useMemo(
    () =>
      String(userId) === "0" ||
      hasPermission(permissions ?? [], REVERSE_PERMISSION),
    [permissions, userId],
  );

  const searchTypes = useCallback(
    (search: string) => searchConsumptionTypes(token, search),
    [token],
  );

  const searchProducts = useCallback(
    (search: string) => searchConsumptionProducts(token, search),
    [token],
  );

  const selectedCurrentPageIds = useMemo(
    () => rows.map((row) => row.id),
    [rows],
  );

  const allCurrentPageSelected =
    selectedCurrentPageIds.length > 0 &&
    selectedCurrentPageIds.every((id) => selectedIds.has(id));

  const someCurrentPageSelected =
    selectedCurrentPageIds.some((id) => selectedIds.has(id)) &&
    !allCurrentPageSelected;

  const selectedConsumptionIds = useMemo(
    () => Array.from(selectedIds).sort((a, b) => a - b),
    [selectedIds],
  );

  const loadRows = useCallback(
    async (
      filters: ConsumptionFilters,
      nextPage: number,
      nextPageSize: number,
    ) => {
      setLoading(true);
      setError(null);
      setSelectedIds(new Set());
      try {
        if (nextPageSize === ALL_PAGE_SIZE) {
          const firstPage = await listConsumptions(
            token,
            filters,
            1,
            ALL_CONSUMPTIONS_FETCH_PAGE_SIZE,
          );
          const totalRows = firstPage.total ?? firstPage.items?.length ?? 0;
          const totalPages = Math.max(
            1,
            Math.ceil(totalRows / ALL_CONSUMPTIONS_FETCH_PAGE_SIZE),
          );
          const allRows = [...(firstPage.items ?? [])];

          for (let pageToLoad = 2; pageToLoad <= totalPages; pageToLoad += 1) {
            const nextData = await listConsumptions(
              token,
              filters,
              pageToLoad,
              ALL_CONSUMPTIONS_FETCH_PAGE_SIZE,
            );
            allRows.push(...(nextData.items ?? []));
          }

          setRows(allRows);
          setTotal(totalRows);
          setPage(1);
          setPageSize(ALL_PAGE_SIZE);
        } else {
          const data = await listConsumptions(
            token,
            filters,
            nextPage,
            nextPageSize,
          );
          setRows(data.items ?? []);
          setTotal(data.total ?? 0);
          setPage(data.page ?? nextPage);
          setPageSize(data.pageSize ?? nextPageSize);
        }
        setSortState(DEFAULT_SORT);
        setHasSearched(true);
      } catch (loadError) {
        const message = toErrorMessage(loadError);
        setRows([]);
        setTotal(0);
        setError(message);
        setHasSearched(true);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  const buildFilters = (): ConsumptionFilters | null => {
    if (!initialDate || !finalDate) {
      toast.error("Informe a data inicial e a data final.");
      return null;
    }

    if (initialDate > finalDate) {
      toast.error("A data inicial não pode ser maior que a data final.");
      return null;
    }

    if (selectedStores.length === 0) {
      toast.error("Selecione pelo menos uma loja.");
      return null;
    }

    return {
      initialDate,
      finalDate,
      storeIds: selectedStores,
      consumptionTypeId: consumptionType?.id ?? null,
      productId: product?.id ?? null,
    };
  };

  const handleSearch = () => {
    const filters = buildFilters();
    if (!filters) return;

    setAppliedFilters(filters);
    setPage(1);
    void loadRows(filters, 1, pageSize);
  };

  const handlePageChange = (nextPage: number) => {
    if (!appliedFilters) return;
    if (pageSize === ALL_PAGE_SIZE) return;
    setPage(nextPage);
    void loadRows(appliedFilters, nextPage, pageSize);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    if (!appliedFilters) {
      setPageSize(nextPageSize);
      return;
    }
    setPage(1);
    setPageSize(nextPageSize);
    void loadRows(appliedFilters, 1, nextPageSize);
  };

  const toggleRowSelection = useCallback((id: number) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleCurrentPageSelection = useCallback(() => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allCurrentPageSelected) {
        selectedCurrentPageIds.forEach((id) => next.delete(id));
      } else {
        selectedCurrentPageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, [allCurrentPageSelected, selectedCurrentPageIds]);

  const handleReverse = async () => {
    if (selectedConsumptionIds.length === 0) {
      toast.info("Selecione pelo menos um lançamento.");
      return;
    }

    setConfirmOpen(false);
    setReversing(true);
    try {
      const result = await reverseConsumptions(token, selectedConsumptionIds);
      setReverseResult(result);
      setSelectedIds(new Set());

      if (result.errorCount === 0) {
        toast.success(
          "Todos os lançamentos selecionados foram estornados com sucesso.",
        );
      } else if (result.successCount > 0) {
        toast.warning(
          `${result.successCount} lançamento(s) estornado(s) e ${result.errorCount} com erro.`,
        );
      } else {
        toast.error("Nenhum lançamento selecionado foi estornado.");
      }

      if (result.successCount > 0 && appliedFilters) {
        await loadRows(appliedFilters, page, pageSize);
      }
    } catch (reverseError) {
      toast.error(toErrorMessage(reverseError));
    } finally {
      setReversing(false);
    }
  };

  const columns = useMemo<Column<ConsumptionRow>[]>(
    () => [
      {
        key: "selection",
        header: (
          <div className="flex items-center gap-2">
            <SelectionCheckbox
              checked={allCurrentPageSelected}
              indeterminate={someCurrentPageSelected}
              onChange={toggleCurrentPageSelection}
              title="Selecionar Tudo"
              disabled={rows.length === 0 || loading || reversing}
            />
            <span className="text-xs normal-case">Selecionar Tudo</span>
          </div>
        ),
        width: 140,
        align: "center",
        cell: (row) => (
          <SelectionCheckbox
            checked={selectedIds.has(row.id)}
            onChange={() => toggleRowSelection(row.id)}
            title={`Selecionar consumo ${row.id}`}
            disabled={loading || reversing}
          />
        ),
      },
      {
        key: "productId",
        header: "Produto",
        field: "productId",
        width: 100,
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.productId,
      },
      {
        key: "productDescription",
        header: "Descrição Produto",
        field: "productDescription",
        width: 280,
        overflow: "wrap",
        sortable: true,
      },
      {
        key: "type",
        header: "Tipo",
        field: "type",
        width: 180,
        overflow: "wrap",
        sortable: true,
      },
      {
        key: "date",
        header: "Data",
        width: 110,
        sortable: true,
        sortAccessor: (row) => row.date,
        cell: (row) => formatDate(row.date),
      },
      {
        key: "quantity",
        header: "Quantidade",
        width: 120,
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.quantity,
        cell: (row) => formatNumber(row.quantity, 3),
      },
      {
        key: "averageCostWithTax",
        header: "Custo Médio com Imposto",
        width: 190,
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.averageCostWithTax,
        cell: (row) => formatMoney(row.averageCostWithTax),
      },
      {
        key: "totalCost",
        header: "Custo Total",
        width: 140,
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.totalCost,
        cell: (row) => formatMoney(row.totalCost),
      },
      {
        key: "storeId",
        header: "Loja",
        field: "storeId",
        width: 90,
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.storeId,
      },
      {
        key: "observation",
        header: "Observação",
        field: "observation",
        width: 220,
        overflow: "wrap",
      },
      {
        key: "invoiceOutId",
        header: "Nota Saída",
        width: 120,
        align: "right",
        cell: (row) => row.invoiceOutId ?? "-",
      },
    ],
    [
      allCurrentPageSelected,
      loading,
      reversing,
      rows.length,
      selectedIds,
      someCurrentPageSelected,
      toggleCurrentPageSelection,
      toggleRowSelection,
    ],
  );

  const exportColumns = useMemo(
    () => columns.filter((column) => column.key !== "selection"),
    [columns],
  );
  const exportFilename = buildExportFilename(appliedFilters);
  const sortedRows = useMemo(
    () => sortRows(rows, columns, sortState),
    [columns, rows, sortState],
  );
  const exportHeaders = useMemo(
    () =>
      exportColumns.map((column) =>
        typeof column.header === "string" ? column.header : column.key,
      ),
    [exportColumns],
  );

  function exportExcel() {
    if (rows.length === 0) {
      toast.info("Não há dados carregados para exportar.");
      return;
    }

    exportToXLSX<ConsumptionRow>(exportColumns, sortedRows, {
      filename: exportFilename,
      sheetName: "Consumo",
      headersOverride: exportHeaders,
      mapCell: (_value, row, column) =>
        getConsumptionExportValue(row, column.key),
    });
  }

  function exportPDF() {
    if (rows.length === 0) {
      toast.info("Não há dados carregados para exportar.");
      return;
    }

    exportToPDF<ConsumptionRow>(exportColumns, sortedRows, {
      filename: exportFilename,
      headersOverride: exportHeaders,
      mapCell: (_value, row, column) =>
        getConsumptionExportValue(row, column.key),
      pdf: {
        orientation: "landscape",
        title: "Consumo",
        fontSize: 7,
      },
    });
  }

  return (
    <Layout title="Consumo">
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden text-neutral-800 dark:text-neutral-100">
        <section className="flex-none rounded-lg border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-3">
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
                onEnter={handleSearch}
              />
            </div>

            <div className="xl:col-span-3">
              <label className={fieldLabelClass}>Loja</label>
              <StoreMultiSelect
                permissionCode={VIEW_PERMISSION}
                value={selectedStores}
                onChange={(ids) => setSelectedStores(ids.map(String))}
                placeholder="Selecione as lojas..."
                autoSelectIfSingle
                onlyActive
                className="w-full"
                syncUrl
                urlParamKey="storeIds"
                legacyUrlKeys={["lojas"]}
                replaceHistory
              />
            </div>

            <div className="xl:col-span-3">
              <label className={fieldLabelClass}>Tipo Consumo</label>
              <RemoteCodeDescriptionLookup
                value={consumptionType}
                onChange={setConsumptionType}
                searchOptions={searchTypes}
                codePlaceholder="Código"
                descriptionPlaceholder="Tipo consumo"
                invalidCodeMessage="Tipo de consumo não encontrado."
                modalTitle="Selecionar tipo consumo"
                modalLabelHeader="Tipo Consumo"
                disabled={loading || reversing}
              />
            </div>

            <div className="xl:col-span-3">
              <label className={fieldLabelClass}>Produto</label>
              <RemoteCodeDescriptionLookup
                value={product}
                onChange={setProduct}
                searchOptions={searchProducts}
                codePlaceholder="Código"
                descriptionPlaceholder="Produto"
                invalidCodeMessage="Produto não encontrado."
                modalTitle="Selecionar produto"
                modalLabelHeader="Produto"
                disabled={loading || reversing}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-h-5 text-sm font-medium text-neutral-600 dark:text-neutral-300">
              {hasSearched && !loading
                ? `${total.toLocaleString("pt-BR")} lançamento(s) encontrado(s)`
                : ""}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              {canReverse && (
                <DefaultButton
                  type="button"
                  variant="secondary"
                  iconLeft={<UndoIcon fontSize="small" />}
                  onClick={() => setConfirmOpen(true)}
                  disabled={
                    selectedConsumptionIds.length === 0 || loading || reversing
                  }
                  className="border border-neutral-300 text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
                  title="Estornar selecionados"
                >
                  {reversing
                    ? "Estornando..."
                    : `Estornar (${selectedConsumptionIds.length})`}
                </DefaultButton>
              )}
              <DefaultButton
                type="button"
                iconLeft={<SearchIcon fontSize="small" />}
                onClick={handleSearch}
                disabled={loading || reversing}
                className="text-sm"
              >
                {loading ? "Consultando..." : "Consultar"}
              </DefaultButton>
            </div>
          </div>

          {error && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </div>
          )}
        </section>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
          <div className="flex-none border-b border-neutral-300 bg-neutral-100 px-4 py-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <h3 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">
                Lançamentos de Consumo
              </h3>
              <PaginationBar
                total={total}
                page={page}
                pageSize={pageSize}
                loading={loading}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                pageSizeOptions={CONSUMPTION_PAGE_SIZE_OPTIONS}
                className="p-0"
              />
            </div>
          </div>

          <div className="relative min-h-0 min-w-0 flex-1">
            <SimpleTable<ConsumptionRow>
              data={rows}
              columns={columns}
              loading={loading}
              emptyMessage={
                hasSearched
                  ? "Nenhum lançamento de consumo encontrado."
                  : "Nenhum lançamento carregado."
              }
              stickyHeader
              sortState={sortState}
              onSortChange={setSortState}
              getRowKey={(row) => row.id}
              wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
              tableClassName="min-w-[1590px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
              headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
              headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
              cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
              rowClassName={(row) =>
                selectedIds.has(row.id)
                  ? "bg-emerald-50 text-neutral-900 dark:bg-emerald-500/10 dark:text-neutral-100"
                  : "text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
              }
              exportOptions={{
                enabled: true,
                renderControls: () => (
                  <ExportControls onExcel={exportExcel} onPDF={exportPDF} />
                ),
              }}
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar estorno"
        message="Deseja estornar os lançamentos de consumo selecionados? Esta ação retornará a quantidade ao estoque e zerará o consumo no VRMaster."
        confirmText="Estornar"
        cancelText="Cancelar"
        onConfirm={() => void handleReverse()}
        onCancel={() => setConfirmOpen(false)}
      />

      <ReverseResultModal
        result={reverseResult}
        onClose={() => setReverseResult(null)}
      />
    </Layout>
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

function SelectionCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  title,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  title: string;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      className="h-4 w-4 cursor-pointer rounded border-neutral-300 accent-pilar-green focus:ring-pilar-green disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      title={title}
      aria-label={title}
    />
  );
}

function ReverseResultModal({
  result,
  onClose,
}: {
  result: ReverseConsumptionResponse | null;
  onClose: () => void;
}) {
  if (!result) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 px-4 py-6"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-2xl dark:border-neutral-700 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-700">
          <h2 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">
            Resultado do estorno
          </h2>
          <button
            type="button"
            className="cursor-pointer text-neutral-500 transition-colors hover:text-neutral-800 dark:text-neutral-300 dark:hover:text-white"
            onClick={onClose}
            title="Fechar"
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="space-y-4 overflow-auto p-4 text-neutral-800 dark:text-neutral-100">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryMetric label="Selecionados" value={result.total} />
            <SummaryMetric label="Sucessos" value={result.successCount} />
            <SummaryMetric label="Erros" value={result.errorCount} />
          </div>

          {result.errors.length > 0 ? (
            <div className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    <tr>
                      <th className="px-3 py-2">Produto</th>
                      <th className="px-3 py-2">Data</th>
                      <th className="px-3 py-2">Loja</th>
                      <th className="px-3 py-2">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((item) => (
                      <tr
                        key={item.consumptionId}
                        className="border-t border-neutral-200 dark:border-neutral-700"
                      >
                        <td className="px-3 py-2">
                          {item.productId
                            ? `${item.productId} - ${item.productDescription ?? ""}`
                            : `Consumo ${item.consumptionId}`}
                        </td>
                        <td className="px-3 py-2">{formatDate(item.date)}</td>
                        <td className="px-3 py-2">{item.storeId ?? "-"}</td>
                        <td className="px-3 py-2 text-red-700 dark:text-red-300">
                          {item.message}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
              Todos os lançamentos selecionados foram estornados com sucesso.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-800/60">
      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <p className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
        {value.toLocaleString("pt-BR")}
      </p>
    </div>
  );
}
