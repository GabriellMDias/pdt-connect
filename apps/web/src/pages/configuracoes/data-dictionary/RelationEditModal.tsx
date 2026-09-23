import CloseIcon from "@mui/icons-material/Close";
import SaveIcon from "@mui/icons-material/Save";
import Dialog from "@mui/material/Dialog";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import { dataDictionaryApi } from "./api";
import type {
  DataDictionaryEntityDetail,
  DataDictionaryEntitySummary,
  DataDictionaryRelation,
  DataDictionaryRelationType,
} from "./types";
import { RELATION_TYPES } from "./types";

type Props = {
  open: boolean;
  token: string | null | undefined;
  currentEntity: DataDictionaryEntityDetail;
  entities: DataDictionaryEntitySummary[];
  relation?: DataDictionaryRelation | null;
  onClose: () => void;
  onSaved: () => void;
};

export default function RelationEditModal({
  open,
  token,
  currentEntity,
  entities,
  relation,
  onClose,
  onSaved,
}: Props) {
  const [name, setName] = useState("");
  const [sourceEntityId, setSourceEntityId] = useState(currentEntity.id);
  const [sourceFieldId, setSourceFieldId] = useState(0);
  const [targetEntityId, setTargetEntityId] = useState(currentEntity.id);
  const [targetFieldId, setTargetFieldId] = useState(0);
  const [relationType, setRelationType] = useState<DataDictionaryRelationType>("MANY_TO_ONE");
  const [active, setActive] = useState(true);
  const [sourceEntity, setSourceEntity] = useState<DataDictionaryEntityDetail | null>(currentEntity);
  const [targetEntity, setTargetEntity] = useState<DataDictionaryEntityDetail | null>(currentEntity);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const availableEntities = useMemo(
    () => entities.filter((entity) => entity.source === currentEntity.source),
    [currentEntity.source, entities],
  );

  useEffect(() => {
    if (!open) return;
    setName(relation?.name ?? "");
    setSourceEntityId(relation?.sourceEntityId ?? currentEntity.id);
    setSourceFieldId(relation?.sourceFieldId ?? currentEntity.fields[0]?.id ?? 0);
    setTargetEntityId(relation?.targetEntityId ?? currentEntity.id);
    setTargetFieldId(relation?.targetFieldId ?? currentEntity.fields[0]?.id ?? 0);
    setRelationType(relation?.relationType ?? "MANY_TO_ONE");
    setActive(relation?.active ?? true);
  }, [currentEntity, open, relation]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setSourceEntity(null);
    setTargetEntity(null);
    Promise.all([
      sourceEntityId === currentEntity.id
        ? Promise.resolve(currentEntity)
        : dataDictionaryApi.getEntity(token, sourceEntityId, controller.signal),
      targetEntityId === currentEntity.id
        ? Promise.resolve(currentEntity)
        : dataDictionaryApi.getEntity(token, targetEntityId, controller.signal),
    ])
      .then(([source, target]) => {
        if (cancelled) return;
        setSourceEntity(source);
        setTargetEntity(target);
        setSourceFieldId((current) =>
          source.fields.some((field) => field.id === current)
            ? current
            : source.fields[0]?.id ?? 0,
        );
        setTargetFieldId((current) =>
          target.fields.some((field) => field.id === current)
            ? current
            : target.fields[0]?.id ?? 0,
        );
      })
      .catch((cause) => {
        if (!cancelled) toast.error(cause instanceof Error ? cause.message : "Falha ao carregar entidades da relação.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [currentEntity, open, sourceEntityId, targetEntityId, token]);

  if (!open) return null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || loading || !sourceEntity || !targetEntity || !name.trim() || !sourceFieldId || !targetFieldId) return;
    setSaving(true);
    try {
      const input = {
        name: name.trim(),
        sourceEntityId,
        sourceFieldId,
        targetEntityId,
        targetFieldId,
        relationType,
        active,
      };
      if (relation) await dataDictionaryApi.updateRelation(token, relation.id, input);
      else await dataDictionaryApi.createRelation(token, input);
      toast.success(relation ? "Relação atualizada." : "Relação criada.");
      onSaved();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Falha ao salvar relação.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={() => { if (!saving) onClose(); }} fullWidth maxWidth="md" aria-labelledby="dictionary-relation-title">
      <form onSubmit={save} className="w-full max-w-3xl overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
        <header className="flex items-start justify-between gap-3 border-b border-neutral-200 p-5 dark:border-white/10">
          <div>
            <h2 id="dictionary-relation-title" className="text-lg font-semibold">{relation ? "Editar relação" : "Nova relação"}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10" aria-label="Fechar"><CloseIcon /></button>
        </header>

        <div className="grid max-h-[65vh] gap-4 overflow-y-auto p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <DefaultInput label="Nome da relação *" value={name} maxLength={200} onChange={(event) => setName(event.target.value)} placeholder="Ex.: loja_vendas" />
          </div>
          <DefaultSelect
            label="Entidade de origem"
            value={sourceEntityId}
            syncUrl={false}
            options={availableEntities.map((entity) => ({ value: entity.id, label: `${entity.label} (${entity.schemaName}.${entity.objectName})` }))}
            onChangeValue={(value) => setSourceEntityId(Number(value))}
            disabled={loading}
          />
          <DefaultSelect
            label="Campo de origem"
            value={sourceFieldId}
            syncUrl={false}
            options={(sourceEntity?.fields ?? []).map((field) => ({ value: field.id, label: `${field.label} (${field.columnName})` }))}
            onChangeValue={(value) => setSourceFieldId(Number(value))}
            disabled={loading || !sourceEntity}
          />
          <DefaultSelect
            label="Entidade de destino"
            value={targetEntityId}
            syncUrl={false}
            options={availableEntities.map((entity) => ({ value: entity.id, label: `${entity.label} (${entity.schemaName}.${entity.objectName})` }))}
            onChangeValue={(value) => setTargetEntityId(Number(value))}
            disabled={loading}
          />
          <DefaultSelect
            label="Campo de destino"
            value={targetFieldId}
            syncUrl={false}
            options={(targetEntity?.fields ?? []).map((field) => ({ value: field.id, label: `${field.label} (${field.columnName})` }))}
            onChangeValue={(value) => setTargetFieldId(Number(value))}
            disabled={loading || !targetEntity}
          />
          <DefaultSelect
            label="Cardinalidade"
            value={relationType}
            syncUrl={false}
            options={RELATION_TYPES.map((type) => ({ value: type, label: relationTypeLabel(type) }))}
            onChangeValue={(value) => setRelationType(value as DataDictionaryRelationType)}
          />
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-pilar-green" />
            <span className="text-sm font-medium">Relação ativa</span>
          </label>
        </div>

        <footer className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-white/10">
          <DefaultButton type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancelar</DefaultButton>
          <DefaultButton type="submit" disabled={saving || loading || !sourceEntity || !targetEntity || !name.trim() || !sourceFieldId || !targetFieldId} iconLeft={<SaveIcon fontSize="small" />}>
            {saving ? "Salvando..." : "Salvar relação"}
          </DefaultButton>
        </footer>
      </form>
    </Dialog>
  );
}

function relationTypeLabel(type: DataDictionaryRelationType) {
  const labels: Record<DataDictionaryRelationType, string> = {
    ONE_TO_ONE: "Um para um",
    ONE_TO_MANY: "Um para muitos",
    MANY_TO_ONE: "Muitos para um",
    MANY_TO_MANY: "Muitos para muitos",
  };
  return labels[type];
}
