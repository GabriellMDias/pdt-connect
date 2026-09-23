import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import SimpleTable from "../../../components/table/SimpleTable";
import { reportLaunchersApi } from "../api";
import {
  reportLauncherIcons,
  reportLauncherMenuTargets,
} from "../launcher-menu";
import type { ReportLauncher, ReportSummary } from "../types";
import ReportDialog from "./ReportDialog";

type LauncherForm = {
  label: string;
  description: string;
  parentMenuKey: string;
  iconKey: string;
  sortOrder: string;
  enabled: boolean;
  keywords: string;
  parameterPreset: string;
};

const emptyForm = (report: ReportSummary): LauncherForm => ({
  label: report.name,
  description: report.description ?? "",
  parentMenuKey: "settings.reports",
  iconKey: "assessment",
  sortOrder: "0",
  enabled: true,
  keywords: "",
  parameterPreset: "{}",
});

export default function ReportLaunchersDialog({
  report,
  token,
  onClose,
}: {
  report: ReportSummary;
  token?: string | null;
  onClose: () => void;
}) {
  const [items, setItems] = useState<ReportLauncher[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<LauncherForm>(() => emptyForm(report));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleting, setDeleting] = useState<ReportLauncher | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  const mutationInProgress = useRef(false);

  const load = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const next = await reportLaunchersApi.list(
        token,
        report.id,
        controller.signal,
      );
      if (!controller.signal.aborted) setItems(next);
    } catch (error) {
      if (!controller.signal.aborted)
        setLoadError(message(error, "Falha ao carregar Launchers."));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [report.id, token]);

  useEffect(() => {
    setItems([]);
    setEditorOpen(false);
    setDeleting(null);
    void load();
    return () => listRequest.current?.abort();
  }, [load]);

  const startNew = () => {
    setEditingId(null);
    setForm(emptyForm(report));
    setEditorOpen(true);
  };

  const startEdit = (launcher: ReportLauncher) => {
    setEditingId(launcher.id);
    setEditorOpen(true);
    setForm({
      label: launcher.label,
      description: launcher.description ?? "",
      parentMenuKey: launcher.parentMenuKey,
      iconKey: launcher.iconKey ?? "assessment",
      sortOrder: String(launcher.sortOrder),
      enabled: launcher.enabled,
      keywords: launcher.keywords.join(", "),
      parameterPreset: JSON.stringify(launcher.parameterPreset ?? {}, null, 2),
    });
  };

  const save = async () => {
    if (mutationInProgress.current || !form.label.trim()) return;
    let preset: Record<string, unknown>;
    try {
      const parsed = JSON.parse(form.parameterPreset || "{}");
      if (!parsed || Array.isArray(parsed) || typeof parsed !== "object")
        throw new Error();
      preset = parsed as Record<string, unknown>;
    } catch {
      toast.error("O preset de parâmetros deve ser um objeto JSON válido.");
      return;
    }
    mutationInProgress.current = true;
    setSaving(true);
    const body = {
      label: form.label.trim(),
      description: form.description.trim() || null,
      parentMenuKey: form.parentMenuKey,
      iconKey: form.iconKey || null,
      sortOrder: Number(form.sortOrder) || 0,
      enabled: form.enabled,
      keywords: form.keywords
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      parameterPreset: preset,
    };
    try {
      if (editingId) {
        await reportLaunchersApi.update(token, report.id, editingId, body);
        toast.success("Launcher atualizado.");
      } else {
        await reportLaunchersApi.create(token, report.id, body);
        toast.success("Launcher criado.");
      }
      notifyMenuChanged();
      setEditorOpen(false);
      await load();
    } catch (error) {
      toast.error(message(error, "Falha ao salvar Launcher."));
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  };

  const toggle = async (launcher: ReportLauncher) => {
    if (mutationInProgress.current) return;
    mutationInProgress.current = true;
    setSaving(true);
    try {
      await reportLaunchersApi.update(token, report.id, launcher.id, {
        enabled: !launcher.enabled,
      });
      notifyMenuChanged();
      await load();
    } catch (error) {
      toast.error(message(error, "Falha ao alterar Launcher."));
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  };

  const remove = async (launcher: ReportLauncher) => {
    if (mutationInProgress.current) return;
    mutationInProgress.current = true;
    setSaving(true);
    try {
      await reportLaunchersApi.remove(token, report.id, launcher.id);
      notifyMenuChanged();
      setDeleting(null);
      toast.success("Launcher excluído.");
      await load();
    } catch (error) {
      toast.error(message(error, "Falha ao excluir Launcher."));
    } finally {
      mutationInProgress.current = false;
      setSaving(false);
    }
  };

  return (
    <ReportDialog
      title={`Launchers · ${report.name}`}
      onClose={onClose}
      busy={saving}
      nestedDialog={editorOpen || Boolean(deleting)}
    >
      <section className="min-w-0 space-y-3 p-5">
        <div className="flex justify-end">
          <DefaultButton
            iconLeft={<AddIcon />}
            onClick={startNew}
            disabled={saving}
          >
            Novo Launcher
          </DefaultButton>
        </div>
        {!report.publishedVersion && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
            Os Launchers só aparecerão no menu depois da publicação do
            relatório.
          </div>
        )}
        {loadError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300"
          >
            {loadError}
            <DefaultButton
              variant="secondary"
              onClick={() => void load()}
              disabled={loading}
            >
              Tentar novamente
            </DefaultButton>
          </div>
        )}
        {loading && items.length > 0 && (
          <p role="status" className="text-sm text-neutral-500">
            Atualizando...
          </p>
        )}
        <SimpleTable<ReportLauncher>
          data={items}
          loading={loading && items.length === 0}
          emptyMessage={
            loadError
              ? "Não foi possível carregar os Launchers."
              : "Este relatório ainda não possui Launchers."
          }
          getRowKey={(item) => item.id}
          wrapperClassName="max-h-[60vh] overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
          stickyHeader
          columns={[
            {
              key: "label",
              header: "Nome no menu",
              field: "label",
              sortable: true,
              overflow: "wrap",
            },
            {
              key: "menu",
              header: "Destino",
              cell: (item) =>
                reportLauncherMenuTargets
                  .find((target) => target.key === item.parentMenuKey)
                  ?.path.join(" › ") ?? item.parentMenuKey,
              overflow: "wrap",
            },
            {
              key: "order",
              header: "Ordem",
              field: "sortOrder",
              sortable: true,
            },
            {
              key: "status",
              header: "Status",
              cell: (item) => (item.enabled ? "Ativo" : "Inativo"),
            },
            {
              key: "actions",
              header: "Ações",
              cell: (item) => (
                <div className="flex gap-1">
                  <IconButton
                    label={`Editar ${item.label}`}
                    disabled={saving}
                    onClick={() => startEdit(item)}
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    label={`${item.enabled ? "Desativar" : "Ativar"} ${item.label}`}
                    disabled={saving}
                    onClick={() => void toggle(item)}
                  >
                    <PowerSettingsNewIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    label={`Excluir ${item.label}`}
                    disabled={saving}
                    onClick={() => setDeleting(item)}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </div>
              ),
            },
          ]}
        />
      </section>
      {editorOpen && (
        <ReportDialog
          title={editingId ? "Editar Launcher" : "Novo Launcher"}
          onClose={() => setEditorOpen(false)}
          busy={saving}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={saving} className="space-y-4 p-5">
              <DefaultInput
                label="Nome no menu"
                aria-label="Nome no menu"
                value={form.label}
                maxLength={160}
                onChange={(event) =>
                  setForm({ ...form, label: event.target.value })
                }
              />
              <DefaultInput
                label="Descrição"
                aria-label="Descrição"
                value={form.description}
                maxLength={2000}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />

              <fieldset>
                <legend className="mb-2 text-sm font-medium">
                  Destino no menu
                </legend>
                <div className="space-y-1 rounded-xl border border-neutral-200 p-2 dark:border-neutral-700">
                  {reportLauncherMenuTargets.map((target) => (
                    <label
                      key={target.key}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                        target.path.length > 1 ? "ml-5" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="parentMenuKey"
                        checked={form.parentMenuKey === target.key}
                        onChange={() =>
                          setForm({ ...form, parentMenuKey: target.key })
                        }
                      />
                      {target.path.join(" › ")}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid grid-cols-2 gap-3">
                <DefaultSelect
                  label="Ícone"
                  aria-label="Ícone"
                  value={form.iconKey}
                  syncUrl={false}
                  options={reportLauncherIcons.map((icon) => ({
                    value: icon.key,
                    label: icon.label,
                  }))}
                  onChangeValue={(value) =>
                    setForm({ ...form, iconKey: String(value) })
                  }
                />
                <DefaultInput
                  label="Ordem"
                  aria-label="Ordem"
                  type="number"
                  min={-10000}
                  max={10000}
                  value={form.sortOrder}
                  onChange={(event) =>
                    setForm({ ...form, sortOrder: event.target.value })
                  }
                />
              </div>
              <DefaultInput
                label="Palavras-chave (separadas por vírgula)"
                aria-label="Palavras-chave (separadas por vírgula)"
                value={form.keywords}
                onChange={(event) =>
                  setForm({ ...form, keywords: event.target.value })
                }
              />
              <label className="block text-sm">
                <span className="mb-1 block font-medium">
                  Preset de parâmetros (JSON)
                </span>
                <textarea
                  rows={5}
                  value={form.parameterPreset}
                  onChange={(event) =>
                    setForm({ ...form, parameterPreset: event.target.value })
                  }
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-sm dark:border-neutral-700 dark:bg-neutral-950"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(event) =>
                    setForm({ ...form, enabled: event.target.checked })
                  }
                />
                Launcher ativo
              </label>
              <div className="flex justify-end gap-2">
                <DefaultButton
                  type="button"
                  variant="secondary"
                  onClick={() => setEditorOpen(false)}
                >
                  Cancelar
                </DefaultButton>
                <DefaultButton
                  type="submit"
                  disabled={!form.label.trim() || saving}
                >
                  {saving ? "Salvando..." : "Salvar Launcher"}
                </DefaultButton>
              </div>
            </fieldset>
          </form>
        </ReportDialog>
      )}
      {deleting && (
        <ReportDialog
          title="Excluir Launcher"
          onClose={() => setDeleting(null)}
          busy={saving}
        >
          <div className="space-y-4 p-5">
            <p>Excluir o Launcher “{deleting.label}”?</p>
            <div className="flex justify-end gap-2">
              <DefaultButton
                variant="secondary"
                disabled={saving}
                onClick={() => setDeleting(null)}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton
                disabled={saving}
                onClick={() => void remove(deleting)}
              >
                {saving ? "Excluindo..." : "Excluir"}
              </DefaultButton>
            </div>
          </div>
        </ReportDialog>
      )}
    </ReportDialog>
  );
}

function IconButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg border border-neutral-200 p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
    >
      {children}
    </button>
  );
}

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function notifyMenuChanged() {
  window.dispatchEvent(new Event("report-launchers:changed"));
}
