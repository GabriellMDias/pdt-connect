import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import { useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import WorkspaceDialog from "../../components/modals/WorkspaceDialog";
import {
  reportLauncherIcons,
  type LauncherMenuSection,
} from "../report-builder/launcher-menu";
import {
  LAUNCHER_MENU_SECTIONS_CHANGED,
  menuSectionsApi,
} from "./menu-sections-api";
import type { useLauncherDestinations } from "./useLauncherDestinations";

type SectionForm = {
  id?: string;
  label: string;
  parentMenuKey: string;
  iconKey: string;
  sortOrder: string;
};

export default function LauncherDestinationPicker({
  token,
  value,
  onChange,
  destinations,
  disabled,
  onManageChange,
}: {
  token?: string | null;
  value: string;
  onChange: (key: string) => void;
  destinations: ReturnType<typeof useLauncherDestinations>;
  disabled?: boolean;
  onManageChange?: (open: boolean) => void;
}) {
  const [managing, setManaging] = useState(false);
  const [form, setForm] = useState<SectionForm | null>(null);
  const [deleting, setDeleting] = useState<LauncherMenuSection | null>(null);
  const [busy, setBusy] = useState(false);
  const { sections, targets, error, loading, reload } = destinations;
  const knownValue = targets.some((target) => target.key === value);
  const closeManager = () => {
    setManaging(false);
    setForm(null);
    setDeleting(null);
    onManageChange?.(false);
  };

  const newSection = () =>
    setForm({
      label: "",
      parentMenuKey: value || "",
      iconKey: "assessment",
      sortOrder: "0",
    });
  const save = async () => {
    if (!form || busy || !form.label.trim()) return;
    setBusy(true);
    const body = {
      label: form.label.trim(),
      parentMenuKey: form.parentMenuKey || null,
      iconKey: form.iconKey,
      sortOrder: Number(form.sortOrder) || 0,
    };
    try {
      const saved = form.id
        ? await menuSectionsApi.update(token, form.id, body)
        : await menuSectionsApi.create(token, body);
      await reload();
      window.dispatchEvent(new Event(LAUNCHER_MENU_SECTIONS_CHANGED));
      if (!form.id) onChange(saved.key);
      setForm(null);
      toast.success("Seção salva.");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Falha ao salvar seção.",
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await menuSectionsApi.remove(token, deleting.id);
      await reload();
      window.dispatchEvent(new Event(LAUNCHER_MENU_SECTIONS_CHANGED));
      setDeleting(null);
      toast.success("Seção excluída.");
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Falha ao excluir seção.",
      );
    } finally {
      setBusy(false);
    }
  };
  const editedKey = sections.find((section) => section.id === form?.id)?.key;
  const parents = new Map(
    sections.map((section) => [section.key, section.parentMenuKey]),
  );
  const selectable = editedKey
    ? targets.filter((target) => {
        const visited = new Set<string>();
        let key: string | null = target.key;
        while (key && !visited.has(key)) {
          if (key === editedKey) return false;
          visited.add(key);
          key = parents.get(key) ?? null;
        }
        return true;
      })
    : targets;

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <DefaultSelect
            label="Destino no menu"
            aria-label="Destino no menu"
            value={value}
            syncUrl={false}
            disabled={disabled || loading || Boolean(error)}
            options={[
              ...(!knownValue
                ? [{ value, label: value || "Selecione um destino" }]
                : []),
              ...targets.map((target) => ({
                value: target.key,
                label: target.path.join(" › "),
              })),
            ]}
            onChangeValue={(next) => onChange(String(next))}
          />
        </div>
        <DefaultButton
          type="button"
          variant="secondary"
          disabled={disabled || loading || Boolean(error)}
          onClick={() => { setManaging(true); onManageChange?.(true); }}
        >
          Organizar menu
        </DefaultButton>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => void reload()}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {managing && (
        <WorkspaceDialog
          title="Seções do menu"
          onClose={closeManager}
          busy={busy}
        >
          <div className="space-y-4">
            {deleting ? (
              <div className="space-y-4">
                <p>Excluir a seção “{deleting.label}”?</p>
                <div className="flex justify-end gap-2">
                  <DefaultButton
                    type="button"
                    variant="secondary"
                    onClick={() => setDeleting(null)}
                  >
                    Cancelar
                  </DefaultButton>
                  <DefaultButton
                    type="button"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    Excluir
                  </DefaultButton>
                </div>
              </div>
            ) : form ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void save();
                }}
                className="space-y-4"
              >
                <DefaultInput
                  label="Nome da seção"
                  aria-label="Nome da seção"
                  value={form.label}
                  maxLength={160}
                  required
                  autoFocus
                  onChange={(event) =>
                    setForm({ ...form, label: event.target.value })
                  }
                />
                <DefaultSelect
                  label="Dentro de"
                  aria-label="Dentro de"
                  value={form.parentMenuKey}
                  syncUrl={false}
                  options={[
                    { value: "", label: "Menu principal" },
                    ...selectable.map((target) => ({
                      value: target.key,
                      label: target.path.join(" › "),
                    })),
                  ]}
                  onChangeValue={(next) =>
                    setForm({ ...form, parentMenuKey: String(next) })
                  }
                />
                <div className="grid grid-cols-2 gap-3">
                  <DefaultSelect
                    label="Ícone"
                    aria-label="Ícone da seção"
                    value={form.iconKey}
                    syncUrl={false}
                    options={reportLauncherIcons.map((item) => ({
                      value: item.key,
                      label: item.label,
                    }))}
                    onChangeValue={(next) =>
                      setForm({ ...form, iconKey: String(next) })
                    }
                  />
                  <DefaultInput
                    label="Ordem"
                    aria-label="Ordem da seção"
                    type="number"
                    min={-10000}
                    max={10000}
                    value={form.sortOrder}
                    onChange={(event) =>
                      setForm({ ...form, sortOrder: event.target.value })
                    }
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <DefaultButton
                    type="button"
                    variant="secondary"
                    onClick={() => setForm(null)}
                  >
                    Cancelar
                  </DefaultButton>
                  <DefaultButton
                    type="submit"
                    disabled={busy || !form.label.trim()}
                  >
                    {busy ? "Salvando..." : "Salvar seção"}
                  </DefaultButton>
                </div>
              </form>
            ) : (
              <>
                <div className="flex justify-end">
                  <DefaultButton
                    type="button"
                    iconLeft={<AddIcon />}
                    onClick={newSection}
                  >
                    Nova seção
                  </DefaultButton>
                </div>
                <div className="max-h-[55dvh] space-y-1 overflow-auto">
                  {sections.length === 0 && (
                    <p className="text-sm text-neutral-500">
                      Nenhuma seção personalizada.
                    </p>
                  )}
                  {sections.map((section) => (
                    <div
                      key={section.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-2 dark:border-neutral-700"
                    >
                      <span
                        className="min-w-0 truncate text-sm"
                        title={
                          targets
                            .find((target) => target.key === section.key)
                            ?.path.join(" › ") ?? section.label
                        }
                      >
                        {targets
                          .find((target) => target.key === section.key)
                          ?.path.join(" › ") ?? section.label}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          aria-label={`Editar ${section.label}`}
                          title="Editar"
                          className="rounded p-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          onClick={() =>
                            setForm({
                              id: section.id,
                              label: section.label,
                              parentMenuKey: section.parentMenuKey ?? "",
                              iconKey: section.iconKey,
                              sortOrder: String(section.sortOrder),
                            })
                          }
                        >
                          <EditIcon fontSize="small" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir ${section.label}`}
                          title="Excluir"
                          className="rounded p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          onClick={() => setDeleting(section)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </WorkspaceDialog>
      )}
    </div>
  );
}
