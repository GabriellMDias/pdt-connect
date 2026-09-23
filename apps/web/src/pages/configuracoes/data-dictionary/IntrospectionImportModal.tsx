import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import SearchIcon from "@mui/icons-material/Search";
import { useEffect, useRef, useState } from "react";
import Dialog from "@mui/material/Dialog";
import { toast } from "react-toastify";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import DefaultTextarea from "../../../components/inputs/DefaultTextarea";
import { dataDictionaryApi } from "./api";
import type {
  DataDictionaryLogicalType,
  DataDictionarySource,
  IntrospectedObject,
  IntrospectionPreview,
} from "./types";
import { LOGICAL_TYPES } from "./types";

type Props = {
  open: boolean;
  token: string | null | undefined;
  onClose: () => void;
  onImported: (entityId: number) => void;
};

type FieldDraft = {
  columnName: string;
  databaseType: string;
  nullable: boolean;
  primaryKey: boolean;
  label: string;
  logicalType: DataDictionaryLogicalType;
  visible: boolean;
  searchable: boolean;
  filterable: boolean;
  sortable: boolean;
  displayOrder: number;
};

export default function IntrospectionImportModal({
  open,
  token,
  onClose,
  onImported,
}: Props) {
  const [source, setSource] = useState<DataDictionarySource>("VRMASTER");
  const [schemas, setSchemas] = useState<string[]>([]);
  const [schemaName, setSchemaName] = useState("");
  const [objects, setObjects] = useState<IntrospectedObject[]>([]);
  const [objectName, setObjectName] = useState("");
  const [preview, setPreview] = useState<IntrospectionPreview | null>(null);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [loadingObjects, setLoadingObjects] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const loading = loadingSchemas || loadingObjects || loadingPreview;
  const [saving, setSaving] = useState(false);
  const previewRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    previewRequest.current?.abort();
    setPreview(null);
    setLoadingPreview(false);
    return () => previewRequest.current?.abort();
  }, [open, source, schemaName, objectName, token]);

  useEffect(() => {
    if (!open) return;
    setSource("VRMASTER");
    setSchemas([]);
    setSchemaName("");
    setObjects([]);
    setObjectName("");
    setPreview(null);
    setLabel("");
    setDescription("");
    setFields([]);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoadingSchemas(true);
    setPreview(null);
    setObjects([]);
    setObjectName("");
    dataDictionaryApi
      .listSchemas(token, source, controller.signal)
      .then((items) => {
        if (cancelled) return;
        setSchemas(items);
        setSchemaName(items[0] ?? "");
      })
      .catch((cause) => {
        if (!cancelled) {
          toast.error(cause instanceof Error ? cause.message : "Falha ao listar schemas.");
          setSchemas([]);
          setSchemaName("");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSchemas(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, source, token]);

  useEffect(() => {
    if (!open || !schemaName) { setLoadingObjects(false); return; }
    let cancelled = false;
    const controller = new AbortController();
    setLoadingObjects(true);
    setPreview(null);
    setObjectName("");
    dataDictionaryApi
      .listObjects(token, source, schemaName, controller.signal)
      .then((items) => {
        if (cancelled) return;
        setObjects(items);
        setObjectName(items[0]?.objectName ?? "");
      })
      .catch((cause) => {
        if (!cancelled) {
          toast.error(cause instanceof Error ? cause.message : "Falha ao listar objetos.");
          setObjects([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingObjects(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, schemaName, source, token]);

  if (!open) return null;

  async function loadPreview() {
    if (!schemaName || !objectName) return;
    previewRequest.current?.abort();
    const controller = new AbortController();
    previewRequest.current = controller;
    setLoadingPreview(true);
    try {
      const result = await dataDictionaryApi.preview(token, {
        source,
        schemaName,
        objectName,
      }, controller.signal);
      if (controller.signal.aborted) return;
      setPreview(result);
      setLabel(result.suggestedLabel);
      setFields(
        result.fields.map((field) => ({
          columnName: field.columnName,
          databaseType: field.databaseType,
          nullable: field.nullable,
          primaryKey: field.primaryKey,
          label: field.suggestedLabel,
          logicalType: field.logicalType,
          visible: true,
          searchable: field.logicalType === "TEXT",
          filterable: field.logicalType !== "JSON",
          sortable: field.logicalType !== "JSON",
          displayOrder: field.displayOrder,
        })),
      );
    } catch (cause) {
      if (!controller.signal.aborted) toast.error(cause instanceof Error ? cause.message : "Falha ao ler estrutura.");
    } finally {
      if (!controller.signal.aborted) setLoadingPreview(false);
    }
  }

  async function confirmImport() {
    if (saving || !preview || !label.trim()) return;
    setSaving(true);
    try {
      const entity = await dataDictionaryApi.importEntity(token, {
        source: preview.source,
        schemaName: preview.schemaName,
        objectName: preview.objectName,
        label: label.trim(),
        description: description.trim() || null,
        active: true,
        fields: fields.map((field) => ({
          columnName: field.columnName,
          label: field.label.trim(),
          logicalType: field.logicalType,
          visible: field.visible,
          searchable: field.searchable,
          filterable: field.filterable,
          sortable: field.sortable,
          displayOrder: field.displayOrder,
        })),
      });
      toast.success("Entidade importada para o Dicionário de Dados.");
      onImported(entity.id);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Falha ao importar entidade.");
    } finally {
      setSaving(false);
    }
  }

  function patchField(index: number, patch: Partial<FieldDraft>) {
    setFields((current) =>
      current.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field,
      ),
    );
  }

  return (
    <Dialog
      open onClose={() => { if (!saving) onClose(); }} fullWidth maxWidth="lg"
      aria-labelledby="dictionary-import-title"
    >
      <div className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-white/10 dark:bg-pilar-default-bg-dark dark:text-neutral-100">
        <header className="flex items-start justify-between gap-4 border-b border-neutral-200 p-5 dark:border-white/10">
          <div>
            <h2 id="dictionary-import-title" className="text-xl font-semibold">
              Importar entidade
            </h2>
          </div>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="max-h-[70vh] min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <section className="grid gap-4 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 md:grid-cols-3 dark:border-neutral-700 dark:bg-white/[0.03]">
            <DefaultSelect
              label="Fonte"
              value={source}
              syncUrl={false}
              options={[
                { value: "VRMASTER", label: "VRMASTER" },
                { value: "PDT_CONNECT", label: "PDT_CONNECT" },
              ]}
              onChangeValue={(value) => { setSchemaName(""); setSource(value as DataDictionarySource); }}
              disabled={loading || saving}
            />
            <DefaultSelect
              label="Schema"
              value={schemaName}
              syncUrl={false}
              options={schemas.map((schema) => ({ value: schema, label: schema }))}
              onChangeValue={(value) => setSchemaName(String(value))}
              disabled={loading || saving || schemas.length === 0}
            />
            <DefaultSelect
              label="Tabela ou view"
              value={objectName}
              syncUrl={false}
              options={objects.map((object) => ({
                value: object.objectName,
                label: `${object.objectName} (${object.objectType})`,
              }))}
              onChangeValue={(value) => {
                setObjectName(String(value));
                setPreview(null);
              }}
              disabled={loading || saving || objects.length === 0}
            />
            <div className="md:col-span-3 flex justify-end">
              <DefaultButton
                type="button"
                onClick={loadPreview}
                disabled={loading || saving || !schemaName || !objectName}
                iconLeft={<SearchIcon fontSize="small" />}
              >
                {loading ? "Lendo estrutura..." : "Ler estrutura"}
              </DefaultButton>
            </div>
          </section>

          {preview && (
            <>
              <section className="grid gap-4 md:grid-cols-2">
                <DefaultInput
                  label="Nome da entidade *"
                  value={label}
                  maxLength={200}
                  onChange={(event) => setLabel(event.target.value)}
                />
                <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-sm dark:border-neutral-700 dark:bg-white/[0.03]">
                  <span className="text-xs text-neutral-500">Origem</span>
                  <p className="mt-1 font-mono text-neutral-800 dark:text-neutral-100">
                    {preview.source} · {preview.schemaName}.{preview.objectName} · {preview.objectType}
                  </p>
                </div>
                <div className="md:col-span-2">
                  <DefaultTextarea
                    label="Descrição"
                    value={description}
                    rows={2}
                    maxLength={4000}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700">
                <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-neutral-700 dark:bg-white/[0.03]">
                  <h3 className="font-semibold">Campos ({fields.length})</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-neutral-100 text-left text-xs uppercase text-neutral-600 dark:bg-neutral-800/70 dark:text-neutral-300">
                      <tr>
                        <th className="px-3 py-2">Coluna / tipo</th>
                        <th className="px-3 py-2 min-w-48">Nome</th>
                        <th className="px-3 py-2 min-w-40">Tipo lógico</th>
                        <th className="px-3 py-2 text-center">Nulo</th>
                        <th className="px-3 py-2 text-center">PK</th>
                        <th className="px-3 py-2 text-center">Visível</th>
                        <th className="px-3 py-2 text-center">Busca</th>
                        <th className="px-3 py-2 text-center">Filtro</th>
                        <th className="px-3 py-2 text-center">Ordenação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-700">
                      {fields.map((field, index) => (
                        <tr key={field.columnName}>
                          <td className="px-3 py-2">
                            <p className="font-mono font-medium">{field.columnName}</p>
                            <p className="text-xs text-neutral-500">{field.databaseType}</p>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-600 dark:bg-neutral-900"
                              value={field.label}
                              aria-label={`Nome de ${field.columnName}`}
                              onChange={(event) => patchField(index, { label: event.target.value })}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1.5 dark:border-neutral-600 dark:bg-neutral-900"
                              value={field.logicalType}
                              aria-label={`Tipo de ${field.columnName}`}
                              onChange={(event) =>
                                patchField(index, {
                                  logicalType: event.target.value as DataDictionaryLogicalType,
                                })
                              }
                            >
                              {LOGICAL_TYPES.map((type) => (
                                <option key={type} value={type}>{type}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 text-center">{field.nullable ? "Sim" : "Não"}</td>
                          <td className="px-3 py-2 text-center">{field.primaryKey ? "Sim" : "—"}</td>
                          {(["visible", "searchable", "filterable", "sortable"] as const).map((key) => (
                            <td key={key} className="px-3 py-2 text-center">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-pilar-green"
                                checked={field[key]}
                                aria-label={`${key} de ${field.columnName}`}
                                onChange={(event) => patchField(index, { [key]: event.target.checked })}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-700">
                <h3 className="font-semibold">Relações detectadas ({preview.relations?.length ?? 0})</h3>
                {!preview.relations?.length && <p className="mt-2 text-sm text-neutral-500">Nenhuma foreign key detectada.</p>}
                {preview.relations?.map((relation) => <div key={relation.name} className="mt-3 text-sm">
                  <p className="font-medium">{relation.name}</p>
                  <p className="break-words font-mono text-xs text-neutral-500">{relation.sourceSchemaName}.{relation.sourceObjectName} ({relation.fieldPairs.map((pair) => pair.sourceColumnName).join(", ")}) → {relation.targetSchemaName}.{relation.targetObjectName} ({relation.fieldPairs.map((pair) => pair.targetColumnName).join(", ")})</p>
                </div>)}
              </section>
            </>
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-neutral-200 p-4 dark:border-white/10">
          <DefaultButton type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </DefaultButton>
          <DefaultButton
            type="button"
            onClick={confirmImport}
            disabled={saving || !preview || !label.trim() || fields.some((field) => !field.label.trim())}
            iconLeft={<DownloadIcon fontSize="small" />}
          >
            {saving ? "Importando..." : "Confirmar importação"}
          </DefaultButton>
        </footer>
      </div>
    </Dialog>
  );
}
