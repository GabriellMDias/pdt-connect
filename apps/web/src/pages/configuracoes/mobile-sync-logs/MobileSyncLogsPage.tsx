import { useCallback, useMemo, useState } from "react";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import SearchIcon from "@mui/icons-material/Search";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import RemoteCodeDescriptionLookup, {
  type RemoteCodeDescriptionOption,
} from "../../../components/lookup/RemoteCodeDescriptionLookup";
import Tag from "../../../components/Tag";
import PaginationBar from "../../../components/table/PaginationBar";
import ExportButtons from "../../../components/table/ExportButtons";
import SimpleTable, { type Column } from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { useFilterDraft } from "../../../hooks/useFilterDraft";
import { exportToPDF, exportToXLSX } from "../../../services/tableExport";
import { toast } from "react-toastify";
import TransmissionLogDetailsModal from "./TransmissionLogDetailsModal";
import { mobileSyncLogsApi } from "./api";
import type {
  MobileSyncLogRoutineType,
  MobileTransmissionLog,
  MobileTransmissionLogUserOption,
} from "./types";

const VIEW_PERMISSION = "mobile-sync-logs:consultar";

type Filters = {
  initialDate: string;
  finalDate: string;
  user: RemoteCodeDescriptionOption | null;
  routineType: "" | MobileSyncLogRoutineType;
  storeIds: Array<number | string>;
};

const INITIAL_FILTERS: Filters = {
  initialDate: "",
  finalDate: "",
  user: null,
  routineType: "",
  storeIds: [],
};

const ROUTINE_OPTIONS: Array<{ value: "" | MobileSyncLogRoutineType; label: string }> = [
  { value: "", label: "Todas as rotinas" },
  { value: "balanco", label: "Balanco" },
  { value: "consumo", label: "Consumo" },
  { value: "troca", label: "Troca" },
  { value: "ruptura", label: "Ruptura" },
  { value: "producao", label: "Producao" },
  { value: "outro", label: "Outros" },
];

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function formatDuration(value?: number | null) {
  if (value == null || !Number.isFinite(value)) return "-";
  if (value < 1000) return `${value} ms`;
  return `${(value / 1000).toFixed(2)} s`;
}

function statusClassName(status: MobileTransmissionLog["status"]) {
  switch (status) {
    case "processed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "processing":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "temporary_error":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    case "permanent_error":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function routineClassName(routineType: MobileTransmissionLog["routineType"]) {
  switch (routineType) {
    case "balanco":
      return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200";
    case "consumo":
      return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200";
    case "troca":
      return "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200";
    case "ruptura":
      return "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/30 dark:bg-fuchsia-500/10 dark:text-fuchsia-200";
    case "producao":
      return "border-lime-200 bg-lime-50 text-lime-700 dark:border-lime-500/30 dark:bg-lime-500/10 dark:text-lime-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

function formatUserLookupLabel(user: MobileTransmissionLogUserOption) {
  const name = user.name?.trim();
  const email = user.email?.trim();

  if (name && email) return `${name} - ${email}`;
  if (name) return name;
  if (email) return email;
  return `Usuario #${user.id}`;
}

function userMatchesSearch(
  user: MobileTransmissionLogUserOption,
  search: string,
) {
  const trimmed = search.trim();
  if (!trimmed) return true;

  const normalizedSearch = normalizeSearch(trimmed);
  return (
    String(user.id).includes(trimmed) ||
    normalizeSearch(formatUserLookupLabel(user)).includes(normalizedSearch)
  );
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

function buildExportFilename(filters: Filters) {
  if (!filters.initialDate || !filters.finalDate) return "logs-transmissao-mobile";
  return `logs-transmissao-mobile-${filters.initialDate}-${filters.finalDate}`;
}

function formatUserCell(row: MobileTransmissionLog) {
  const label = row.userName?.trim() || row.userEmail?.trim() || `Usuario #${row.userId}`;
  const parts = [`${row.userId} - ${label}`];
  if (row.userEmail?.trim() && row.userEmail.trim() !== label) {
    parts.push(row.userEmail.trim());
  }
  if (row.userVrCode != null) {
    parts.push(`VR ${row.userVrCode}`);
  }
  return parts.join(" | ");
}

function getLogExportValue(row: MobileTransmissionLog, columnKey: string) {
  switch (columnKey) {
    case "createdAt":
      return `${formatDateTime(row.createdAt)} | ${formatDuration(row.durationMs)}`;
    case "user":
      return formatUserCell(row);
    case "routine":
      return row.routineLabel;
    case "store":
      return row.storeLabel ?? "";
    case "status":
      return row.statusLabel;
    case "summary":
      return [row.summary, row.aggregateKey ?? row.eventId].filter(Boolean).join(" | ");
    default:
      return "";
  }
}

export default function MobileSyncLogsPage() {
  const { token, userId } = useAuth();
  const isAdmin = userId === 0;
  const { applied, draft, setDraft, setApplied } = useFilterDraft<Filters>(INITIAL_FILTERS);

  const [rows, setRows] = useState<MobileTransmissionLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [selectedItem, setSelectedItem] = useState<MobileTransmissionLog | null>(null);

  const searchUsers = useCallback(async (search: string) => {
    const users = await mobileSyncLogsApi.listUsers(token);
    return users
      .filter((user) => userMatchesSearch(user, search))
      .map((user) => ({
        id: user.id,
        description: formatUserLookupLabel(user),
      }));
  }, [token]);

  const loadLogs = useCallback(
    async (nextPage: number, nextPageSize: number, filters: Filters) => {
      setLoading(true);
      setError(null);

      try {
        const response = await mobileSyncLogsApi.list(token, nextPage, nextPageSize, {
          initialDate: filters.initialDate || undefined,
          finalDate: filters.finalDate || undefined,
          userId: filters.user?.id,
          routineType: filters.routineType || undefined,
          storeIds: filters.storeIds,
        });

        setRows(response.items);
        setTotal(response.total);
        setHasSearched(true);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Nao foi possivel consultar os logs de transmissao.";
        setRows([]);
        setTotal(0);
        setError(message);
        setHasSearched(true);
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  const columns: Column<MobileTransmissionLog>[] = useMemo(
    () => [
      {
        key: "createdAt",
        header: "Data/Hora",
        width: 180,
        cell: (row) => (
          <div className="leading-tight">
            <div>{formatDateTime(row.createdAt)}</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {formatDuration(row.durationMs)}
            </div>
          </div>
        ),
      },
      {
        key: "user",
        header: "Usuario",
        width: 220,
        cell: (row) => (
          <div className="leading-tight">
            <div className="font-medium">{row.userName ?? `Usuario #${row.userId}`}</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {row.userEmail ?? "-"}
            </div>
          </div>
        ),
      },
      {
        key: "routine",
        header: "Tipo",
        width: 120,
        cell: (row) => (
          <Tag className={routineClassName(row.routineType)}>{row.routineLabel}</Tag>
        ),
      },
      {
        key: "store",
        header: "Loja",
        width: 180,
        cell: (row) => row.storeLabel ?? "-",
      },
      {
        key: "status",
        header: "Status",
        width: 150,
        cell: (row) => (
          <Tag className={statusClassName(row.status)}>{row.statusLabel}</Tag>
        ),
      },
      {
        key: "summary",
        header: "Resumo da transmissao",
        width: 380,
        overflow: "wrap",
        cell: (row) => (
          <div className="max-w-[380px] leading-tight">
            <div>{row.summary}</div>
            <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {row.aggregateKey ?? row.eventId}
            </div>
          </div>
        ),
      },
      {
        key: "details",
        header: "Detalhes",
        width: 110,
        align: "center",
        cell: (row) => (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-100 dark:hover:bg-neutral-800"
            onClick={(event) => {
              event.stopPropagation();
              setSelectedItem(row);
            }}
          >
            <InfoOutlinedIcon sx={{ fontSize: 16 }} />
            Ver
          </button>
        ),
      },
    ],
    [],
  );

  const exportColumns = useMemo(
    () => columns.filter((column) => column.key !== "details"),
    [columns],
  );
  const exportHeaders = useMemo(
    () =>
      exportColumns.map((column) =>
        typeof column.header === "string" ? column.header : column.key,
      ),
    [exportColumns],
  );
  const exportFilename = buildExportFilename(applied);

  function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault();
    const nextFilters: Filters = {
      ...draft,
      storeIds: [...draft.storeIds],
    };
    setPage(1);
    setApplied(nextFilters);
    void loadLogs(1, pageSize, nextFilters);
  }

  function handlePageChange(nextPage: number) {
    if (!hasSearched) return;
    setPage(nextPage);
    void loadLogs(nextPage, pageSize, applied);
  }

  function handlePageSizeChange(nextSize: number) {
    setPageSize(nextSize);
    setPage(1);
    if (!hasSearched) return;
    void loadLogs(1, nextSize, applied);
  }

  function exportExcel() {
    if (rows.length === 0) {
      toast.info("Nao ha dados carregados para exportar.");
      return;
    }

    exportToXLSX<MobileTransmissionLog>(exportColumns, rows, {
      filename: exportFilename,
      sheetName: "Logs Mobile",
      headersOverride: exportHeaders,
      mapCell: (_value, row, column) => getLogExportValue(row, column.key),
    });
  }

  function exportPDF() {
    if (rows.length === 0) {
      toast.info("Nao ha dados carregados para exportar.");
      return;
    }

    exportToPDF<MobileTransmissionLog>(exportColumns, rows, {
      filename: exportFilename,
      headersOverride: exportHeaders,
      mapCell: (_value, row, column) => getLogExportValue(row, column.key),
      pdf: {
        orientation: "landscape",
        title: "Logs de Transmissao Mobile",
        fontSize: 7,
      },
    });
  }

  const pageInner = (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[1600px] flex-col gap-3 overflow-hidden">
        <form
          onSubmit={handleSubmit}
          className="flex-none rounded-lg border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <DateRange
                start={draft.initialDate}
                end={draft.finalDate}
                onChange={({ start, end }) =>
                  setDraft({ initialDate: start, finalDate: end })
                }
                autoOrder={false}
              />
            </div>

            <div className="lg:col-span-4">
              <label className={fieldLabelClass}>Usuario</label>
              <RemoteCodeDescriptionLookup
                value={draft.user}
                onChange={(user) => setDraft({ user })}
                searchOptions={searchUsers}
                codePlaceholder="Codigo"
                descriptionPlaceholder="Usuario"
                invalidCodeMessage="Usuario nao encontrado."
                modalTitle="Selecionar usuario"
                modalLabelHeader="Usuario"
                disabled={loading}
              />
            </div>

            <div className="lg:col-span-2">
              <DefaultSelect
                label="Rotina"
                value={draft.routineType}
                onChangeValue={(value) =>
                  setDraft({ routineType: (String(value || "") as Filters["routineType"]) })
                }
                options={ROUTINE_OPTIONS}
                paramKey="routineType"
                legacyKeys={["tipoRotina"]}
                replaceHistory
              />
            </div>

            <div className="lg:col-span-3">
              <label className={fieldLabelClass}>Loja</label>
              <StoreMultiSelect
                permissionCode={VIEW_PERMISSION}
                value={draft.storeIds}
                onChange={(ids) => setDraft({ storeIds: ids })}
                placeholder="Filtrar lojas..."
                onlyActive
                urlParamKey="storeIds"
                legacyUrlKeys={["lojas"]}
                replaceHistory
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <DefaultButton
              type="submit"
              className="w-full text-sm sm:w-auto"
              disabled={loading}
              iconLeft={<SearchIcon fontSize="small" />}
            >
              {loading ? "Consultando..." : "Consultar"}
            </DefaultButton>
          </div>
        </form>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50/85 text-neutral-900 shadow-sm shadow-neutral-300/50 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100 dark:shadow-none">
          <PaginationBar
            total={total}
            page={page}
            pageSize={pageSize}
            loading={loading}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
            className="flex-none border-b border-neutral-300 bg-neutral-100 px-4 py-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
          />

          <div className="relative min-h-0 min-w-0 flex-1">
            <SimpleTable<MobileTransmissionLog>
              data={rows}
              columns={columns}
              loading={loading}
              emptyMessage={
                error ??
                (hasSearched
                  ? "Nenhum log de transmissao encontrado."
                  : "Informe os filtros e clique em Consultar.")
              }
              stickyHeader
              getRowKey={(row) => row.receiptId}
              onRowDoubleClick={(row) => setSelectedItem(row)}
              rowClassName={() =>
                "cursor-pointer text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
              }
              wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
              tableClassName="min-w-[1420px] w-full border-collapse bg-white text-left text-sm dark:bg-transparent"
              headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
              headerCellClassName="border border-neutral-300 text-[11px] font-semibold uppercase tracking-wide dark:border-neutral-700"
              cellBaseClassName="border border-neutral-300/80 dark:border-neutral-700"
              exportOptions={{
                enabled: true,
                excel: true,
                pdf: true,
                filename: exportFilename,
                sheetName: "Logs Mobile",
                headersOverride: exportHeaders,
                mapCell: (_value, row, column) => getLogExportValue(row, column.key),
                renderControls: () => (
                  <ExportControls onExcel={exportExcel} onPDF={exportPDF} />
                ),
              }}
            />
          </div>
        </div>
      </div>

      <TransmissionLogDetailsModal
        open={selectedItem != null}
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />
    </div>
  );

  return (
    <Layout title="Logs de Transmissao Mobile">
      {isAdmin ? pageInner : <PermissionGate required={VIEW_PERMISSION}>{pageInner}</PermissionGate>}
    </Layout>
  );
}
