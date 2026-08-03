import SearchIcon from "@mui/icons-material/Search";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import StoreMultiSelect from "../../../components/inputs/StoreMultiSelect";
import { fieldLabelClass } from "../../../components/inputs/styles";
import ContentLoader from "../../../components/loading/ContentLoader";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable, {
  type Column,
  type SortState,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import { useFilterDraft } from "../../../hooks/useFilterDraft";
import { mobileDevicesApi } from "./api";
import {
  formatDateTime,
  platformLabel,
  registrationSourceLabel,
  statusClassName,
  statusLabel,
} from "./presentation";
import type {
  MobileDeviceFilters,
  MobileDeviceListItem,
  MobileDeviceSortField,
  SortDirection,
} from "./types";

const VIEW_PERMISSION = "mobile-devices:consultar";

const INITIAL_FILTERS: MobileDeviceFilters = {
  name: "",
  identifier: "",
  status: "",
  storeIds: [],
  platform: "",
  appVersion: "",
  registrationSource: "",
  lastSeenFrom: "",
  lastSeenTo: "",
  lastSyncFrom: "",
  lastSyncTo: "",
};

const STATUS_OPTIONS = [
  { value: "", label: "Todos os status" },
  { value: "ACTIVE", label: "Ativo" },
  { value: "REVOKED", label: "Revogado" },
  { value: "BLOCKED", label: "Bloqueado" },
];

const PLATFORM_OPTIONS = [
  { value: "", label: "Todas as plataformas" },
  { value: "android", label: "Android" },
  { value: "ios", label: "iOS" },
];

const SOURCE_OPTIONS = [
  { value: "", label: "Todas as origens" },
  { value: "automatic", label: "Automático" },
  { value: "user", label: "Provisionamento" },
];

function StoreTags({ stores }: { stores: MobileDeviceListItem["authorizedStores"] }) {
  if (stores.length === 0) return <span className="text-neutral-500">Sem loja</span>;
  return (
    <div className="flex max-w-[280px] flex-wrap gap-1">
      {stores.slice(0, 2).map((store) => (
        <Tag
          key={store.id}
          className="border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200"
        >
          {store.name}
        </Tag>
      ))}
      {stores.length > 2 && (
        <Tag className="border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
          +{stores.length - 2}
        </Tag>
      )}
    </div>
  );
}

export default function MobileDevicesPage() {
  const { token, userId } = useAuth();
  const navigate = useNavigate();
  const { applied, draft, setDraft, setApplied } =
    useFilterDraft<MobileDeviceFilters>(INITIAL_FILTERS);
  const [rows, setRows] = useState<MobileDeviceListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortState, setSortState] = useState<SortState>({
    key: "lastSeenAt",
    direction: "desc",
  });

  const load = useCallback(
    async (
      nextPage: number,
      nextPageSize: number,
      filters: MobileDeviceFilters,
      sort: SortState,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const response = await mobileDevicesApi.list(token, {
          page: nextPage,
          pageSize: nextPageSize,
          filters,
          sortBy: sort.key as MobileDeviceSortField,
          sortDirection: sort.direction as SortDirection,
        });
        setRows(response.items);
        setTotal(response.total);
      } catch (cause) {
        setRows([]);
        setTotal(0);
        setError(
          cause instanceof Error
            ? cause.message
            : "Não foi possível consultar os dispositivos.",
        );
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load(1, pageSize, INITIAL_FILTERS, sortState);
    // A primeira consulta deve ocorrer apenas quando a credencial web muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const columns: Column<MobileDeviceListItem>[] = useMemo(
    () => [
      {
        key: "status",
        header: "Status",
        width: 110,
        sortable: true,
        cell: (row) => (
          <Tag className={statusClassName(row.status)}>
            {statusLabel(row.status)}
          </Tag>
        ),
      },
      {
        key: "name",
        header: "Nome do dispositivo",
        width: 230,
        sortable: true,
        overflow: "wrap",
        cell: (row) => (
          <div className="leading-tight">
            <div className="font-semibold">{row.name || "Dispositivo sem nome"}</div>
            <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {row.deviceModel ?? "Modelo não informado"}
            </div>
          </div>
        ),
      },
      {
        key: "deviceModel",
        header: "Modelo",
        width: 170,
        cell: (row) => row.deviceModel ?? "-",
      },
      {
        key: "installationId",
        header: "Identificador",
        width: 150,
        cell: (row) => (
          <span className="font-mono text-xs">{row.installationIdMasked}</span>
        ),
      },
      {
        key: "platform",
        header: "Plataforma",
        width: 115,
        sortable: true,
        cell: (row) => platformLabel(row.platform),
      },
      {
        key: "appVersion",
        header: "Versão do app",
        width: 125,
        sortable: true,
        cell: (row) => row.appVersion ?? "-",
      },
      {
        key: "stores",
        header: "Lojas autorizadas",
        width: 280,
        cell: (row) => <StoreTags stores={row.authorizedStores} />,
      },
      {
        key: "registrationSource",
        header: "Origem",
        width: 150,
        sortable: true,
        cell: (row) => registrationSourceLabel(row.registrationSource),
      },
      {
        key: "createdAt",
        header: "Cadastro",
        width: 170,
        sortable: true,
        cell: (row) => formatDateTime(row.createdAt),
      },
      {
        key: "lastSeenAt",
        header: "Última atividade",
        width: 170,
        sortable: true,
        cell: (row) => formatDateTime(row.lastSeenAt),
      },
      {
        key: "lastSyncAt",
        header: "Última chamada de sync",
        width: 190,
        sortable: true,
        cell: (row) => formatDateTime(row.lastSyncAt),
      },
      {
        key: "actions",
        header: "Ação",
        width: 125,
        align: "center",
        cell: (row) => (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-neutral-300 px-2 py-1 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-100 dark:hover:bg-neutral-800"
            onClick={(event) => {
              event.stopPropagation();
              navigate(`/configuracoes/mobile/dispositivos/${row.id}`);
            }}
          >
            <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
            Ver detalhes
          </button>
        ),
      },
    ],
    [navigate],
  );

  function submit(event?: React.FormEvent) {
    event?.preventDefault();
    const next = { ...draft, storeIds: [...draft.storeIds] };
    setApplied(next);
    setPage(1);
    void load(1, pageSize, next, sortState);
  }

  function clearFilters() {
    const next = { ...INITIAL_FILTERS, storeIds: [] };
    setDraft(next);
    setApplied(next);
    setPage(1);
    void load(1, pageSize, next, sortState);
  }

  function changeSort(next: SortState | null) {
    const normalized = next ?? { key: "lastSeenAt", direction: "desc" as const };
    setSortState(normalized);
    setPage(1);
    void load(1, pageSize, applied, normalized);
  }

  const content = (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1800px] flex-col gap-3 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <form
        onSubmit={submit}
        className="flex-none rounded-lg border border-neutral-200 bg-white/95 p-4 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
          <div className="xl:col-span-3">
            <DefaultInput
              label="Nome do dispositivo"
              value={draft.name}
              onChange={(event) => setDraft({ name: event.target.value })}
              placeholder="Ex.: Coletor estoque"
            />
          </div>
          <div className="xl:col-span-3">
            <DefaultInput
              label="Identificador completo"
              value={draft.identifier}
              onChange={(event) => setDraft({ identifier: event.target.value })}
              placeholder="UUID da instalação"
            />
          </div>
          <div className="xl:col-span-2">
            <DefaultSelect
              label="Status"
              value={draft.status}
              options={STATUS_OPTIONS}
              onChangeValue={(value) =>
                setDraft({ status: String(value) as MobileDeviceFilters["status"] })
              }
              paramKey="deviceStatus"
            />
          </div>
          <div className="xl:col-span-2">
            <DefaultSelect
              label="Plataforma"
              value={draft.platform}
              options={PLATFORM_OPTIONS}
              onChangeValue={(value) => setDraft({ platform: String(value) })}
              paramKey="devicePlatform"
            />
          </div>
          <div className="xl:col-span-2">
            <DefaultInput
              label="Versão do aplicativo"
              value={draft.appVersion}
              onChange={(event) => setDraft({ appVersion: event.target.value })}
              placeholder="Ex.: 2.6.0"
            />
          </div>

          <div className="xl:col-span-3">
            <label className={fieldLabelClass}>Loja autorizada</label>
            <StoreMultiSelect
              permissionCode={VIEW_PERMISSION}
              value={draft.storeIds}
              onChange={(storeIds) => setDraft({ storeIds })}
              placeholder="Filtrar lojas..."
              autoSelectIfSingle={false}
              urlParamKey="deviceStoreIds"
            />
          </div>
          <div className="xl:col-span-2">
            <DefaultSelect
              label="Origem do cadastro"
              value={draft.registrationSource}
              options={SOURCE_OPTIONS}
              onChangeValue={(value) =>
                setDraft({ registrationSource: String(value) })
              }
              paramKey="deviceRegistrationSource"
            />
          </div>
          <div className="xl:col-span-3">
            <DateRange
              start={draft.lastSeenFrom}
              end={draft.lastSeenTo}
              startLabel="Atividade inicial"
              endLabel="Atividade final"
              startKey="lastSeenFrom"
              endKey="lastSeenTo"
              onChange={({ start, end }) =>
                setDraft({ lastSeenFrom: start, lastSeenTo: end })
              }
              autoOrder
            />
          </div>
          <div className="xl:col-span-4">
            <DateRange
              start={draft.lastSyncFrom}
              end={draft.lastSyncTo}
              startLabel="Chamada sync inicial"
              endLabel="Chamada sync final"
              startKey="lastSyncFrom"
              endKey="lastSyncTo"
              onChange={({ start, end }) =>
                setDraft({ lastSyncFrom: start, lastSyncTo: end })
              }
              autoOrder
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col justify-end gap-2 sm:flex-row">
          <DefaultButton
            type="button"
            variant="secondary"
            className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            onClick={clearFilters}
            disabled={loading}
          >
            Limpar
          </DefaultButton>
          <DefaultButton
            type="submit"
            className="text-sm"
            disabled={loading}
            iconLeft={<SearchIcon fontSize="small" />}
          >
            Consultar
          </DefaultButton>
        </div>
      </form>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-300 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <PaginationBar
          total={total}
          page={page}
          pageSize={pageSize}
          loading={loading}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={(nextPage) => {
            setPage(nextPage);
            void load(nextPage, pageSize, applied, sortState);
          }}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize);
            setPage(1);
            void load(1, nextPageSize, applied, sortState);
          }}
          className="flex-none border-b border-neutral-300 bg-neutral-100 px-4 py-3 dark:border-neutral-700 dark:bg-pilar-default-bg2-dark"
        />
        <div className="relative min-h-0 min-w-0 flex-1">
          <ContentLoader open={loading} label="Consultando dispositivos..." />
          <SimpleTable
            data={rows}
            columns={columns}
            loading={loading}
            emptyMessage={error ?? "Nenhum dispositivo encontrado."}
            stickyHeader
            getRowKey={(row) => row.id}
            onRowDoubleClick={(row) =>
              navigate(`/configuracoes/mobile/dispositivos/${row.id}`)
            }
            sortState={sortState}
            onSortChange={changeSort}
            disableLocalSort
            wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
            tableClassName="min-w-[2050px] w-full border-collapse text-left text-sm"
            headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
            rowClassName={() =>
              "cursor-pointer text-neutral-700 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800/60"
            }
          />
        </div>
      </div>
    </div>
  );

  return (
    <Layout title="Dispositivos Mobile">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
