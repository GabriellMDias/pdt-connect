import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RefreshIcon from "@mui/icons-material/Refresh";
import SearchIcon from "@mui/icons-material/Search";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DateRange from "../../../components/inputs/DateRange";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import ContentLoader from "../../../components/loading/ContentLoader";
import PaginationBar from "../../../components/table/PaginationBar";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import DeviceTransmissionLogsPanel from "../mobile-sync-logs/DeviceTransmissionLogsPanel";
import { MobileDeviceApiError, mobileDevicesApi } from "./api";
import DeviceActionModal, { type DeviceActionKind } from "./DeviceActionModal";
import EditDeviceStoresModal from "./EditDeviceStoresModal";
import {
  formatDateTime,
  hasPermission,
  localDateYmd,
  platformLabel,
  registrationSourceLabel,
  statusClassName,
  statusLabel,
} from "./presentation";
import type {
  AuthorizedStore,
  MobileDeviceAuditEvent,
  MobileDeviceDetail,
  SortDirection,
} from "./types";

const VIEW_PERMISSION = "mobile-devices:consultar";
const AUDIT_PERMISSION = "mobile-device-audit:consultar";
const LOGS_PERMISSION = "mobile-sync-logs:consultar";
const ADMIN_PERMISSION = "mobile-devices:administrar";
const REVOKE_SESSIONS_PERMISSION = "mobile-device-sessions:revogar";

type TabKey = "summary" | "stores" | "credentials" | "audit" | "transmissions";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "summary", label: "Resumo" },
  { key: "stores", label: "Lojas autorizadas" },
  { key: "credentials", label: "Credenciais" },
  { key: "audit", label: "Auditoria" },
  { key: "transmissions", label: "Transmissões" },
];

const AUDIT_EVENT_OPTIONS = [
  { value: "", label: "Selecione um tipo (opcional)" },
  { value: "device_provisioned", label: "Dispositivo provisionado" },
  { value: "device_reprovisioned", label: "Dispositivo reprovisionado" },
  { value: "device_automatically_registered", label: "Registro automático" },
  { value: "automatic_credential_reissued", label: "Credencial reemitida" },
  { value: "automatic_registration_rejected", label: "Registro rejeitado" },
  { value: "device_auth_failed", label: "Falha de autenticação" },
  { value: "refresh_token_rotated", label: "Refresh token rotacionado" },
  { value: "refresh_token_reuse_detected", label: "Reuso de refresh token" },
  { value: "device_revoked", label: "Dispositivo revogado" },
  { value: "device_authorized", label: "Dispositivo autorizado" },
  {
    value: "blocked_device_authorized",
    label: "Dispositivo bloqueado autorizado",
  },
  {
    value: "device_sessions_revoked",
    label: "Credenciais encerradas",
  },
  { value: "device_stores_updated", label: "Lojas autorizadas atualizadas" },
  { value: "device_name_updated", label: "Nome atualizado" },
  { value: "bootstrap_downloaded", label: "Bootstrap transmitido" },
  { value: "bootstrap_unchanged", label: "Bootstrap sem alterações" },
  { value: "outbox_uploaded", label: "Outbox transmitida" },
];

function InfoField({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | number | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-700 dark:bg-neutral-800/40">
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </div>
      <div className="mt-1 break-words text-sm font-medium text-neutral-800 dark:text-neutral-100">
        {children ?? value ?? "-"}
      </div>
    </div>
  );
}

function AuditMetadata({ value }: { value: Record<string, unknown> }) {
  const entries = Object.entries(value);
  if (entries.length === 0) {
    return (
      <span className="text-neutral-500">Metadados sensíveis omitidos.</span>
    );
  }
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {entries.map(([key, item]) => (
        <span key={key}>
          <span className="font-semibold">{key}:</span>{" "}
          {Array.isArray(item) ? item.join(", ") : String(item)}
        </span>
      ))}
    </div>
  );
}

export default function MobileDeviceDetailsPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { token, userId, permissions } = useAuth();
  const [device, setDevice] = useState<MobileDeviceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("summary");
  const [showIdentifier, setShowIdentifier] = useState(false);
  const [actionModal, setActionModal] = useState<DeviceActionKind | null>(null);
  const [storesModalOpen, setStoresModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const today = useMemo(() => new Date(), []);
  const thirtyDaysAgo = useMemo(() => {
    const value = new Date(today);
    value.setDate(value.getDate() - 29);
    return value;
  }, [today]);
  const [auditInitialDate, setAuditInitialDate] = useState(
    localDateYmd(thirtyDaysAgo),
  );
  const [auditFinalDate, setAuditFinalDate] = useState(localDateYmd(today));
  const [auditEventType, setAuditEventType] = useState("");
  const [auditSortDirection, setAuditSortDirection] =
    useState<SortDirection>("desc");
  const [auditRows, setAuditRows] = useState<MobileDeviceAuditEvent[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(20);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditLoaded, setAuditLoaded] = useState(false);

  const canAudit = hasPermission(permissions, userId, AUDIT_PERMISSION);
  const canReadLogs = hasPermission(permissions, userId, LOGS_PERMISSION);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    mobileDevicesApi
      .get(token, id)
      .then((response) => {
        if (active) setDevice(response);
      })
      .catch((cause) => {
        if (active) {
          setDevice(null);
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível consultar o dispositivo.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, token]);

  const loadAudit = useCallback(
    async (page: number, pageSize: number) => {
      if (!canAudit || !id) return;
      setAuditLoading(true);
      setAuditError(null);
      try {
        const response = await mobileDevicesApi.listAuditEvents(token, {
          deviceId: id,
          initialDate: auditInitialDate,
          finalDate: auditFinalDate,
          eventType: auditEventType || undefined,
          page,
          pageSize,
          sortDirection: auditSortDirection,
        });
        setAuditRows(response.items);
        setAuditTotal(response.total);
        setAuditLoaded(true);
      } catch (cause) {
        setAuditRows([]);
        setAuditTotal(0);
        setAuditLoaded(true);
        setAuditError(
          cause instanceof Error
            ? cause.message
            : "Não foi possível consultar a auditoria.",
        );
      } finally {
        setAuditLoading(false);
      }
    },
    [
      auditEventType,
      auditFinalDate,
      auditInitialDate,
      auditSortDirection,
      canAudit,
      id,
      token,
    ],
  );

  useEffect(() => {
    if (activeTab === "audit" && canAudit && !auditLoaded) {
      void loadAudit(1, auditPageSize);
    }
  }, [activeTab, auditLoaded, auditPageSize, canAudit, loadAudit]);

  const refreshDevice = useCallback(async () => {
    if (!id) return null;
    const refreshed = await mobileDevicesApi.get(token, id);
    setDevice(refreshed);
    return refreshed;
  }, [id, token]);

  async function finishMutation(
    operation: () => Promise<{ changed: boolean }>,
    successMessage: string,
  ) {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const result = await operation();
      setActionModal(null);
      setStoresModalOpen(false);
      await refreshDevice();
      if (auditLoaded && canAudit) {
        await loadAudit(auditPage, auditPageSize);
      }
      toast.success(
        result.changed
          ? successMessage
          : "O dispositivo já estava no estado solicitado.",
      );
    } catch (cause) {
      if (cause instanceof MobileDeviceApiError && cause.status === 409) {
        setActionModal(null);
        setStoresModalOpen(false);
        await refreshDevice().catch(() => null);
        toast.warning(
          "Os dados do dispositivo mudaram. A tela foi atualizada; revise e tente novamente.",
        );
      } else {
        toast.error(
          cause instanceof Error
            ? cause.message
            : "Não foi possível concluir a operação.",
        );
      }
    } finally {
      setActionLoading(false);
    }
  }

  function confirmAction(reason: string) {
    if (!device || !actionModal) return;
    if (actionModal === "revoke") {
      void finishMutation(
        () =>
          mobileDevicesApi.revoke(token, device.id, {
            reason,
            expectedAuthorizationRevision: device.authorizationRevision,
          }),
        "Dispositivo revogado.",
      );
      return;
    }
    if (actionModal === "revoke-sessions") {
      void finishMutation(
        () =>
          mobileDevicesApi.revokeSessions(token, device.id, {
            reason,
            expectedAuthorizationRevision: device.authorizationRevision,
          }),
        "Credenciais do dispositivo encerradas.",
      );
      return;
    }
    if (device.status !== "REVOKED" && device.status !== "BLOCKED") return;
    const expectedStatus = device.status;
    void finishMutation(
      () =>
        mobileDevicesApi.authorize(token, device.id, {
          reason,
          expectedStatus,
          expectedAuthorizationRevision: device.authorizationRevision,
        }),
      expectedStatus === "BLOCKED"
        ? "Dispositivo bloqueado autorizado."
        : "Dispositivo autorizado.",
    );
  }

  function confirmStores(storeIds: number[], reason: string) {
    if (!device) return;
    void finishMutation(
      () =>
        mobileDevicesApi.updateStores(token, device.id, {
          storeIds,
          reason,
          expectedAuthorizationRevision: device.authorizationRevision,
        }),
      "Lojas autorizadas atualizadas.",
    );
  }

  const storeColumns: Column<AuthorizedStore>[] = useMemo(
    () => [
      { key: "id", header: "Código", width: 100, field: "id" },
      { key: "name", header: "Loja autorizada", field: "name" },
      {
        key: "authorizedAt",
        header: "Data da associação",
        width: 190,
        cell: (row) => formatDateTime(row.authorizedAt),
      },
    ],
    [],
  );

  const auditColumns: Column<MobileDeviceAuditEvent>[] = useMemo(
    () => [
      {
        key: "createdAt",
        header: "Data/Hora",
        width: 180,
        cell: (row) => formatDateTime(row.createdAt),
      },
      {
        key: "event",
        header: "Evento técnico",
        width: 260,
        overflow: "wrap",
        cell: (row) => (
          <div>
            <div className="font-semibold">{row.label}</div>
            <div className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
              {row.eventType}
            </div>
          </div>
        ),
      },
      {
        key: "summary",
        header: "Resumo sanitizado",
        width: 360,
        overflow: "wrap",
        field: "summary",
      },
      {
        key: "actor",
        header: "Ator",
        width: 170,
        cell: (row) =>
          row.actor
            ? `${row.actor.name} (#${row.actor.id})`
            : "Sistema/dispositivo",
      },
      {
        key: "metadata",
        header: "Metadados permitidos",
        width: 360,
        overflow: "wrap",
        cell: (row) => <AuditMetadata value={row.metadata} />,
      },
    ],
    [],
  );

  async function copyInstallationId() {
    if (!device) return;
    try {
      await navigator.clipboard.writeText(device.installationId);
      toast.success("Identificador copiado.");
    } catch {
      toast.error("Não foi possível copiar o identificador.");
    }
  }

  function summaryTab() {
    if (!device) return null;
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <InfoField label="Nome do dispositivo" value={device.name} />
        <InfoField label="Modelo técnico" value={device.deviceModel} />
        <InfoField label="Plataforma" value={platformLabel(device.platform)} />
        <InfoField label="Versão do aplicativo" value={device.appVersion} />
        <InfoField label="Status">
          <Tag className={statusClassName(device.status)}>
            {statusLabel(device.status)}
          </Tag>
        </InfoField>
        <InfoField
          label="Origem do cadastro"
          value={registrationSourceLabel(device.registrationSource)}
        />
        <InfoField
          label="Provisionador"
          value={
            device.provisionedBy
              ? `${device.provisionedBy.name} (#${device.provisionedBy.id})`
              : "Não informado"
          }
        />
        <InfoField label="Cadastro" value={formatDateTime(device.createdAt)} />
        <InfoField
          label="Última atividade"
          value={formatDateTime(device.lastSeenAt)}
        />
        <InfoField
          label="Última chamada de sincronização"
          value={formatDateTime(device.lastSyncAt)}
        />
        <InfoField label="Revogação" value={formatDateTime(device.revokedAt)} />
        <InfoField label="Identificador da instalação">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">
              {showIdentifier
                ? device.installationId
                : device.installationIdMasked}
            </span>
            <button
              type="button"
              className="cursor-pointer rounded p-1 text-neutral-600 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
              onClick={() => setShowIdentifier((value) => !value)}
              aria-label={
                showIdentifier
                  ? "Ocultar identificador"
                  : "Exibir identificador"
              }
            >
              {showIdentifier ? (
                <VisibilityOffOutlinedIcon sx={{ fontSize: 17 }} />
              ) : (
                <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
              )}
            </button>
            <button
              type="button"
              className="cursor-pointer rounded p-1 text-neutral-600 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700"
              onClick={copyInstallationId}
              aria-label="Copiar identificador"
            >
              <ContentCopyIcon sx={{ fontSize: 16 }} />
            </button>
          </div>
        </InfoField>
      </div>
    );
  }

  function storesTab() {
    if (!device) return null;
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <PermissionGate required={ADMIN_PERMISSION}>
            {device.administration.canAdminister && (
              <button
                type="button"
                className="cursor-pointer rounded-md bg-pilar-green px-3 py-2 text-sm font-semibold text-white hover:bg-pilar-green/90 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => setStoresModalOpen(true)}
                disabled={actionLoading}
              >
                Alterar lojas autorizadas
              </button>
            )}
          </PermissionGate>
        </div>
        <SimpleTable
          data={device.authorizedStores}
          columns={storeColumns}
          getRowKey={(row) => row.id}
          emptyMessage="Nenhuma loja autorizada encontrada."
          wrapperClassName="overflow-auto rounded-lg border border-neutral-200 dark:border-neutral-700"
        />
      </div>
    );
  }

  function credentialsTab() {
    if (!device) return null;
    const credentials = device.credentials;
    return (
      <div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <InfoField label="Quantidade total" value={credentials.total} />
          <InfoField label="Credenciais ativas" value={credentials.active} />
          <InfoField
            label="Credenciais expiradas"
            value={credentials.expired}
          />
          <InfoField
            label="Última emissão"
            value={formatDateTime(credentials.lastIssuedAt)}
          />
          <InfoField
            label="Última rotação"
            value={formatDateTime(credentials.lastRotatedAt)}
          />
          <InfoField
            label="Último incidente de reuso"
            value={formatDateTime(credentials.lastReuseIncidentAt)}
          />
        </div>
        <PermissionGate required={REVOKE_SESSIONS_PERMISSION}>
          {device.status === "ACTIVE" &&
            device.administration.canRevokeSessions && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  className="cursor-pointer rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-100"
                  onClick={() => setActionModal("revoke-sessions")}
                  disabled={actionLoading}
                >
                  Encerrar sessões do dispositivo
                </button>
              </div>
            )}
        </PermissionGate>
      </div>
    );
  }

  function auditTab() {
    if (!canAudit) {
      return (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800/40 dark:text-neutral-300">
          A permissão de consulta da auditoria do dispositivo não foi concedida.
        </div>
      );
    }
    return (
      <div className="flex min-h-[420px] flex-col gap-3">
        <form
          className="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 md:grid-cols-12 dark:border-neutral-700 dark:bg-neutral-800/30"
          onSubmit={(event) => {
            event.preventDefault();
            setAuditPage(1);
            void loadAudit(1, auditPageSize);
          }}
        >
          <div className="md:col-span-5">
            <DateRange
              start={auditInitialDate}
              end={auditFinalDate}
              onChange={({ start, end }) => {
                setAuditInitialDate(start);
                setAuditFinalDate(end);
              }}
              startKey="auditInitialDate"
              endKey="auditFinalDate"
              autoOrder
            />
          </div>
          <div className="md:col-span-4">
            <DefaultSelect
              label="Tipo de evento"
              value={auditEventType}
              options={AUDIT_EVENT_OPTIONS}
              onChangeValue={(value) => setAuditEventType(String(value))}
              paramKey="auditEventType"
            />
          </div>
          <div className="md:col-span-2">
            <DefaultSelect
              label="Ordem"
              value={auditSortDirection}
              options={[
                { value: "desc", label: "Mais recentes" },
                { value: "asc", label: "Mais antigos" },
              ]}
              onChangeValue={(value) =>
                setAuditSortDirection(String(value) as SortDirection)
              }
              paramKey="auditOrder"
            />
          </div>
          <div className="flex items-end md:col-span-1">
            <DefaultButton
              type="submit"
              className="w-full px-3 text-sm"
              disabled={auditLoading}
              iconLeft={<SearchIcon fontSize="small" />}
            >
              Consultar
            </DefaultButton>
          </div>
        </form>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
          <PaginationBar
            total={auditTotal}
            page={auditPage}
            pageSize={auditPageSize}
            loading={auditLoading}
            pageSizeOptions={[10, 20, 50, 100]}
            onPageChange={(nextPage) => {
              setAuditPage(nextPage);
              void loadAudit(nextPage, auditPageSize);
            }}
            onPageSizeChange={(nextPageSize) => {
              setAuditPageSize(nextPageSize);
              setAuditPage(1);
              void loadAudit(1, nextPageSize);
            }}
            className="border-b border-neutral-200 dark:border-neutral-700"
          />
          <SimpleTable
            data={auditRows}
            columns={auditColumns}
            loading={auditLoading}
            emptyMessage={
              auditError ??
              (auditLoaded
                ? "Nenhum evento encontrado no período."
                : "A auditoria ainda não foi consultada.")
            }
            stickyHeader
            getRowKey={(row) => row.id}
            wrapperClassName="min-h-[320px] flex-1 overflow-auto"
            tableClassName="min-w-[1250px] w-full text-sm"
          />
        </div>
      </div>
    );
  }

  function transmissionsTab() {
    if (!device) return null;
    if (!canReadLogs) {
      return (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800/40 dark:text-neutral-300">
          A permissão de consulta dos logs de transmissão mobile não foi
          concedida.
        </div>
      );
    }
    return (
      <DeviceTransmissionLogsPanel
        deviceInstallationId={device.installationId}
      />
    );
  }

  const tabContent = {
    summary: summaryTab,
    stores: storesTab,
    credentials: credentialsTab,
    audit: auditTab,
    transmissions: transmissionsTab,
  }[activeTab]();

  const content = (
    <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-3 p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
          onClick={() => navigate("/configuracoes/mobile/dispositivos")}
        >
          <ArrowBackIcon sx={{ fontSize: 18 }} />
          Voltar
        </button>
        {device && (
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
            <PermissionGate required={ADMIN_PERMISSION}>
              {device.administration.canAdminister &&
                device.status === "ACTIVE" && (
                  <button
                    type="button"
                    className="cursor-pointer rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-100"
                    onClick={() => setActionModal("revoke")}
                    disabled={actionLoading}
                  >
                    Revogar dispositivo
                  </button>
                )}
              {device.administration.canAdminister &&
                (device.status === "REVOKED" ||
                  device.status === "BLOCKED") && (
                  <button
                    type="button"
                    className={[
                      "cursor-pointer rounded-md px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50",
                      device.status === "BLOCKED"
                        ? "bg-amber-600 hover:bg-amber-500"
                        : "bg-pilar-green hover:bg-pilar-green/90",
                    ].join(" ")}
                    onClick={() => setActionModal("authorize")}
                    disabled={actionLoading}
                  >
                    {device.status === "BLOCKED"
                      ? "Autorizar dispositivo bloqueado"
                      : "Autorizar dispositivo"}
                  </button>
                )}
            </PermissionGate>
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
              disabled={actionLoading}
              onClick={() => {
                void refreshDevice()
                  .then(() => {
                    if (auditLoaded && canAudit) {
                      void loadAudit(auditPage, auditPageSize);
                    }
                    toast.success("Dados do dispositivo atualizados.");
                  })
                  .catch((cause) =>
                    toast.error(
                      cause instanceof Error
                        ? cause.message
                        : "Não foi possível atualizar os dados.",
                    ),
                  );
              }}
            >
              <RefreshIcon sx={{ fontSize: 17 }} />
              Atualizar
            </button>
            <div className="min-w-0 text-right">
              <h2 className="truncate text-lg font-semibold">{device.name}</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {device.deviceModel ?? "Modelo não informado"}
              </p>
            </div>
          </div>
        )}
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          {error}
        </div>
      ) : (
        <div className="relative flex min-h-[520px] flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
          <ContentLoader open={loading} label="Carregando dispositivo..." />
          <div className="flex flex-none gap-1 overflow-x-auto border-b border-neutral-200 p-2 dark:border-neutral-700">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={[
                  "whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition",
                  activeTab === tab.key
                    ? "bg-pilar-green text-white"
                    : "cursor-pointer text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800",
                ].join(" ")}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">{tabContent}</div>
        </div>
      )}

      <DeviceActionModal
        open={actionModal != null}
        action={actionModal ?? "revoke"}
        device={device}
        loading={actionLoading}
        onCancel={() => setActionModal(null)}
        onConfirm={confirmAction}
      />
      <EditDeviceStoresModal
        open={storesModalOpen}
        device={device}
        loading={actionLoading}
        onCancel={() => setStoresModalOpen(false)}
        onConfirm={confirmStores}
      />
    </div>
  );

  return (
    <Layout title="Detalhes do Dispositivo Mobile">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
