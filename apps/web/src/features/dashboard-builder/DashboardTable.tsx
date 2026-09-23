import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";
import ExportButtons from "../../components/table/ExportButtons";
import SimpleTable, {
  type Column,
  type SortState,
  type TableFooterRow,
} from "../../components/table/SimpleTable";
import PaginationBar from "../../components/table/PaginationBar";
import {
  dashboardRequest,
  dashboardExport,
  type Component,
  type DashboardBlock,
  type DashboardFilter,
  type DashboardTableConfig,
} from "./api";
import {
  aggregateFormatter,
  dashboardColumns,
  tableConfig,
} from "./table-config";
import { DashboardBlockCache } from "./block-cache";
import { queueDashboardRequest } from "./request-queue";
import { parameterValuesKey } from "./parameter-values";
import ColumnFilterPopover from "./ColumnFilterPopover";

type Row = Record<string, unknown>;
const EMPTY_ROWS: Row[] = [];
export type DashboardTableViewState = {
  sort: SortState | null;
  filters: DashboardFilter[];
  columnWidths?: Record<string, number>;
  page: number;
  pageSize: number;
  scrollTop: number;
  extent?: { count: number; endReached: boolean };
};
type FetchBlock = (
  offset: number,
  limit: number,
  signal: AbortSignal,
) => Promise<DashboardBlock>;
type RowsProps = {
  component: Component;
  config: DashboardTableConfig;
  columns: Column<Row>[];
  sort: SortState | null;
  onSort: (sort: SortState | null) => void;
  fetchBlock: FetchBlock;
  onRowDoubleClick?: (row: Row) => void;
  restoredState?: Partial<DashboardTableViewState>;
  onViewStateChange?: (patch: Partial<DashboardTableViewState>) => void;
  columnWidths: Record<string, number>;
  onColumnResize: (key: string, width: number) => void;
};

const tableAppearance = {
  freeColumnWidths: true,
  wrapperClassName:
    "min-h-0 min-w-0 flex-1 overflow-auto border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900",
  tableClassName: "text-sm text-neutral-700 dark:text-neutral-200",
  headerWrapperClassName:
    "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  headerCellClassName: "border-b border-neutral-200 dark:border-neutral-700",
  rowBaseClassName: "border-b border-neutral-100 dark:border-neutral-800",
};

function rowAppearance(_row: Row, index: number) {
  return `${index % 2 ? "bg-neutral-50/60 dark:bg-neutral-800/25" : "bg-white dark:bg-neutral-900"} hover:bg-neutral-50 dark:hover:bg-neutral-800/70`;
}

export default function DashboardTable({
  component,
  endpoint,
  versionId,
  parameters,
  token,
  enabled,
  runId,
  onRowDoubleClick,
  restoredState,
  onViewStateChange,
}: {
  component: Component;
  endpoint: string;
  versionId: string;
  parameters: Record<string, unknown>;
  token?: string | null;
  enabled: boolean;
  runId: number;
  onRowDoubleClick?: (row: Row) => void;
  restoredState?: Partial<DashboardTableViewState>;
  onViewStateChange?: (patch: Partial<DashboardTableViewState>) => void;
}) {
  const config = useMemo(() => tableConfig(component), [component]);
  const baseColumns = useMemo(
    () =>
      dashboardColumns(component.fields, config).map((column) => ({
        ...column,
        expandOnDblClick: !onRowDoubleClick,
      })),
    [component.fields, config, onRowDoubleClick],
  );
  const [sort, setSort] = useState<SortState | null>(
    restoredState?.sort ?? null,
  );
  const [filters, setFilters] = useState<DashboardFilter[]>(
    restoredState?.filters ?? [],
  );
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(
    restoredState?.columnWidths ?? {},
  );
  const [filterAnchor, setFilterAnchor] = useState<{
    element: HTMLElement;
    field: string;
    label: string;
  } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const exportController = useRef<AbortController | null>(null);
  const onColumnResize = useCallback(
    (key: string, width: number) =>
      setColumnWidths((previous) => ({ ...previous, [key]: width })),
    [],
  );
  const columns = useMemo(
    () =>
      baseColumns.map((column) => ({
        ...column,
        headerAction: (
          <button
            type="button"
            aria-label={`Filtrar ${String(column.header)}`}
            aria-haspopup="dialog"
            aria-pressed={filters.some((filter) => filter.field === column.key)}
            disabled={!enabled}
            className={`cursor-pointer rounded p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700 ${filters.some((filter) => filter.field === column.key) ? "text-emerald-700 dark:text-emerald-300" : "text-neutral-500"}`}
            onClick={(event) =>
              setFilterAnchor({
                element: event.currentTarget,
                field: column.key,
                label: String(column.header),
              })
            }
          >
            <FilterAltOutlinedIcon fontSize="small" />
          </button>
        ),
      })),
    [baseColumns, filters, enabled],
  );
  useEffect(() => {
    onViewStateChange?.({ sort, filters, columnWidths });
  }, [sort, filters, columnWidths, onViewStateChange]);
  const serializedParameters = parameterValuesKey(parameters);
  const stableParameters = useMemo<Record<string, unknown>>(
    () => Object.fromEntries(JSON.parse(serializedParameters)),
    [serializedParameters],
  );
  const fetchBlock = useCallback<FetchBlock>(
    (offset, limit, signal) =>
      queueDashboardRequest(signal, async () => {
        const result = await dashboardRequest<DashboardBlock>(
          token,
          `${endpoint}/blocks`,
          "POST",
          {
            parameters: stableParameters,
            offset,
            limit,
            expectedVersionId: versionId,
            ...(sort
              ? { sort: { field: sort.key, direction: sort.direction } }
              : {}),
            filters,
          },
          signal,
        );
        if (result.versionId !== versionId)
          throw new Error("A versão foi alterada. Recarregue o Dashboard.");
        return result;
      }),
    [token, endpoint, stableParameters, versionId, sort, filters],
  );
  // Remount only the dataset owner: cancels requests, clears rows/cache and resets
  // scroll/page while retaining the authored column widths and filter controls.
  const datasetKey = JSON.stringify([
    endpoint,
    versionId,
    stableParameters,
    sort,
    filters,
    runId,
  ]);
  useEffect(() => {
    setFilterAnchor(null);
    setExportError("");
    setExporting(false);
    return () => {
      exportController.current?.abort();
      exportController.current = null;
    };
  }, [datasetKey]);
  const exportTable = async (format: "XLSX" | "PDF") => {
    if (exportController.current) return;
    const controller = new AbortController();
    exportController.current = controller;
    setExporting(true);
    setExportError("");
    try {
      const blob = await queueDashboardRequest(controller.signal, () =>
        dashboardExport(
          token,
          endpoint,
          {
            parameters: stableParameters,
            expectedVersionId: versionId,
            filters,
            format,
            ...(sort
              ? { sort: { field: sort.key, direction: sort.direction } }
              : {}),
            columns: baseColumns.map((column) => ({
              field: column.key,
              width: columnWidths[column.key] ?? column.width,
            })),
          },
          controller.signal,
        ),
      );
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${component.title.replace(/[<>:"/\\|?*]/g, "_") || "Dashboard"}.${format.toLowerCase()}`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      if (!controller.signal.aborted)
        setExportError(
          error instanceof Error ? error.message : "Falha na exportação.",
        );
    } finally {
      if (exportController.current === controller) {
        exportController.current = null;
        setExporting(false);
      }
    }
  };
  const initialDatasetKey = useRef(datasetKey);
  const initialRestoredState = useRef(restoredState).current;
  const restoreDataset = datasetKey === initialDatasetKey.current;
  const props: RowsProps = {
    component,
    config,
    columns,
    sort,
    onSort: setSort,
    fetchBlock,
    onRowDoubleClick,
    restoredState: restoreDataset ? initialRestoredState : undefined,
    onViewStateChange,
    columnWidths,
    onColumnResize,
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
      <div className="flex shrink-0 items-center justify-end gap-2">
        {exporting && (
          <span role="status" className="text-xs text-neutral-500">
            Exportando...
          </span>
        )}
        <ExportButtons
          onExcel={() => void exportTable("XLSX")}
          onPDF={() => void exportTable("PDF")}
          disabled={!enabled || exporting}
        />
      </div>
      {exportError && (
        <p role="alert" className="shrink-0 text-sm text-red-600">
          {exportError}
        </p>
      )}
      {filterAnchor && (
        <ColumnFilterPopover
          anchor={filterAnchor.element}
          field={filterAnchor.field}
          label={filterAnchor.label}
          endpoint={endpoint}
          versionId={versionId}
          parameters={stableParameters}
          token={token}
          filters={filters}
          onClose={() => setFilterAnchor(null)}
          onApply={(filter) => {
            setFilters((previous) => [
              ...previous.filter((item) => item.field !== filterAnchor.field),
              ...(filter ? [filter] : []),
            ]);
            setFilterAnchor(null);
          }}
        />
      )}
      {!enabled ? (
        <SimpleTable
          columns={columns}
          data={EMPTY_ROWS}
          stickyHeader
          {...tableAppearance}
          columnWidths={columnWidths}
          onColumnResize={onColumnResize}
          emptyMessage="Aguardando consulta"
          disableLocalSort
        />
      ) : config.mode === "CONTINUOUS" ? (
        <ContinuousRows key={datasetKey} {...props} />
      ) : (
        <PaginatedRows key={datasetKey} {...props} />
      )}
    </div>
  );
}

function useFooter(
  component: Component,
  config: DashboardTableConfig,
  aggregates?: Record<string, unknown>,
): TableFooterRow | undefined {
  return useMemo(() => {
    if (!aggregates || !Object.keys(aggregates).length) return undefined;
    return {
      sticky: true,
      cellClassName: "bg-gray-100 font-medium dark:bg-neutral-800",
      cells: Object.fromEntries(
        config.columns
          .filter((column) => column.aggregate)
          .map((column) => {
            const field = component.fields.find(
              (item) => item.name === column.field,
            )!;
            const format = aggregateFormatter(field, column);
            const labels = {
              count: "Contagem",
              sum: "Soma",
              avg: "Média",
              min: "Mínimo",
              max: "Máximo",
            };
            return [
              column.field,
              `${labels[column.aggregate!]}: ${format(aggregates[column.field])}`,
            ];
          }),
      ),
    };
  }, [aggregates, component.fields, config.columns]);
}

function PaginatedRows(props: RowsProps) {
  const { fetchBlock } = props;
  const { onViewStateChange } = props;
  const [page, setPage] = useState(props.restoredState?.page ?? 1);
  const [pageSize, setPageSize] = useState(
    props.restoredState?.pageSize ?? props.config.pageSize,
  );
  const [result, setResult] = useState<DashboardBlock>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    onViewStateChange?.({ page, pageSize });
  }, [page, pageSize, onViewStateChange]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void fetchBlock((page - 1) * pageSize, pageSize, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          // Returning to a breadcrumb can restore a page removed from the source.
          const lastPage = Math.max(1, Math.ceil((next.total ?? 0) / pageSize));
          if (next.total !== undefined && page > lastPage) {
            setPage(lastPage);
            return;
          }
          setResult((previous) => ({
            ...next,
            aggregates: next.aggregates ?? previous?.aggregates,
          }));
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error ? failure.message : "Falha na consulta.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchBlock, page, pageSize, retry]);
  const footer = useFooter(props.component, props.config, result?.aggregates);
  const matchingResult =
    result?.offset === (page - 1) * pageSize && result.limit === pageSize
      ? result
      : undefined;
  const restoreScroll =
    page === (props.restoredState?.page ?? 1) &&
    pageSize === (props.restoredState?.pageSize ?? props.config.pageSize);
  return (
    <>
      {error && (
        <TableError
          message={error}
          onRetry={() => setRetry((value) => value + 1)}
        />
      )}
      <SimpleTable
        key={`${page}:${pageSize}`}
        columns={props.columns}
        data={matchingResult?.rows ?? EMPTY_ROWS}
        loading={loading && !matchingResult}
        emptyMessage={
          error ? "Não foi possível carregar esta página." : "Sem resultados"
        }
        stickyHeader
        {...tableAppearance}
        columnWidths={props.columnWidths}
        onColumnResize={props.onColumnResize}
        initialScrollTop={
          restoreScroll ? (props.restoredState?.scrollTop ?? 0) : 0
        }
        scrollRestoreKey={
          matchingResult ? `${page}:${pageSize}:loaded` : undefined
        }
        onScrollTopChange={(scrollTop) =>
          props.onViewStateChange?.({ scrollTop })
        }
        disableLocalSort
        sortState={props.sort}
        onSortChange={props.onSort}
        footerRow={footer}
        onRowDoubleClick={props.onRowDoubleClick}
        rowClassName={(row, index) =>
          `${rowAppearance(row, index)} ${props.onRowDoubleClick ? "cursor-pointer" : ""}`
        }
        rowTabIndex={props.onRowDoubleClick ? () => 0 : undefined}
        onRowKeyDown={
          props.onRowDoubleClick
            ? (row, _index, event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  props.onRowDoubleClick?.(row);
                }
              }
            : undefined
        }
      />
      <PaginationBar
        total={result?.total ?? 0}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={props.config.pageSizeOptions}
        loading={loading}
        onPageChange={(next) => {
          setLoading(true);
          setPage(next);
        }}
        onPageSizeChange={(size) => {
          setLoading(true);
          setPageSize(size);
          setPage(1);
        }}
        className="shrink-0"
      />
    </>
  );
}

function ContinuousRows(props: RowsProps) {
  const [store, setStore] = useState<DashboardBlockCache<Row> | null>(null);
  useEffect(() => {
    const next = new DashboardBlockCache<Row>({
      chunkSize: props.config.chunkSize,
      maxCachedChunks: props.config.maxCachedChunks,
      preloadThreshold: props.config.preloadThreshold,
      initialExtent: props.restoredState?.extent,
      fetchBlock: props.fetchBlock,
    });
    setStore(next);
    const first = Math.floor(
      (props.restoredState?.scrollTop ?? 0) / props.config.rowHeight,
    );
    next.setRange(first, first + Math.max(15, props.config.overscan * 2));
    return () => next.dispose();
  }, [
    props.config.chunkSize,
    props.config.maxCachedChunks,
    props.config.preloadThreshold,
    props.config.rowHeight,
    props.config.overscan,
    props.fetchBlock,
    props.restoredState,
  ]);
  return store ? (
    <ContinuousViewport {...props} store={store} />
  ) : (
    <p role="status">Carregando...</p>
  );
}

function ContinuousViewport(
  props: RowsProps & { store: DashboardBlockCache<Row> },
) {
  const { store } = props;
  const { onViewStateChange } = props;
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  useEffect(() => {
    onViewStateChange?.({
      extent: { count: snapshot.count, endReached: snapshot.endReached },
    });
  }, [snapshot.count, snapshot.endReached, onViewStateChange]);
  const virtualRows = useMemo(
    () => ({
      count: snapshot.count,
      getRow: (index: number) => store.getRow(index),
      estimateSize: props.config.rowHeight,
      overscan: props.config.overscan,
      onRangeChange: (start: number, end: number) => store.setRange(start, end),
    }),
    [snapshot.count, store, props.config.rowHeight, props.config.overscan],
  );
  const footer = useFooter(props.component, props.config, snapshot.aggregates);
  return (
    <>
      {snapshot.error && (
        <TableError message={snapshot.error} onRetry={() => store.retry()} />
      )}
      <SimpleTable
        columns={props.columns}
        data={EMPTY_ROWS}
        virtualRows={virtualRows}
        loading={snapshot.loading && !snapshot.count}
        stickyHeader
        {...tableAppearance}
        columnWidths={props.columnWidths}
        onColumnResize={props.onColumnResize}
        initialScrollTop={props.restoredState?.scrollTop ?? 0}
        onScrollTopChange={(scrollTop) =>
          props.onViewStateChange?.({ scrollTop })
        }
        sortState={props.sort}
        onSortChange={props.onSort}
        disableLocalSort
        footerRow={footer}
        onRowDoubleClick={props.onRowDoubleClick}
        rowClassName={(row, index) =>
          `${rowAppearance(row, index)} ${props.onRowDoubleClick ? "cursor-pointer" : ""}`
        }
        rowTabIndex={props.onRowDoubleClick ? () => 0 : undefined}
        onRowKeyDown={
          props.onRowDoubleClick
            ? (row, _index, event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  props.onRowDoubleClick?.(row);
                }
              }
            : undefined
        }
      />
      <div className="h-5 shrink-0 text-xs text-neutral-500" role="status">
        {snapshot.loading ? "Carregando linhas..." : ""}
      </div>
    </>
  );
}

function TableError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="shrink-0 rounded bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
    >
      {message}{" "}
      <button type="button" className="underline" onClick={onRetry}>
        Tentar novamente
      </button>
    </div>
  );
}
