import AddIcon from "@mui/icons-material/Add";
import DesignServicesIcon from "@mui/icons-material/DesignServices";
import EditIcon from "@mui/icons-material/Edit";
import LinkIcon from "@mui/icons-material/Link";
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
import { reportBuilderApi } from "./api";
import type { DataSource, ReportSummary } from "./types";
import ReportLaunchersDialog from "./components/ReportLaunchersDialog";
import ReportDialog from "./components/ReportDialog";

const emptyForm = () => ({
  key: "",
  name: "",
  description: "",
  dataSource: "VRMASTER" as DataSource,
  controlAccess: false,
  active: true,
});

export default function ReportCatalogPage() {
  const { token, permissions, userId } = useAuth();
  const navigate = useNavigate();
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ReportSummary | null>(null);
  const [launcherReport, setLauncherReport] = useState<ReportSummary | null>(
    null,
  );
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const request = useRef<AbortController | null>(null);
  const canMaintain =
    userId === 0 ||
    hasPermission((permissions ?? []) as PermissionBag, "reports:manter");
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    try {
      const result = await reportBuilderApi.list(token, controller.signal);
      if (!controller.signal.aborted) setReports(result);
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Falha ao carregar relatórios.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [token]);
  useEffect(() => {
    setReports([]);
    void load();
    return () => request.current?.abort();
  }, [load]);
  const edit = (report?: ReportSummary) => {
    setEditing(report ?? null);
    setForm(
      report
        ? {
            key: report.key,
            name: report.name,
            description: report.description ?? "",
            dataSource: report.dataSource,
            active: report.active,
            controlAccess: report.controlAccess,
          }
        : emptyForm(),
    );
    setOpen(true);
  };
  const save = async () => {
    if (savingRef.current || !canMaintain || !form.name.trim()) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (editing) {
        await reportBuilderApi.update(token, editing.id, {
          name: form.name.trim(),
          description: form.description,
          active: form.active,
          controlAccess: form.controlAccess,
        });
        window.dispatchEvent(new Event("report-launchers:changed"));
        setOpen(false);
        await load();
        toast.success("Relatório atualizado.");
      } else {
        const created = await reportBuilderApi.create(token, {
          key: form.key,
          name: form.name.trim(),
          description: form.description,
          dataSource: form.dataSource,
          controlAccess: form.controlAccess,
        });
        setOpen(false);
        navigate("/configuracoes/relatorios/" + created.id + "/designer");
      }
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : "Falha ao salvar relatório.",
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  return (
    <Layout title="Relatórios">
      <div className="flex h-full min-h-0 min-w-0 flex-col gap-3 text-neutral-900 dark:text-neutral-100">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <span role="status" className="text-sm text-neutral-500">
            {loading
              ? "Carregando..."
              : reports.length +
                " relatório" +
                (reports.length === 1 ? "" : "s")}
          </span>
          {canMaintain && (
            <DefaultButton iconLeft={<AddIcon />} onClick={() => edit()}>
              Novo relatório
            </DefaultButton>
          )}
        </div>
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200"
          >
            <span>{error}</span>
            <DefaultButton variant="secondary" onClick={() => void load()}>
              Tentar novamente
            </DefaultButton>
          </div>
        )}
        <SimpleTable
          data={reports}
          getRowKey={(report) => report.id}
          loading={loading && !reports.length}
          stickyHeader
          wrapperClassName="min-h-0 flex-1 overflow-auto border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900"
          tableClassName="w-full min-w-[720px] text-left text-sm"
          emptyMessage={
            error
              ? "Não foi possível carregar os relatórios."
              : "Nenhum relatório cadastrado."
          }
          columns={[
            {
              key: "name",
              field: "name",
              header: "Relatório",
              sortable: true,
              cell: (report) => (
                <div>
                  <div className="font-medium">{report.name}</div>
                  {report.description && (
                    <div
                      className="max-w-md truncate text-xs text-neutral-500"
                      title={report.description}
                    >
                      {report.description}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "dataSource",
              header: "Fonte",
              cell: (report) =>
                report.dataSource === "VRMASTER" ? "VRMaster" : "PDT Connect",
            },
            {
              key: "versions",
              header: "Versões",
              cell: (report) => (
                <div className="space-y-1 text-xs">
                  <div>
                    {report.draftVersion
                      ? "Rascunho v" + report.draftVersion.version
                      : "Sem rascunho"}
                  </div>
                  <div>
                    {report.publishedVersion
                      ? "Publicado v" + report.publishedVersion.version
                      : "Não publicado"}
                  </div>
                </div>
              ),
            },
            {
              key: "active",
              header: "Estado",
              cell: (report) => (report.active ? "Ativo" : "Inativo"),
            },
            {
              key: "access",
              header: "Acesso",
              cell: (report) =>
                report.controlAccess ? "Permissão específica" : "Padrão",
            },
            ...(canMaintain
              ? [
                  {
                    key: "actions",
                    header: "Ações",
                    cell: (report: ReportSummary) => (
                      <div className="flex gap-1">
                        <DefaultButton
                          variant="secondary"
                          className="!p-2"
                          title="Abrir Designer"
                          aria-label={"Designer de " + report.name}
                          onClick={() =>
                            navigate(
                              "/configuracoes/relatorios/" +
                                report.id +
                                "/designer",
                            )
                          }
                        >
                          <DesignServicesIcon fontSize="small" />
                        </DefaultButton>
                        <DefaultButton
                          variant="secondary"
                          className="!p-2"
                          title="Editar relatório"
                          aria-label={"Editar " + report.name}
                          onClick={() => edit(report)}
                        >
                          <EditIcon fontSize="small" />
                        </DefaultButton>
                        <DefaultButton
                          variant="secondary"
                          className="!p-2"
                          title="Acessos pelo menu"
                          aria-label={"Acessos de " + report.name}
                          onClick={() => setLauncherReport(report)}
                        >
                          <LinkIcon fontSize="small" />
                        </DefaultButton>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {open && canMaintain && (
        <ReportDialog
          title={editing ? "Editar relatório" : "Novo relatório"}
          busy={saving}
          onClose={() => setOpen(false)}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
              <DefaultInput
                label="Nome"
                aria-label="Nome"
                value={form.name}
                required
                autoFocus
                maxLength={160}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
              <DefaultInput
                label="Chave"
                aria-label="Chave"
                value={form.key}
                required
                disabled={Boolean(editing)}
                pattern="[a-z][a-z0-9-]{2,79}"
                maxLength={80}
                title="De 3 a 80 caracteres: letras minúsculas, números e hífen. Comece com uma letra."
                onChange={(event) =>
                  setForm({ ...form, key: event.target.value })
                }
              />
              <div className="sm:col-span-2">
                <DefaultInput
                  label="Descrição"
                  value={form.description}
                  maxLength={2000}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                />
              </div>
              <DefaultSelect
                label="Fonte"
                aria-label="Fonte"
                value={form.dataSource}
                disabled={Boolean(editing)}
                syncUrl={false}
                options={[
                  { value: "VRMASTER", label: "VRMaster" },
                  { value: "PDT_CONNECT", label: "PDT Connect" },
                ]}
                onChange={(event) =>
                  setForm({
                    ...form,
                    dataSource: event.target.value as DataSource,
                  })
                }
              />
              <div className="flex flex-col justify-center gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.controlAccess}
                    onChange={(event) =>
                      setForm({ ...form, controlAccess: event.target.checked })
                    }
                  />
                  Exigir permissão específica
                </label>
                {editing && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(event) =>
                        setForm({ ...form, active: event.target.checked })
                      }
                    />
                    Ativo
                  </label>
                )}
              </div>
            </fieldset>
            <div className="mt-5 flex justify-end gap-2">
              <DefaultButton
                type="button"
                disabled={saving}
                variant="secondary"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton
                type="submit"
                disabled={saving || !form.name.trim()}
              >
                {saving ? "Salvando..." : editing ? "Salvar" : "Criar"}
              </DefaultButton>
            </div>
          </form>
        </ReportDialog>
      )}
      {launcherReport && (
        <ReportLaunchersDialog
          key={launcherReport.id}
          report={launcherReport}
          token={token}
          onClose={() => setLauncherReport(null)}
        />
      )}
    </Layout>
  );
}
