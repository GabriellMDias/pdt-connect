import SearchIcon from "@mui/icons-material/Search";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import RemoteCodeDescriptionLookup, {
  type RemoteCodeDescriptionOption,
} from "../../../components/lookup/RemoteCodeDescriptionLookup";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import TransmissionLogDetailsModal from "./TransmissionLogDetailsModal";
import { mobileSyncLogsApi } from "./api";
import { buildTransmissionLogColumns } from "./transmission-log-table";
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

const ROUTINE_OPTIONS: Array<{
  value: "" | MobileSyncLogRoutineType;
  label: string;
}> = [
  { value: "", label: "Todas as rotinas" },
  { value: "balanco", label: "Balanço" },
  { value: "consumo", label: "Consumo" },
  { value: "quebra", label: "Quebra" },
  { value: "perda", label: "Perda" },
  { value: "troca", label: "Troca" },
  { value: "ruptura", label: "Ruptura" },
  { value: "producao", label: "Produção" },
  { value: "outro", label: "Outros" },
];

const STATUS_OPTIONS: Array<{
  value: "" | MobileSyncLogStatus;
  label: string;
}> = [
  { value: "", label: "Todos os status" },
  { value: "processed", label: "Processado" },
  { value: "processing", label: "Em processamento" },
  { value: "temporary_error", label: "Erro temporário" },
  { value: "permanent_error", label: "Erro permanente" },
];

function initialDateRange() {
  const finalDate = new Date();
  const initialDate = new Date(finalDate);
  initialDate.setDate(initialDate.getDate() - 29);
  const toYmd = (value: Date) => {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  return { initialDate: toYmd(initialDate), finalDate: toYmd(finalDate) };
}

function userLabel(user: MobileTransmissionLogUserOption) {
  const name = user.name?.trim();
  const email = user.email?.trim();
  if (name && email) return `${name} - ${email}`;
  return name || email || `Usuário #${user.id}`;
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

type Props = {
  deviceInstallationId: string;
};

export default function DeviceTransmissionLogsPanel({
  deviceInstallationId,
}: Props) {
  const { token } = useAuth();
  const dates = useMemo(initialDateRange, []);
  const initialFilters = useMemo<Filters>(
    () => ({
      ...dates,
      user: null,
      routineType: "",
      status: "",
      storeIds: [],
    }),
    [dates],
  );
  const [draft, setDraft] = useState(initialFilters);
  const [applied, setApplied] = useState(initialFilters);
  const [rows, setRows] = useState<MobileTransmissionLog[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] =
    useState<MobileTransmissionLog | null>(null);
  const didInitialLoad = useRef(false);

  const searchUsers = useCallback(
    async (search: string) => {
      const normalizedSearch = normalize(search.trim());
      const users = await mobileSyncLogsApi.listUsers(token);
      return users
        .filter((user) => {
          if (!normalizedSearch) return true;
          return (
            String(user.id).includes(search.trim()) ||
            normalize(userLabel(user)).includes(normalizedSearch)
          );
        })
        .map((user) => ({ id: user.id, description: userLabel(user) }));
    },
    [token],
  );

  const loadLogs = useCallback(
    async (nextPage: number, nextPageSize: number, filters: Filters) => {
      setLoading(true);
      setError(null);
      try {
        const response = await mobileSyncLogsApi.list(
          token,
          nextPage,
          nextPageSize,
          {
            deviceInstallationId,
            initialDate: filters.initialDate,
            finalDate: filters.finalDate,
            userId: filters.user?.id,
            routineType: filters.routineType || undefined,
            status: filters.status || undefined,
            storeIds: filters.storeIds,
          },
        );
        setRows(response.items);
        setTotal(response.total);
      } catch (cause) {
        setRows([]);
        setTotal(0);
        setError(
          cause instanceof Error
            ? cause.message
            : "Não foi possível consultar as transmissões.",
        );
      } finally {
        setLoaded(true);
        setLoading(false);
      }
    },
    [deviceInstallationId, token],
  );

  useEffect(() => {
    if (didInitialLoad.current) return;
    didInitialLoad.current = true;
    void loadLogs(1, pageSize, initialFilters);
  }, [initialFilters, loadLogs, pageSize]);

  const columns = useMemo(
    () => buildTransmissionLogColumns(setSelectedItem),
    [],
  );

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const next = { ...draft, storeIds: [...draft.storeIds] };
    setApplied(next);
    setPage(1);
    void loadLogs(1, pageSize, next);
  }

  return (
    <div className="flex min-h-[520px] flex-col gap-3">
      <form
        className="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 lg:grid-cols-12 dark:border-neutral-700 dark:bg-neutral-800/30"
        onSubmit={submit}
      >
        <div className="lg:col-span-3">
          <DateRange
            start={draft.initialDate}
            end={draft.finalDate}
            onChange={({ start, end }) =>
              setDraft((current) => ({
                ...current,
                initialDate: start,
                finalDate: end,
              }))
            }
            startKey="deviceTransmissionInitialDate"
            endKey="deviceTransmissionFinalDate"
            autoOrder
          />
        </div>
        <div className="lg:col-span-3">
          <label className={fieldLabelClass}>Usuário</label>
          <RemoteCodeDescriptionLookup
            value={draft.user}
            onChange={(user) => setDraft((current) => ({ ...current, user }))}
            searchOptions={searchUsers}
            codePlaceholder="Código"
            descriptionPlaceholder="Usuário"
            invalidCodeMessage="Usuário não encontrado."
            modalTitle="Selecionar usuário"
            modalLabelHeader="Usuário"
            disabled={loading}
          />
        </div>
        <div className="lg:col-span-2">
          <DefaultSelect
            label="Rotina"
            value={draft.routineType}
            options={ROUTINE_OPTIONS}
            onChangeValue={(value) =>
              setDraft((current) => ({
                ...current,
                routineType: String(value || "") as Filters["routineType"],
              }))
            }
            paramKey="deviceTransmissionRoutine"
          />
        </div>
        <div className="lg:col-span-2">
          <DefaultSelect
            label="Status"
            value={draft.status}
            options={STATUS_OPTIONS}
            onChangeValue={(value) =>
              setDraft((current) => ({
                ...current,
                status: String(value || "") as Filters["status"],
              }))
            }
            paramKey="deviceTransmissionStatus"
          />
        </div>
        <div className="lg:col-span-2">
          <label className={fieldLabelClass}>Loja</label>
          <StoreMultiSelect
            permissionCode={VIEW_PERMISSION}
            value={draft.storeIds}
            onChange={(storeIds) =>
              setDraft((current) => ({ ...current, storeIds }))
            }
            placeholder="Filtrar lojas..."
            onlyActive
            autoSelectIfSingle={false}
            syncUrl={false}
          />
        </div>
        <div className="flex justify-end lg:col-span-12">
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

      <div className="flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
        <PaginationBar
          total={total}
          page={page}
          pageSize={pageSize}
          loading={loading}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={(nextPage) => {
            setPage(nextPage);
            void loadLogs(nextPage, pageSize, applied);
          }}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
            void loadLogs(1, nextPageSize, applied);
          }}
          className="border-b border-neutral-200 dark:border-neutral-700"
        />
        <SimpleTable
          data={rows}
          columns={columns}
          loading={loading}
          emptyMessage={
            error ??
            (loaded
              ? "Nenhuma transmissão encontrada no período."
              : "Carregando transmissões...")
          }
          stickyHeader
          getRowKey={(row) => row.receiptId}
          onRowDoubleClick={(row) => setSelectedItem(row)}
          wrapperClassName="min-h-[320px] flex-1 overflow-auto"
          tableClassName="min-w-[1420px] w-full text-sm"
        />
      </div>

      <TransmissionLogDetailsModal
        open={selectedItem != null}
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
      />
    </div>
  );
}
