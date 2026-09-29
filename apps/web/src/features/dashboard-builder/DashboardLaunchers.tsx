import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import SimpleTable from "../../components/table/SimpleTable";
import { useAuth } from "../../hooks/useAuth";
import {
  reportLauncherIcons,
} from "../report-builder/launcher-menu";
import LauncherDestinationPicker from "../launchers/LauncherDestinationPicker";
import { useLauncherDestinations } from "../launchers/useLauncherDestinations";
import { dashboardRequest, type Launcher } from "./api";

const empty: Launcher = {
  label: "",
  parentMenuKey: "settings",
  iconKey: "analytics",
  sortOrder: 0,
  enabled: true,
  keywords: [],
};

export default function DashboardLaunchers({
  id,
  onBusyChange,
  onManageChange,
}: {
  id: string;
  onBusyChange?: (busy: boolean) => void;
  onManageChange?: (open: boolean) => void;
}) {
  const { token } = useAuth();
  const [items, setItems] = useState<Launcher[]>([]);
  const [form, setForm] = useState<Launcher | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState<Launcher | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const destinations = useLauncherDestinations(token);
  const load = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await dashboardRequest<Launcher[]>(
        token,
        `dashboards/${id}/launchers`,
        "GET",
        undefined,
        controller.signal,
      );
      if (!controller.signal.aborted) setItems(result);
    } catch (e) {
      if (!controller.signal.aborted) {
        setLoadError(
          e instanceof Error ? e.message : "Falha ao carregar Launchers.",
        );
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [id, token]);
  useEffect(() => {
    setItems([]);
    setForm(null);
    setRemove(null);
    void load();
    return () => requestRef.current?.abort();
  }, [load]);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  const changed = () =>
    window.dispatchEvent(new Event("dashboard-launchers:changed"));
  const toggle = async (launcher: Launcher) => {
    if (!launcher.id || busy) return;
    setBusy(true);
    try {
      await dashboardRequest(
        token,
        `dashboards/${id}/launchers/${launcher.id}`,
        "PATCH",
        { enabled: !launcher.enabled },
      );
      changed();
      await load();
      toast.success(
        launcher.enabled ? "Launcher desativado." : "Launcher ativado.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao alterar Launcher.");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!form || busy) return;
    setBusy(true);
    try {
      const { id: launcherId, ...body } = form;
      await dashboardRequest(
        token,
        `dashboards/${id}/launchers${launcherId ? `/${launcherId}` : ""}`,
        launcherId ? "PATCH" : "POST",
        body,
      );
      setForm(null);
      changed();
      await load();
      toast.success("Launcher salvo.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar Launcher.");
    } finally {
      setBusy(false);
    }
  };
  const removeLauncher = async () => {
    if (!remove?.id || busy) return;
    setBusy(true);
    try {
      await dashboardRequest(
        token,
        `dashboards/${id}/launchers/${remove.id}`,
        "DELETE",
      );
      setRemove(null);
      changed();
      await load();
      toast.success("Launcher excluído.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao excluir Launcher.");
    } finally {
      setBusy(false);
    }
  };

  if (remove) {
    return (
      <section
        className="space-y-4"
        aria-labelledby="dashboard-access-remove-title"
      >
        <h3 id="dashboard-access-remove-title" className="font-semibold">
          Excluir Launcher
        </h3>
        <p className="text-sm">Remover “{remove.label}” do menu?</p>
        <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <DefaultButton
            variant="secondary"
            disabled={busy}
            autoFocus
            onClick={() => setRemove(null)}
          >
            Cancelar
          </DefaultButton>
          <DefaultButton
            disabled={busy}
            className="!bg-red-600"
            onClick={() => void removeLauncher()}
          >
            {busy ? "Excluindo..." : "Excluir"}
          </DefaultButton>
        </div>
      </section>
    );
  }

  if (form) {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h3 className="font-semibold">
          {form.id ? "Editar Launcher" : "Novo Launcher"}
        </h3>
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <DefaultInput
              label="Nome no menu"
              aria-label="Nome no menu"
              value={form.label}
              required
              autoFocus
              onChange={(e) => setForm({ ...form, label: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <LauncherDestinationPicker
              token={token}
              value={form.parentMenuKey}
              onChange={(parentMenuKey) => setForm({ ...form, parentMenuKey })}
              destinations={destinations}
              disabled={busy}
              onManageChange={onManageChange}
            />
          </div>
          <DefaultSelect
            label="Ícone"
            aria-label="Ícone"
            value={form.iconKey}
            syncUrl={false}
            options={reportLauncherIcons.map((i) => ({
              value: i.key,
              label: i.label,
            }))}
            onChange={(e) => setForm({ ...form, iconKey: e.target.value })}
          />
          <DefaultInput
            label="Ordem"
            aria-label="Ordem"
            type="number"
            min={-10000}
            max={10000}
            value={form.sortOrder}
            onChange={(e) =>
              setForm({ ...form, sortOrder: Number(e.target.value) })
            }
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            />
            Ativo
          </label>
        </fieldset>
        <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <DefaultButton
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => setForm(null)}
          >
            Cancelar
          </DefaultButton>
          <DefaultButton type="submit" disabled={busy}>
            {busy ? "Salvando..." : "Salvar Launcher"}
          </DefaultButton>
        </div>
      </form>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="text-sm text-neutral-500 dark:text-neutral-400"
          role="status"
        >
          {loading
            ? "Carregando..."
            : `${items.length} Launcher${items.length === 1 ? "" : "s"}`}
        </span>
        <DefaultButton
          iconLeft={<AddIcon fontSize="small" />}
          disabled={busy}
          onClick={() => setForm({ ...empty })}
        >
          Novo Launcher
        </DefaultButton>
      </div>
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
        >
          <span>{loadError}</span>
          <DefaultButton
            variant="secondary"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Tentar novamente
          </DefaultButton>
        </div>
      )}
      <SimpleTable
        data={items}
        getRowKey={(launcher, index) => launcher.id ?? index}
        loading={loading && items.length === 0}
        stickyHeader
        wrapperClassName="max-h-[55dvh] overflow-auto border border-neutral-200 dark:border-neutral-700"
        tableClassName="w-full min-w-[640px] text-left text-sm"
        headerWrapperClassName="bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
        emptyMessage={
          loadError
            ? "Não foi possível carregar os Launchers."
            : "Nenhum Launcher cadastrado."
        }
        columns={[
          { key: "label", field: "label", header: "Nome no menu" },
          {
            key: "parentMenuKey",
            header: "Destino",
            cell: (l) =>
              destinations.targets
                .find((target) => target.key === l.parentMenuKey)
                ?.path.join(" › ") ?? l.parentMenuKey,
          },
          { key: "sortOrder", field: "sortOrder", header: "Ordem" },
          {
            key: "enabled",
            header: "Status",
            cell: (l) => (l.enabled ? "Ativo" : "Inativo"),
          },
          {
            key: "actions",
            header: "Ações",
            width: 136,
            cell: (l) => (
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={busy}
                  className="rounded p-2 hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800"
                  title="Editar Launcher"
                  aria-label={`Editar ${l.label}`}
                  onClick={() =>
                    setForm({
                      id: l.id,
                      label: l.label,
                      parentMenuKey: l.parentMenuKey,
                      iconKey: l.iconKey,
                      sortOrder: l.sortOrder,
                      enabled: l.enabled,
                      keywords: l.keywords,
                      ...(l.parameterPreset
                        ? { parameterPreset: l.parameterPreset }
                        : {}),
                    })
                  }
                >
                  <EditIcon fontSize="small" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="rounded p-2 hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-800"
                  title={l.enabled ? "Desativar Launcher" : "Ativar Launcher"}
                  aria-label={`${l.enabled ? "Desativar" : "Ativar"} ${l.label}`}
                  onClick={() => void toggle(l)}
                >
                  <PowerSettingsNewIcon fontSize="small" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="rounded p-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
                  title="Excluir Launcher"
                  aria-label={`Excluir ${l.label}`}
                  onClick={() => setRemove(l)}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </button>
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}
