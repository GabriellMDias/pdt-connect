import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import PaginationBar from "../../../components/table/PaginationBar";
import ExportButtons from "../../../components/table/ExportButtons";
import SimpleTable, { type Column } from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { useFilterDraft } from "../../../hooks/useFilterDraft";
import { exportToPDF, exportToXLSX } from "../../../services/tableExport";
import { toast } from "react-toastify";
import TransmissionLogDetailsModal from "./TransmissionLogDetailsModal";
import { mobileSyncLogsApi } from "./api";
import {
  buildTransmissionLogColumns,
  formatTransmissionDateTime,
  formatTransmissionDuration,
} from "./transmission-log-table";
import type {
  MobileSyncLogRoutineType,
  MobileSyncLogStatus,
  MobileTransmissionLog,
  MobileTransmissionLogUserOption,
} from "./types";

const VIEW_PERMISSION = "mobile-sync-logs:consultar";

type Filters = {
  initialDate: string;
  finalDate: string;
  user: RemoteCodeDescriptionOption | null;
  routineType: "" | MobileSyncLogRoutineType;
  status: "" | MobileSyncLogStatus;
  storeIds: Array<number | string>;
};

const INITIAL_FILTERS: Filters = {
  initialDate: "",
  finalDate: "",
  user: null,
  routineType: "",
  status: "",
  storeIds: [],
};

const ROUTINE_OPTIONS: Array<{ value: "" | MobileSyncLogRoutineType; label: string }> = [
  { value: "", label: "Todas as rotinas" },
  { value: "balanco", label: "Balanco" },
  { value: "consumo", label: "Consumo" },
  { value: "quebra", label: "Quebra" },
  { value: "perda", label: "Perda" },
  { value: "troca", label: "Troca" },
  { value: "ruptura", label: "Ruptura" },
  { value: "producao", label: "Producao" },
  { value: "outro", label: "Outros" },
];

const STATUS_OPTIONS: Array<{ value: "" | MobileSyncLogStatus; label: string }> = [
  { value: "", label: "Todos os status" },
  { value: "processed", label: "Processado" },
  { value: "processing", label: "Em processamento" },
  { value: "temporary_error", label: "Erro temporário" },
  { value: "permanent_error", label: "Erro permanente" },
];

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
      return `${formatTransmissionDateTime(row.createdAt)} | ${formatTransmissionDuration(row.durationMs)}`;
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
  const [searchParams] = useSearchParams();
  const deviceInstallationIdFilter =
    searchParams.get("deviceInstallationId")?.trim() ||
    searchParams.get("deviceId")?.trim() ||
    undefined;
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
          deviceInstallationId: deviceInstallationIdFilter,
          initialDate: filters.initialDate || undefined,
          finalDate: filters.finalDate || undefined,
          userId: filters.user?.id,
          routineType: filters.routineType || undefined,
          status: filters.status || undefined,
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
    [deviceInstallationIdFilter, token],
  );

  const columns: Column<MobileTransmissionLog>[] = useMemo(
    () => buildTransmissionLogColumns(setSelectedItem),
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
        {deviceInstallationIdFilter && (
          <div className="flex-none rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
            Exibindo somente transmissões correlacionadas pelo identificador da instalação{" "}
            <span className="font-mono">{deviceInstallationIdFilter}</span>.
          </div>
        )}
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

            <div className="lg:col-span-3">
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

            <div className="lg:col-span-2">
              <DefaultSelect
                label="Status"
                value={draft.status}
                onChangeValue={(value) =>
                  setDraft({
                    status: String(value || "") as Filters["status"],
                  })
                }
                options={STATUS_OPTIONS}
                paramKey="status"
                replaceHistory
              />
            </div>

            <div className="lg:col-span-2">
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
