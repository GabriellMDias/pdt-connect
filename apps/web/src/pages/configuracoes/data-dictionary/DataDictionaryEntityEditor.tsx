import AddLinkIcon from "@mui/icons-material/AddLink";
import EditIcon from "@mui/icons-material/Edit";
import SaveIcon from "@mui/icons-material/Save";
import RefreshIcon from "@mui/icons-material/Refresh";
import Dialog from "@mui/material/Dialog";
import ToggleOffIcon from "@mui/icons-material/ToggleOff";
import ToggleOnIcon from "@mui/icons-material/ToggleOn";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import { dataDictionaryApi, mergeEntityRelations, sortFields } from "./api";
import FieldEditModal from "./FieldEditModal";
import RelationEditModal from "./RelationEditModal";
import type {
  DataDictionaryEntityDetail,
  DataDictionaryEntitySummary,
  DataDictionaryField,
  DataDictionaryRelation,
} from "./types";

type Props = {
  entity: DataDictionaryEntityDetail;
  entities: DataDictionaryEntitySummary[];
  token: string | null | undefined;
  canMaintain: boolean;
  onReload: () => Promise<void>;
};

export default function DataDictionaryEntityEditor({
  entity,
  entities,
  token,
  canMaintain,
  onReload,
}: Props) {
  const [label, setLabel] = useState(entity.label);
  const [description, setDescription] = useState(entity.description ?? "");
  const [active, setActive] = useState(entity.active);
  const [saving, setSaving] = useState(false);
  const [editingEntity, setEditingEntity] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingRelation, setPendingRelation] = useState<number | null>(null);
  const [fieldSearch, setFieldSearch] = useState("");
  const [tab, setTab] = useState<"fields" | "relations">("fields");
  const [fieldToEdit, setFieldToEdit] = useState<DataDictionaryField | null>(null);
  const [relationModalOpen, setRelationModalOpen] = useState(false);
  const [relationToEdit, setRelationToEdit] = useState<DataDictionaryRelation | null>(null);

  useEffect(() => {
    setLabel(entity.label);
    setDescription(entity.description ?? "");
    setActive(entity.active);
  }, [entity]);

  const fields = useMemo(() => sortFields(entity.fields).filter((field) =>
    `${field.label} ${field.columnName}`.toLocaleLowerCase().includes(fieldSearch.trim().toLocaleLowerCase())), [entity.fields, fieldSearch]);
  const relations = useMemo(() => mergeEntityRelations(entity), [entity]);

  async function saveEntity(event: React.FormEvent) {
    event.preventDefault();
    if (!canMaintain || !label.trim()) return;
    setSaving(true);
    try {
      await dataDictionaryApi.updateEntity(token, entity.id, {
        ...(entity.schemaMetadata?.label !== undefined ? {} : { label: label.trim() }),
        ...(entity.schemaMetadata?.description !== undefined ? {} : { description: description.trim() || null }),
        active,
      });
      toast.success("Metadados da entidade atualizados.");
      setEditingEntity(false);
      await onReload();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Falha ao atualizar entidade.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleRelation(relation: DataDictionaryRelation) {
    if (!canMaintain || pendingRelation !== null) return;
    setPendingRelation(relation.id);
    try {
      await dataDictionaryApi.updateRelation(token, relation.id, { active: !relation.active });
      toast.success(relation.active ? "Relação desativada." : "Relação ativada.");
      await onReload();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Falha ao alterar relação.");
    } finally {
      setPendingRelation(null);
    }
  }

  async function refreshStructure() {
    setRefreshing(true);
    try {
      await dataDictionaryApi.refreshEntity(token, entity.id);
      toast.success("Estrutura atualizada.");
      await onReload();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : "Falha ao atualizar estrutura."); }
    finally { setRefreshing(false); }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/35">
        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{entity.label}</h2>
              <StatusBadge active={entity.active} />
              {entity.isPresent === false && <MetaBadge label="Indisponível" />}
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                {entity.objectType}
              </span>
            </div>
            <p className="mt-1 font-mono text-sm text-neutral-500 dark:text-neutral-400">
              {entity.source} · {entity.schemaName}.{entity.objectName}
            </p>
          </div>
          {canMaintain && (
            <div className="flex flex-wrap gap-2">
              {!entity.prismaModel && <DefaultButton type="button" variant="secondary" disabled={refreshing} onClick={() => void refreshStructure()} iconLeft={<RefreshIcon fontSize="small" />}>{refreshing ? "Atualizando..." : "Atualizar estrutura"}</DefaultButton>}
              <DefaultButton type="button" variant="secondary" onClick={() => { setLabel(entity.label); setDescription(entity.description ?? ""); setActive(entity.active); setEditingEntity(true); }} iconLeft={<EditIcon fontSize="small" />}>Editar entidade</DefaultButton>
            </div>
          )}
        </div>

        {entity.description && <p className="px-4 pb-4 text-sm text-neutral-600 dark:text-neutral-300">{entity.description}</p>}
      </section>

      <Dialog open={editingEntity} onClose={() => { if (!saving) setEditingEntity(false); }} fullWidth maxWidth="sm" aria-labelledby="dictionary-entity-title">
        <form onSubmit={saveEntity} className="bg-white text-neutral-900 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
          <h2 id="dictionary-entity-title" className="border-b border-neutral-200 p-4 text-lg font-semibold dark:border-neutral-700">Editar entidade</h2>
          <div className="grid gap-4 p-5 md:grid-cols-2">
          <DefaultInput label="Nome *" value={label} disabled={saving || entity.schemaMetadata?.label !== undefined} title={entity.schemaMetadata?.label !== undefined ? "Definido no schema.prisma" : undefined} maxLength={200} onChange={(event) => setLabel(event.target.value)} />
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
            <input type="checkbox" checked={active} disabled={saving} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-pilar-green" />
            <span className="text-sm font-medium">Entidade ativa</span>
          </label>
          <div className="md:col-span-2">
            <DefaultTextarea label="Descrição" value={description} disabled={saving || entity.schemaMetadata?.description !== undefined} title={entity.schemaMetadata?.description !== undefined ? "Definido no schema.prisma" : undefined} rows={3} maxLength={4000} onChange={(event) => setDescription(event.target.value)} />
          </div>
        </div>
        <footer className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-neutral-700">
          <DefaultButton type="button" variant="secondary" disabled={saving} onClick={() => setEditingEntity(false)}>Cancelar</DefaultButton>
          <DefaultButton type="submit" disabled={saving || !label.trim()} iconLeft={<SaveIcon fontSize="small" />}>{saving ? "Salvando..." : "Salvar"}</DefaultButton>
        </footer>
        </form>
      </Dialog>

      <div className="flex gap-2" role="tablist" aria-label="Detalhes da entidade">
        <button type="button" role="tab" aria-selected={tab === "fields"} onClick={() => setTab("fields")} className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium ${tab === "fields" ? "bg-pilar-green text-white" : "bg-neutral-200 dark:bg-neutral-800"}`}>Campos ({entity.fields.length})</button>
        <button type="button" role="tab" aria-selected={tab === "relations"} onClick={() => setTab("relations")} className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-medium ${tab === "relations" ? "bg-pilar-green text-white" : "bg-neutral-200 dark:bg-neutral-800"}`}>Relações ({relations.length})</button>
      </div>

      {tab === "fields" && <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/35">
        <div className="border-b border-neutral-200 px-5 py-4 dark:border-neutral-700">
          <DefaultInput label="Buscar campo" value={fieldSearch} onChange={(event) => setFieldSearch(event.target.value)} placeholder="Nome ou coluna" />
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-100 text-left text-xs uppercase text-neutral-600 dark:bg-neutral-800/70 dark:text-neutral-300">
              <tr>
                <th className="px-4 py-3">Campo</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Características</th>
                <th className="px-4 py-3">Usos</th>
                <th className="px-4 py-3">Formato</th>
                {canMaintain && <th className="px-4 py-3 text-right">Ação</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">
              {fields.map((field) => (
                <tr key={field.id} className="hover:bg-neutral-50/70 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <p className="font-medium">{field.label}</p>
                    <p className="font-mono text-xs text-neutral-500">{field.columnName}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{field.logicalType}</p>
                    <p className="text-xs text-neutral-500">{field.databaseType}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {field.primaryKey && <MetaBadge label="PK" />}
                    <MetaBadge label={field.nullable ? "Nullable" : "Not null"} />
                    {!field.visible && <MetaBadge label="Oculto" />}
                    {field.sensitive && <MetaBadge label="Sensível" />}
                    {field.isPresent === false && <MetaBadge label="Indisponível" />}
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-600 dark:text-neutral-300">
                    {[field.searchable && "Busca", field.filterable && "Filtro", field.sortable && "Ordenação"].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">{field.defaultFormat || "—"}</td>
                  {canMaintain && (
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setFieldToEdit(field)} aria-label={`Editar campo ${field.label}`} className="cursor-pointer rounded-lg border border-neutral-300 p-2 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-600 dark:text-neutral-200 dark:hover:bg-neutral-800" title="Editar campo">
                        <EditIcon fontSize="small" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {fields.length === 0 && <p className="p-5 text-center text-sm text-neutral-500">Nenhum campo encontrado.</p>}
      </section>}

      {tab === "relations" && <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/35">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-700">
          <div>
            <h3 className="font-semibold">Relações</h3>
          </div>
          {canMaintain && (
            <DefaultButton type="button" onClick={() => { setRelationToEdit(null); setRelationModalOpen(true); }} iconLeft={<AddLinkIcon fontSize="small" />}>
              Nova relação
            </DefaultButton>
          )}
        </div>
        {relations.length === 0 ? (
          <p className="p-6 text-center text-sm text-neutral-500 dark:text-neutral-400">Nenhuma relação configurada.</p>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-700">
            {relations.map((relation) => (
              <div key={relation.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{relation.name}</p>
                    <StatusBadge active={relation.active} />
                    {relation.origin && <MetaBadge label={relation.origin === "MANUAL" ? "Manual" : relation.origin === "PRISMA" ? "Prisma" : "Foreign key"} />}
                    {relation.isPresent === false && <MetaBadge label="Indisponível" />}
                  </div>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                    {relation.sourceEntity.label}.{relation.fieldPairs?.length ? relation.fieldPairs.map((pair) => pair.sourceColumnName).join(", ") : relation.sourceField.label}
                    <span className="mx-2 text-neutral-400">→</span>
                    {relation.targetEntity.label}.{relation.fieldPairs?.length ? relation.fieldPairs.map((pair) => pair.targetColumnName).join(", ") : relation.targetField.label}
                  </p>
                  <p className="text-xs text-neutral-500">{relationTypeLabel(relation.relationType)}</p>
                </div>
                {canMaintain && (
                  <div className="flex gap-2">
                    <button type="button" disabled={pendingRelation !== null} onClick={() => toggleRelation(relation)} aria-label={`${relation.active ? "Desativar" : "Ativar"} relação ${relation.name}`} className="cursor-pointer rounded-lg border border-neutral-300 p-2 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-600 dark:hover:bg-neutral-800" title={relation.active ? "Desativar" : "Ativar"}>
                      {relation.active ? <ToggleOnIcon className="text-emerald-600" /> : <ToggleOffIcon />}
                    </button>
                    {(!relation.origin || relation.origin === "MANUAL") && <button type="button" onClick={() => { setRelationToEdit(relation); setRelationModalOpen(true); }} aria-label={`Editar relação ${relation.name}`} className="cursor-pointer rounded-lg border border-neutral-300 p-2 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800" title="Editar relação">
                      <EditIcon />
                    </button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>}

      <FieldEditModal
        field={fieldToEdit}
        token={token}
        onClose={() => setFieldToEdit(null)}
        onSaved={async () => { setFieldToEdit(null); await onReload(); }}
      />
      <RelationEditModal
        open={relationModalOpen}
        token={token}
        currentEntity={entity}
        entities={entities}
        relation={relationToEdit}
        onClose={() => { setRelationModalOpen(false); setRelationToEdit(null); }}
        onSaved={async () => { setRelationModalOpen(false); setRelationToEdit(null); await onReload(); }}
      />
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200" : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"}`}>
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

function MetaBadge({ label }: { label: string }) {
  return <span className="mr-1 inline-flex rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">{label}</span>;
}

function relationTypeLabel(value: string) {
  return ({
    ONE_TO_ONE: "Um para um",
    ONE_TO_MANY: "Um para muitos",
    MANY_TO_ONE: "Muitos para um",
    MANY_TO_MANY: "Muitos para muitos",
  } as Record<string, string>)[value] ?? value;
}
