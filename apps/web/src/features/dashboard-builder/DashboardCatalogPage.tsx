import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import SimpleTable from "../../components/table/SimpleTable";
import { useAuth } from "../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../services/permission";
import { dashboardRequest, type Dashboard } from "./api";
import DashboardDialog from "./DashboardDialog";

export default function DashboardCatalogPage() {
  const { token, userId, permissions } = useAuth();
  const navigate = useNavigate();
  const canEdit =
    userId === 0 ||
    hasPermission((permissions ?? []) as PermissionBag, "dashboards:manter");
  const [items, setItems] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [source, setSource] = useState("VRMASTER");
  const load = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await dashboardRequest<Dashboard[]>(
        token,
        "dashboards",
        "GET",
        undefined,
        controller.signal,
      );
      if (!controller.signal.aborted) setItems(result);
    } catch (e) {
      if (!controller.signal.aborted) {
        setLoadError(
          e instanceof Error ? e.message : "Falha ao carregar dashboards.",
        );
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [token]);
  useEffect(() => {
    setItems([]);
    void load();
    return () => requestRef.current?.abort();
  }, [load]);
  const create = async () => {
    if (saving || !canEdit) return;
    setSaving(true);
    try {
      const created = await dashboardRequest<Dashboard>(
        token,
        "dashboards",
        "POST",
        { key, name, dataSource: source, controlAccess: true },
      );
      navigate(`/configuracoes/dashboards/${created.id}/editor`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao criar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Layout title="Construtor de Dashboards">
      <div className="flex h-full min-h-0 flex-col gap-3 text-neutral-900 dark:text-neutral-100">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <span
            className="text-sm text-neutral-500 dark:text-neutral-400"
            role="status"
          >
            {loading
              ? "Carregando..."
              : `${items.length} dashboard${items.length === 1 ? "" : "s"}`}
          </span>
          {canEdit && (
            <DefaultButton
              iconLeft={<AddIcon fontSize="small" />}
              onClick={() => {
                setName("");
                setKey("");
                setSource("VRMASTER");
                setOpen(true);
              }}
            >
              Novo dashboard
            </DefaultButton>
          )}
        </div>
        {loadError && (
          <div
            role="alert"
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
          >
            <span>{loadError}</span>
            <DefaultButton
              variant="secondary"
              onClick={() => void load()}
              disabled={loading}
            >
              Tentar novamente
            </DefaultButton>
          </div>
        )}
        <SimpleTable
          data={items}
          loading={loading && items.length === 0}
          getRowKey={(dashboard) => dashboard.id}
          stickyHeader
          wrapperClassName="min-h-0 flex-1 overflow-auto border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900"
          tableClassName="w-full min-w-[560px] text-left text-sm"
          headerWrapperClassName="bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
          emptyMessage={
            loadError
              ? "Não foi possível carregar os dashboards."
              : "Nenhum dashboard cadastrado."
          }
          columns={[
            { key: "name", field: "name", header: "Dashboard", sortable: true },
            {
              key: "dataSource",
              header: "Fonte",
              cell: (d) =>
                d.dataSource === "VRMASTER" ? "VRMaster" : "PDT Connect",
            },
            {
              key: "status",
              header: "Estado",
              cell: (d) => (d.active ? "Ativo" : "Inativo"),
            },
            {
              key: "version",
              header: "Publicação",
              cell: (d) =>
                d.versions?.find((v) => v.status === "PUBLISHED")
                  ? "Publicado"
                  : "Rascunho",
            },
            ...(canEdit
              ? [
                  {
                    key: "actions",
                    header: "Ações",
                    cell: (d: Dashboard) => (
                      <DefaultButton
                        variant="secondary"
                        className="!px-2 !py-1 text-sm"
                        iconLeft={<EditIcon fontSize="small" />}
                        aria-label={`Editar ${d.name}`}
                        onClick={() =>
                          navigate(`/configuracoes/dashboards/${d.id}/editor`)
                        }
                      >
                        Editar
                      </DefaultButton>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {open && canEdit && (
        <DashboardDialog
          title="Novo dashboard"
          busy={saving}
          onClose={() => setOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <DefaultInput
                  label="Nome"
                  aria-label="Nome"
                  value={name}
                  required
                  autoFocus
                  maxLength={160}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <DefaultInput
                label="Chave"
                aria-label="Chave"
                value={key}
                required
                pattern="[a-z][a-z0-9-]{2,79}"
                maxLength={80}
                title="De 3 a 80 caracteres: letras minúsculas, números e hífen. Comece com uma letra."
                onChange={(e) => setKey(e.target.value)}
              />
              <DefaultSelect
                label="Fonte"
                aria-label="Fonte"
                value={source}
                syncUrl={false}
                onChange={(e) => setSource(e.target.value)}
                options={[
                  { value: "VRMASTER", label: "VRMaster" },
                  { value: "PDT_CONNECT", label: "PDT Connect" },
                ]}
              />
            </fieldset>
            <div className="mt-5 flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-700">
              <DefaultButton
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton type="submit" disabled={saving}>
                {saving ? "Criando..." : "Criar"}
              </DefaultButton>
            </div>
          </form>
        </DashboardDialog>
      )}
    </Layout>
  );
}
