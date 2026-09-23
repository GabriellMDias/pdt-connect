import CloseIcon from "@mui/icons-material/Close";
import SaveIcon from "@mui/icons-material/Save";
import Dialog from "@mui/material/Dialog";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import { dataDictionaryApi } from "./api";
import type {
  DataDictionaryField,
  DataDictionaryLogicalType,
} from "./types";
import { LOGICAL_TYPES } from "./types";

type Props = {
  field: DataDictionaryField | null;
  token: string | null | undefined;
  onClose: () => void;
  onSaved: () => void;
};

export default function FieldEditModal({ field, token, onClose, onSaved }: Props) {
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [logicalType, setLogicalType] = useState<DataDictionaryLogicalType>("TEXT");
  const [defaultFormat, setDefaultFormat] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [visible, setVisible] = useState(true);
  const [searchable, setSearchable] = useState(false);
  const [filterable, setFilterable] = useState(true);
  const [sortable, setSortable] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!field) return;
    setLabel(field.label);
    setDescription(field.description ?? "");
    setLogicalType(field.logicalType);
    setDefaultFormat(field.defaultFormat ?? "");
    setDisplayOrder(field.displayOrder);
    setVisible(field.visible);
    setSearchable(field.searchable);
    setFilterable(field.filterable);
    setSortable(field.sortable);
  }, [field]);

  if (!field) return null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !field || !label.trim()) return;
    const fieldId = field.id;
    setSaving(true);
    try {
      await dataDictionaryApi.updateField(token, fieldId, {
        ...(field.schemaMetadata?.label !== undefined ? {} : { label: label.trim() }),
        ...(field.schemaMetadata?.description !== undefined ? {} : { description: description.trim() || null }),
        logicalType,
        defaultFormat: defaultFormat.trim() || null,
        displayOrder,
        visible: field.sensitive ? false : visible,
        searchable: field.sensitive ? false : searchable,
        filterable: field.sensitive ? false : filterable,
        sortable: field.sensitive ? false : sortable,
      });
      toast.success("Metadados do campo atualizados.");
      onSaved();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Falha ao atualizar campo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={() => { if (!saving) onClose(); }} fullWidth maxWidth="sm" aria-labelledby="dictionary-field-title">
      <form onSubmit={save} className="w-full max-w-2xl overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
        <header className="flex items-start justify-between gap-3 border-b border-neutral-200 p-5 dark:border-white/10">
          <div>
            <h2 id="dictionary-field-title" className="text-lg font-semibold">Editar campo</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10" aria-label="Fechar">
            <CloseIcon />
          </button>
        </header>

        <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5">
          <div className="grid gap-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 sm:grid-cols-3 dark:border-neutral-700 dark:bg-white/[0.03]">
            <ReadOnly label="Coluna" value={field.columnName} />
            <ReadOnly label="Tipo PostgreSQL" value={field.databaseType} />
            <ReadOnly label="Características" value={`${field.nullable ? "Nullable" : "Not null"}${field.primaryKey ? " · Primary key" : ""}`} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <DefaultInput label="Nome *" value={label} disabled={saving || field.schemaMetadata?.label !== undefined} title={field.schemaMetadata?.label !== undefined ? "Definido no schema.prisma" : undefined} maxLength={200} onChange={(event) => setLabel(event.target.value)} />
            <DefaultSelect
              label="Tipo lógico"
              value={logicalType}
              syncUrl={false}
              disabled={saving}
              options={LOGICAL_TYPES.map((type) => ({ value: type, label: type }))}
              onChangeValue={(value) => setLogicalType(value as DataDictionaryLogicalType)}
            />
            <DefaultInput label="Formato padrão" value={defaultFormat} disabled={saving} maxLength={100} placeholder="Ex.: currency, dd/MM/yyyy" onChange={(event) => setDefaultFormat(event.target.value)} />
            <DefaultInput label="Ordem de exibição" type="number" min={0} value={displayOrder} disabled={saving} onChange={(event) => setDisplayOrder(Math.max(0, Number(event.target.value) || 0))} />
            <div className="sm:col-span-2">
              <DefaultTextarea label="Descrição" value={description} disabled={saving || field.schemaMetadata?.description !== undefined} title={field.schemaMetadata?.description !== undefined ? "Definido no schema.prisma" : undefined} rows={3} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Flag label={field.sensitive ? "Sensível · oculto" : "Visível"} checked={field.sensitive ? false : visible} disabled={saving || field.sensitive} onChange={setVisible} />
            <Flag label="Pesquisável" checked={field.sensitive ? false : searchable} disabled={saving || field.sensitive} onChange={setSearchable} />
            <Flag label="Filtrável" checked={field.sensitive ? false : filterable} disabled={saving || field.sensitive} onChange={setFilterable} />
            <Flag label="Ordenável" checked={field.sensitive ? false : sortable} disabled={saving || field.sensitive} onChange={setSortable} />
          </div>
        </div>

        <footer className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-white/10">
          <DefaultButton type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancelar</DefaultButton>
          <DefaultButton type="submit" disabled={saving || !label.trim()} iconLeft={<SaveIcon fontSize="small" />}>
            {saving ? "Salvando..." : "Salvar campo"}
          </DefaultButton>
        </footer>
      </form>
    </Dialog>
  );
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-xs text-neutral-500 dark:text-neutral-400">{label}</span>
      <p className="mt-1 break-words font-mono text-sm font-medium">{value}</p>
    </div>
  );
}

function Flag({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-pilar-green" />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}
