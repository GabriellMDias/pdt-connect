/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import SearchIcon from "@mui/icons-material/Search";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../../components/Layout";
import PermissionGate from "../../../../components/PermissionGate";
import Tag from "../../../../components/Tag";
import DateRange from "../../../../components/inputs/DateRange";
import DefaultButton from "../../../../components/inputs/DefaultButton";
import DefaultSelect from "../../../../components/inputs/DefaultSelect";
import PaginationBar from "../../../../components/table/PaginationBar";
import ExportButtons from "../../../../components/table/ExportButtons";
import SimpleTable, { type Column } from "../../../../components/table/SimpleTable";
import { useAuth } from "../../../../hooks/useAuth";
import { useFilterDraft } from "../../../../hooks/useFilterDraft";
import { dbScriptsApi } from "./api";
import type { DbScriptRun } from "./types";

type StatusOpt = "ALL" | "SUCCESS" | "FAILED" | "RUNNING" | "SKIPPED";

type Filters = {
  initialDate: string;
  finalDate: string;
  status: StatusOpt;
};

const INITIAL_FILTERS: Filters = {
  initialDate: "",
  finalDate: "",
  status: "ALL",
};

const STATUS_OPTIONS: Array<{ value: StatusOpt; label: string }> = [
  { value: "ALL", label: "Todos" },
  { value: "SUCCESS", label: "SUCCESS" },
  { value: "FAILED", label: "FAILED" },
  { value: "RUNNING", label: "RUNNING" },
  { value: "SKIPPED", label: "SKIPPED" },
];

function fmtDate(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function fmtDuration(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return "-";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

function pretty(value: any) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function statusClassName(status?: DbScriptRun["status"] | null) {
  switch (status) {
    case "SUCCESS":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "FAILED":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    case "RUNNING":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "SKIPPED":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function ExportControls({
  onExcel,
  onPDF,
}: {
  onExcel: () => void;
  onPDF: () => void;
}) {
  return <ExportButtons onExcel={onExcel} onPDF={onPDF} className="mb-2" />;
}

function buildExportFilename(scriptId: number, filters: Filters) {
  const base = `db-script-${scriptId}-execucoes`;
  if (!filters.initialDate || !filters.finalDate) return base;
  return `${base}-${filters.initialDate}-${filters.finalDate}`;
}

function getExportValue(row: DbScriptRun, columnKey: string) {
  switch (columnKey) {
    case "id":
      return row.id;
    case "startedAt":
      return fmtDate(row.startedAt);
    case "finishedAt":
      return fmtDate(row.finishedAt);
    case "status":
      return row.status;
    case "rowsAffected":
      return row.rowsAffected ?? "";
    case "durationMs":
      return row.durationMs ?? "";
    case "triggeredBy":
      return row.triggeredBy ?? "";
    case "error":
      return row.error ?? "";
    case "log":
      return row.log ?? "";
    default:
      return "";
  }
}

export default function DbScriptRunsPage() {
  const { id } = useParams<{ id: string }>();
  const scriptId = Number(id);
  const { token, userId } = useAuth();
  const isAdmin = userId === 0;
  const { applied, draft, setDraft, setApplied } = useFilterDraft<Filters>(INITIAL_FILTERS);

  const [data, setData] = useState<DbScriptRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState<number | null>(null);

  async function consultar(
    nextPage: number,
    nextPageSize: number,
    filters: Filters,
  ) {
    setLoading(true);
    setError(null);

    try {
      const response = await dbScriptsApi.runs(
        scriptId,
        token,
        nextPage,
        nextPageSize,
        filters,
      );

      if (Array.isArray(response)) {
        setData(response);
        setTotal(null);
        setPage(nextPage);
        setPageSize(nextPageSize);
      } else {
        setData(response.items);
        setTotal(response.total);
        setPage(response.page);
        setPageSize(response.pageSize);
      }

      setHasSearched(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Nao foi possivel consultar as execucoes.";
      setData([]);
      setTotal(0);
      setError(message);
      setHasSearched(true);
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (typeof total === "number") return data;

    const startMs = applied.initialDate
      ? new Date(`${applied.initialDate}T00:00:00.000Z`).getTime()
      : null;
    const endExclusiveMs = applied.finalDate
      ? new Date(`${applied.finalDate}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000
      : null;

    return data.filter((row) => {
      const startedMs = row.startedAt ? Date.parse(row.startedAt) : null;
      if (startMs && (startedMs == null || startedMs < startMs)) return false;
      if (endExclusiveMs && (startedMs == null || startedMs >= endExclusiveMs)) return false;
      if (applied.status !== "ALL" && (row.status || "").toUpperCase() !== applied.status) {
        return false;
      }
      return true;
    });
  }, [applied, data, total]);

  const dataForTable =
    typeof total === "number"
      ? data
      : filtered.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);

  const totalForPagination = typeof total === "number" ? total : filtered.length;
  const exportFilename = buildExportFilename(scriptId, applied);

  const columns: Column<DbScriptRun>[] = useMemo(
    () => [
      {
        key: "id",
        header: "ID",
        width: 80,
        field: "id",
        align: "right",
        sortable: true,
        sortAccessor: (row) => row.id,
        resizable: true,
      },
      {
        key: "startedAt",
        header: "Inicio",
        width: 190,
        cell: (row) => fmtDate(row.startedAt),
        sortable: true,
        sortAccessor: (row) => row.startedAt ?? "",
        resizable: true,
      },
      {
        key: "finishedAt",
        header: "Fim",
        width: 190,
        cell: (row) => fmtDate(row.finishedAt),
        sortable: true,
        sortAccessor: (row) => row.finishedAt ?? "",
        resizable: true,
      },
      {
        key: "status",
        header: "Status",
        width: 130,
        cell: (row) => <Tag className={statusClassName(row.status)}>{row.status}</Tag>,
        sortable: true,
        sortAccessor: (row) => row.status,
        resizable: true,
      },
      {
        key: "rowsAffected",
        header: "Linhas",
        width: 110,
        field: "rowsAffected",
        align: "right",
        sortable: true,
        sortAccessor: (row) => Number(row.rowsAffected ?? 0),
        resizable: true,
      },
      {
        key: "durationMs",
        header: "Duracao",
        width: 130,
        align: "right",
        cell: (row) => fmtDuration(row.durationMs),
        sortable: true,
        sortAccessor: (row) => Number(row.durationMs ?? 0),
        resizable: true,
      },
      {
        key: "triggeredBy",
        header: "Origem",
        width: 140,
        field: "triggeredBy",
        sortable: true,
        sortAccessor: (row) => row.triggeredBy ?? "",
        resizable: true,
      },
      {
        key: "error",
        header: "Erro/Msg",
        width: 340,
        expandOnDblClick: true,
        fullFormatter: (value) => pretty(value),
        cell: (row) => row.error ?? "",
        overflow: "wrap",
        tdClassName: "cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800/50",
        resizable: true,
      },
      {
        key: "log",
        header: "Log",
        width: 420,
        expandOnDblClick: true,
        fullFormatter: (value) => pretty(value),
        cell: (row) => row.log ?? "",
        overflow: "wrap",
        tdClassName: "cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800/50",
        resizable: true,
      },
    ],
    [],
  );

  const exportHeaders = useMemo(
    () => columns.map((column) => (typeof column.header === "string" ? column.header : column.key)),
    [columns],
  );

  function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault();
    const nextFilters: Filters = { ...draft };
    setApplied(nextFilters);
    setPage(1);
    void consultar(1, pageSize, nextFilters);
  }

  function handlePageChange(nextPage: number) {
    if (!hasSearched) return;

    const totalPages = Math.max(1, Math.ceil(totalForPagination / pageSize));
    const nextClamped = Math.max(1, Math.min(nextPage, totalPages));
    if (nextClamped === page) return;

    if (typeof total === "number") {
      void consultar(nextClamped, pageSize, applied);
      return;
    }

    setPage(nextClamped);
  }

  function handlePageSizeChange(nextSize: number) {
    if (nextSize === pageSize) return;

    setPageSize(nextSize);
    setPage(1);
    if (typeof total === "number" && hasSearched) {
      void consultar(1, nextSize, applied);
    }
  }

  function guardedExport(action: () => void) {
    if (dataForTable.length === 0) {
      toast.info("Nao ha dados carregados para exportar.");
      return;
    }

    action();
  }

  const pageInner = (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <form
        onSubmit={handleSubmit}
        className="flex-none rounded-lg border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <DateRange
              start={draft.initialDate}
              end={draft.finalDate}
              onChange={({ start, end }) => setDraft({ initialDate: start, finalDate: end })}
              autoOrder={false}
            />
          </div>

          <div className="lg:col-span-3">
            <DefaultSelect
              label="Status"
              value={draft.status}
              onChangeValue={(value) => setDraft({ status: String(value) as StatusOpt })}
              options={STATUS_OPTIONS}
              paramKey="status"
              legacyKeys={["status"]}
              replaceHistory
            />
          </div>

          <div className="flex items-end lg:col-span-4 lg:justify-end">
            <DefaultButton
              type="submit"
              disabled={loading}
              className="w-full text-sm sm:w-auto"
              iconLeft={<SearchIcon fontSize="small" />}
            >
              {loading ? "Consultando..." : "Consultar"}
            </DefaultButton>
          </div>
        </div>
      </form>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
        <PaginationBar
          total={totalForPagination}
          page={page}
          pageSize={pageSize}
          loading={loading}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          className="flex-none border-b border-neutral-300 bg-neutral-100 px-4 py-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
        />

        <div className="relative min-h-0 min-w-0 flex-1">
          <SimpleTable<DbScriptRun>
            data={dataForTable}
            columns={columns}
            loading={loading}
            emptyMessage={
              error ??
              (hasSearched
                ? "Nenhuma execucao encontrada."
                : "Informe os filtros e clique em Consultar.")
            }
            stickyHeader
            getRowKey={(row) => row.id}
            rowClassName={(_row, index) =>
              `${index % 2 === 0 ? "bg-white dark:bg-transparent" : "bg-neutral-100/75 dark:bg-neutral-900/20"} hover:bg-neutral-200/70 dark:hover:bg-neutral-800/60`
            }
            wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
            tableClassName="min-w-[1740px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
            headerWrapperClassName="bg-neutral-200/95 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
            headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
            cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
            exportOptions={{
              enabled: true,
              excel: true,
              pdf: true,
              filename: exportFilename,
              sheetName: "Execucoes",
              headersOverride: exportHeaders,
              mapCell: (_value, row, column) => getExportValue(row, column.key),
              pdfOptions: {
                orientation: "landscape",
                title: `Execucoes do db-script #${scriptId}`,
                fontSize: 7,
              },
              renderControls: ({ onExcel, onPDF }) => (
                <ExportControls
                  onExcel={() => guardedExport(onExcel)}
                  onPDF={() => guardedExport(onPDF)}
                />
              ),
            }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <Layout title={`DB Script #${scriptId} - Execucoes`}>
      {isAdmin ? (
        pageInner
      ) : (
        <PermissionGate required="dbScripts:consultar">{pageInner}</PermissionGate>
      )}
    </Layout>
  );
}
