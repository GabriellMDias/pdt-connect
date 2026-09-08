import AddLinkIcon from "@mui/icons-material/AddLink";
import RefreshIcon from "@mui/icons-material/Refresh";
import SettingsIcon from "@mui/icons-material/Settings";
import TvIcon from "@mui/icons-material/Tv";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../components/Layout";
import PermissionGate from "../../../components/PermissionGate";
import Tag from "../../../components/Tag";
import DefaultButton from "../../../components/inputs/DefaultButton";
import ContentLoader from "../../../components/loading/ContentLoader";
import SimpleTable, {
  type Column,
} from "../../../components/table/SimpleTable";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { displaysApi } from "./api";
import {
  connectionClassName,
  connectionLabel,
  formatPercentage,
  storageHealthClassName,
} from "./diagnostics-presentation";
import DisplayPairingModal from "./DisplayPairingModal";
import type { DisplayListItem, DisplayStatus } from "./types";

const VIEW_PERMISSION = "displays:consultar";
const LINK_PERMISSION = "displays:vincular";

function formatDateTime(value: string | null) {
  return value ? new Date(value).toLocaleString("pt-BR") : "-";
}

function statusLabel(status: DisplayStatus) {
  if (status === "LINKED") return "Vinculado";
  if (status === "PENDING") return "Aguardando vínculo";
  if (status === "UNLINKED") return "Desvinculado";
  return "Código expirado";
}

function statusClassName(status: DisplayStatus) {
  if (status === "LINKED") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
  }
  if (status === "PENDING") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
  }
  if (status === "UNLINKED") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200";
  }
  return "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-300";
}

export default function DisplaysPage() {
  const navigate = useNavigate();
  const { token, permissions, userId } = useAuth();
  const [rows, setRows] = useState<DisplayListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pairingOpen, setPairingOpen] = useState(false);
  const permissionBag = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const canLink = userId === 0 || hasPermission(permissionBag, LINK_PERMISSION);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await displaysApi.list(token));
    } catch (cause) {
      setRows([]);
      const message =
        cause instanceof Error
          ? cause.message
          : "Não foi possível consultar os Displays.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: Column<DisplayListItem>[] = useMemo(
    () => [
      {
        key: "name",
        header: "Nome",
        width: 260,
        sortable: true,
        cell: (row) => (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pilar-green/10 text-pilar-green dark:bg-emerald-400/10 dark:text-emerald-300">
              <TvIcon fontSize="small" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {row.name || "Display sem nome"}
              </p>
              <p className="truncate font-mono text-xs text-neutral-500 dark:text-neutral-400">
                {row.deviceIdentifierMasked}
              </p>
            </div>
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
        width: 180,
        sortable: true,
        cell: (row) => (
          <div className="flex flex-col items-start gap-1.5">
            <Tag className={statusClassName(row.status)}>
              {statusLabel(row.status)}
            </Tag>
            <Tag
              className={connectionClassName(
                row.diagnostics?.connectionStatus ?? "OFFLINE",
              )}
            >
              {connectionLabel(row.diagnostics?.connectionStatus ?? "OFFLINE")}
            </Tag>
          </div>
        ),
      },
      {
        key: "appVersion",
        header: "Aplicativo",
        width: 150,
        cell: (row) =>
          row.diagnostics?.appVersion ? (
            <div>
              <p className="font-medium">v{row.diagnostics.appVersion}</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Build {row.diagnostics.appBuild ?? "-"}
              </p>
            </div>
          ) : (
            "-"
          ),
      },
      {
        key: "storageFreePercentage",
        header: "Armazenamento",
        width: 170,
        cell: (row) => (
          <Tag
            className={storageHealthClassName(
              row.diagnostics?.storageHealth ?? "UNKNOWN",
            )}
          >
            {row.diagnostics?.storageFreePercentage === null ||
            row.diagnostics?.storageFreePercentage === undefined
              ? "Sem dados"
              : `${formatPercentage(row.diagnostics.storageFreePercentage)} livre`}
          </Tag>
        ),
      },
      {
        key: "linkedAt",
        header: "Data de vinculação",
        width: 210,
        sortable: true,
        cell: (row) => formatDateTime(row.linkedAt),
      },
      {
        key: "lastSeenAt",
        header: "Último acesso",
        width: 210,
        sortable: true,
        cell: (row) => formatDateTime(row.lastSeenAt),
      },
      {
        key: "createdAt",
        header: "Solicitado em",
        width: 210,
        sortable: true,
        cell: (row) => formatDateTime(row.createdAt),
      },
      {
        key: "actions",
        header: "Configuração",
        width: 150,
        cell: (row) => (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-800"
            onClick={(event) => {
              event.stopPropagation();
              navigate(`/configuracoes/displays/${row.id}`);
            }}
          >
            <SettingsIcon fontSize="small" />
            Abrir
          </button>
        ),
      },
    ],
    [navigate],
  );

  const content = (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col gap-4 overflow-hidden p-4 text-neutral-800 dark:text-neutral-100 md:p-6">
      <section className="flex flex-none flex-col gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <div>
          <h2 className="text-lg font-semibold">Displays cadastrados</h2>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Vincule televisões usando o código temporário exibido no aparelho.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <DefaultButton
            type="button"
            variant="secondary"
            className="border border-neutral-300 text-sm dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            onClick={() => void load()}
            disabled={loading}
            iconLeft={<RefreshIcon fontSize="small" />}
          >
            Atualizar
          </DefaultButton>
          {canLink && (
            <DefaultButton
              type="button"
              className="text-sm"
              onClick={() => setPairingOpen(true)}
              iconLeft={<AddLinkIcon fontSize="small" />}
            >
              Vincular Display
            </DefaultButton>
          )}
        </div>
      </section>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
        <ContentLoader open={loading} label="Consultando Displays..." />
        <SimpleTable
          data={rows}
          columns={columns}
          loading={loading}
          emptyMessage={error ?? "Nenhum Display encontrado."}
          stickyHeader
          getRowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/configuracoes/displays/${row.id}`)}
          onRowKeyDown={(row, _index, event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              navigate(`/configuracoes/displays/${row.id}`);
            }
          }}
          rowTabIndex={() => 0}
          wrapperClassName="h-full min-h-0 overflow-auto bg-white dark:bg-pilar-default-bg-dark"
          tableClassName="min-w-[1300px] w-full border-collapse text-left text-sm"
          headerWrapperClassName="bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
          rowClassName={() =>
            "cursor-pointer text-neutral-700 hover:bg-neutral-50 focus:bg-neutral-50 focus:outline-none dark:text-neutral-100 dark:hover:bg-neutral-800/60 dark:focus:bg-neutral-800/60"
          }
        />
      </div>

      <DisplayPairingModal
        open={pairingOpen}
        token={token}
        onClose={() => setPairingOpen(false)}
        onLinked={() => {
          setPairingOpen(false);
          void load();
        }}
      />
    </div>
  );

  return (
    <Layout title="Displays">
      {userId === 0 ? (
        content
      ) : (
        <PermissionGate required={VIEW_PERMISSION}>{content}</PermissionGate>
      )}
    </Layout>
  );
}
