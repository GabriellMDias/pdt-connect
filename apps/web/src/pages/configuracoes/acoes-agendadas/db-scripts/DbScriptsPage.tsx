/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../../../components/Layout";
import PermissionGate from "../../../../components/PermissionGate";
import Tag from "../../../../components/Tag";
import { GridForm, type Column } from "../../../../components/crud/GridForm";
import { useAuth } from "../../../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../../../services/permission";
import { dbScriptsApi } from "./api";
import DbScriptForm from "./components/DbScriptForm";
import { scheduleToText } from "./helpers";
import { useDbScriptsCrud } from "./hooks/useDbScriptsCrud";
import type { CreateDbScriptDto, DbScript, UpdateDbScriptDto } from "./types";

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function scheduleTypeLabel(type: DbScript["scheduleType"]) {
  switch (type) {
    case "CRON":
      return "CRON";
    case "INTERVAL":
      return "Intervalo";
    case "DAILY_AT":
      return "Diario";
    case "WEEKLY_AT":
      return "Semanal";
    default:
      return type;
  }
}

function tagClassName(tone: "success" | "danger" | "neutral" | "info" | "warning") {
  switch (tone) {
    case "success":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "danger":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    case "info":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "warning":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function BooleanTag({ value }: { value?: boolean | null }) {
  return (
    <Tag className={tagClassName(value ? "success" : "neutral")}>
      {value ? "Sim" : "Nao"}
    </Tag>
  );
}

export default function DbScriptsPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(() => (permissions ?? []) as PermissionBag, [permissions]);
  const isAdmin = userId === 0;
  const navigate = useNavigate();

  const { fetchAll, createItem, updateItem, deleteItem } = useDbScriptsCrud(token);
  const [runningScriptId, setRunningScriptId] = useState<number | null>(null);

  const columns: Column<DbScript>[] = useMemo(() => [
    {
      key: "id",
      header: "ID",
      width: "78px",
      align: "right",
      sortable: true,
      sortAccessor: (row) => row.id,
    },
    {
      key: "name",
      header: "Script",
      width: "300px",
      sortable: true,
      sortAccessor: (row) => row.name,
      render: (row) => (
        <div className="min-w-0 leading-tight">
          <div className="font-semibold text-neutral-800 dark:text-neutral-100">{row.name}</div>
          {row.description ? (
            <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">{row.description}</div>
          ) : null}
        </div>
      ),
      overflow: "wrap",
    },
    {
      key: "enabled",
      header: "Ativo",
      width: "105px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.enabled ? 1 : 0),
      render: (row) => <BooleanTag value={row.enabled} />,
    },
    {
      key: "notificarSucesso",
      header: "Notif. sucesso",
      width: "145px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.notificarSucesso ? 1 : 0),
      render: (row) => <BooleanTag value={row.notificarSucesso} />,
    },
    {
      key: "notificarFalha",
      header: "Notif. falha",
      width: "135px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.notificarFalha ? 1 : 0),
      render: (row) => <BooleanTag value={row.notificarFalha} />,
    },
    {
      key: "scheduleType",
      header: "Tipo",
      width: "125px",
      sortable: true,
      sortAccessor: (row) => scheduleTypeLabel(row.scheduleType),
      render: (row) => <Tag className={tagClassName("info")}>{scheduleTypeLabel(row.scheduleType)}</Tag>,
    },
    {
      key: "schedule",
      header: "Agendamento",
      width: "360px",
      sortable: true,
      sortAccessor: (row) => scheduleToText(row),
      render: (row) => <span className="text-sm text-neutral-700 dark:text-neutral-200">{scheduleToText(row)}</span>,
      overflow: "wrap",
    },
    {
      key: "wrapInTransaction",
      header: "Transacao",
      width: "120px",
      align: "center",
      sortable: true,
      sortAccessor: (row) => (row.wrapInTransaction ? 1 : 0),
      render: (row) => <BooleanTag value={row.wrapInTransaction} />,
    },
    {
      key: "timeoutSec",
      header: "Timeout",
      width: "110px",
      align: "right",
      sortable: true,
      sortAccessor: (row) => Number(row.timeoutSec ?? 0),
      render: (row) => (row.timeoutSec ? `${row.timeoutSec}s` : "-"),
    },
    {
      key: "updatedAt",
      header: "Atualizado em",
      width: "175px",
      sortable: true,
      sortAccessor: (row) => row.updatedAt ?? "",
      render: (row) => formatDateTime(row.updatedAt),
    },
  ], []);

  const canCreate = isAdmin || hasPermission(perms, "dbScripts:incluir");
  const canEdit = isAdmin ? (() => true) : (() => hasPermission(perms, "dbScripts:editar"));
  const canDelete = isAdmin ? (() => false) : (() => hasPermission(perms, "dbScripts:excluir"));
  const canViewLogs = isAdmin || hasPermission(perms, "dbScripts:consultar");
  const canRunNow = isAdmin || hasPermission(perms, "dbScripts:executar");

  const runNow = async (row: DbScript) => {
    if (runningScriptId === row.id) return;

    setRunningScriptId(row.id);
    try {
      await dbScriptsApi.runNow(row.id, token);
      toast.success("Execucao manual enviada.", {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
    } catch (err: any) {
      toast.error(`Falha ao executar: ${err?.message ?? err}`, {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        pauseOnHover: true,
        draggable: true,
        theme: "dark",
      });
    } finally {
      setRunningScriptId(null);
    }
  };

  const grid = (
    <GridForm<DbScript, CreateDbScriptDto, UpdateDbScriptDto>
      title="Scripts BD configurados"
      idOf={(row) => row.id}
      columns={columns}
      fetchAll={async () => fetchAll()}
      createItem={createItem}
      updateItem={updateItem}
      deleteItem={deleteItem}
      renderForm={(props: any) => {
        const initial = props.initial
          ? { ...props.initial, description: props.initial.description ?? undefined }
          : undefined;
        return <DbScriptForm {...props} initial={initial} />;
      }}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
      defaultSort={{ key: "name", direction: "asc" }}
      searchPlaceholder="Buscar por nome, descricao, SQL ou agendamento..."
      actionsForRow={(row) => {
        if (!row) return [];
        const items = [];

        if (canViewLogs) {
          items.push({
            key: "logs",
            label: "Visualizar logs",
            onClick: () => navigate(`/configuracoes/acoesagendadas/db-scripts/${row.id}/runs`),
          });
        }

        if (canRunNow) {
          items.push({
            key: "run",
            label: runningScriptId === row.id ? "Executando..." : "Executar agora",
            disabled: runningScriptId === row.id,
            onClick: async () => runNow(row),
          });
        }

        return items;
      }}
    />
  );

  return (
    <Layout title="Acoes agendadas">
      {isAdmin ? (
        grid
      ) : (
        <PermissionGate required="dbScripts:consultar">{grid}</PermissionGate>
      )}
    </Layout>
  );
}
