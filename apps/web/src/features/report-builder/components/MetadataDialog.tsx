import { useEffect, useId, useState } from "react";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import DefaultSelect from "../../../components/inputs/DefaultSelect";
import { dataDictionaryApi } from "../../../pages/configuracoes/data-dictionary/api";
import type {
  DataDictionaryEntityDetail,
  DataDictionaryEntitySummary,
} from "../../../pages/configuracoes/data-dictionary/types";
import {
  metadataDateRange,
  metadataValueText,
  normalizeMetadata,
  type MetadataKind,
} from "../metadata-values";
import type {
  ReportField,
  ReportGroup,
  ReportParameter,
  ReportVariable,
} from "../types";
import ReportDialog from "./ReportDialog";

type Value = ReportParameter | ReportVariable | ReportGroup | ReportField;
type Props = {
  open: boolean;
  kind: MetadataKind;
  value?: Value;
  token?: string | null;
  fields: ReportField[];
  groups: ReportGroup[];
  reservedNames?: string[];
  allowSqlSource?: boolean;
  onClose: () => void;
  onSave: (value: Value) => void;
};

const kindLabels = {
  parameter: "parâmetro",
  variable: "variável",
  group: "grupo",
  field: "campo",
};
const typeLabels: Record<string, string> = {
  text: "Texto",
  string: "Texto (string)",
  integer: "Inteiro",
  decimal: "Decimal",
  boolean: "Sim / Não",
  date: "Data",
  dateRange: "Período",
  datetime: "Data e hora",
  time: "Horário",
  uuid: "UUID",
  select: "Seleção única",
  multiSelect: "Seleção múltipla",
  json: "JSON",
  unknown: "Desconhecido",
  money: "Moeda",
  percent: "Percentual",
};

export default function MetadataDialog(props: Props) {
  return props.open ? (
    <MetadataEditor
      key={props.kind + ":" + (props.value?.name ?? "new")}
      {...props}
    />
  ) : null;
}

function MetadataEditor({
  kind,
  value,
  token,
  fields,
  groups,
  reservedNames,
  allowSqlSource = false,
  onClose,
  onSave,
}: Props) {
  const controlId = useId();
  const [form, setForm] = useState<Record<string, unknown>>(() =>
    initialForm(kind, value, fields),
  );
  const [error, setError] = useState<string | null>(null);
  const [entities, setEntities] = useState<DataDictionaryEntitySummary[]>([]);
  const [entity, setEntity] = useState<DataDictionaryEntityDetail | null>(null);
  const [entitiesLoading, setEntitiesLoading] = useState(false);
  const [entityLoading, setEntityLoading] = useState(false);
  const [entitiesError, setEntitiesError] = useState<string | null>(null);
  const [entityError, setEntityError] = useState<string | null>(null);
  const usesDictionary =
    kind === "parameter" && form.source === "DATA_DICTIONARY";

  useEffect(() => {
    if (!usesDictionary) return;
    const controller = new AbortController();
    setEntitiesLoading(true);
    setEntitiesError(null);
    void dataDictionaryApi
      .listEntities(token, { active: true }, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted)
          setEntities(
            items.filter((item) => item.active && item.isPresent !== false),
          );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setEntities([]);
          setEntitiesError(
            "Não foi possível carregar as entidades do dicionário.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setEntitiesLoading(false);
      });
    return () => controller.abort();
  }, [usesDictionary, token]);

  useEffect(() => {
    setEntity(null);
    setEntityError(null);
    const id = Number(form.dictionaryEntityId);
    if (!usesDictionary || !Number.isInteger(id) || id <= 0) {
      setEntityLoading(false);
      return;
    }
    const controller = new AbortController();
    setEntityLoading(true);
    void dataDictionaryApi
      .getEntity(token, id, controller.signal)
      .then((item) => {
        if (!controller.signal.aborted) setEntity(item);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setEntityError("Não foi possível carregar os campos desta entidade.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setEntityLoading(false);
      });
    return () => controller.abort();
  }, [usesDictionary, form.dictionaryEntityId, token]);

  const set = (key: string, next: unknown) => {
    setError(null);
    if (key === "dictionaryEntityId") setEntity(null);
    setForm((current) => {
      const updated = { ...current, [key]: next };
      if (key === "dictionaryEntityId") {
        updated.valueFieldId = undefined;
        updated.displayFieldId = undefined;
      }
      if (kind === "parameter" && key === "type" && next !== current.type) {
        updated.defaultValue = undefined;
        updated.sampleValue = undefined;
        if (next !== "select" && next !== "multiSelect")
          updated.source = "MANUAL";
      }
      if (
        kind === "parameter" &&
        key === "source" &&
        next !== "MANUAL" &&
        current.type !== "select" &&
        current.type !== "multiSelect"
      ) {
        updated.type = "select";
        updated.defaultValue = undefined;
        updated.sampleValue = undefined;
      }
      return updated;
    });
  };
  const select = (
    label: string,
    key: string,
    options: Array<{ value: string | number; label: string }>,
    disabled = false,
  ) => (
    <DefaultSelect
      label={label}
      aria-label={label}
      value={String(form[key] ?? "")}
      syncUrl={false}
      options={options}
      disabled={disabled}
      onChangeValue={(next) => set(key, next)}
    />
  );
  const parameterValue = (
    key: "defaultValue" | "sampleValue",
    label: string,
  ) => {
    if (form.type === "boolean")
      return select(label, key, [
        { value: "", label: "Sem valor" },
        { value: "true", label: "Sim" },
        { value: "false", label: "Não" },
      ]);
    if (form.type === "dateRange")
      return (
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
          {(["start", "end"] as const).map((part) => {
            const dateLabel =
              label +
              " · " +
              (part === "start" ? "data inicial" : "data final");
            return (
              <DefaultInput
                key={part}
                label={dateLabel}
                aria-label={dateLabel}
                type="date"
                value={metadataDateRange(form[key])[part]}
                onChange={(event) =>
                  set(key, {
                    ...metadataDateRange(form[key]),
                    [part]: event.target.value,
                  })
                }
              />
            );
          })}
        </div>
      );
    if (form.type === "multiSelect")
      return (
        <label className="text-sm">
          <span className="mb-1 block font-medium">{label} (lista JSON)</span>
          <textarea
            aria-label={label}
            className="min-h-20 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-neutral-950"
            value={metadataValueText(form[key])}
            placeholder={'["A", "B"]'}
            onChange={(event) => set(key, event.target.value)}
          />
        </label>
      );
    return (
      <DefaultInput
        label={label}
        aria-label={label}
        type={
          form.type === "date" ? "date" : form.type === "time" ? "time" : "text"
        }
        inputMode={
          form.type === "integer"
            ? "numeric"
            : form.type === "decimal"
              ? "decimal"
              : undefined
        }
        value={metadataValueText(form[key])}
        onChange={(event) => set(key, event.target.value)}
      />
    );
  };
  const dictionaryFields =
    entity?.id === Number(form.dictionaryEntityId)
      ? entity.fields.filter(
          (field) =>
            field.visible && field.isPresent !== false && !field.sensitive,
        )
      : [];

  return (
    <ReportDialog
      title={(value ? "Editar" : "Adicionar") + " " + kindLabels[kind]}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            onSave(
              normalizeMetadata(kind, form, {
                fields,
                groups,
                entity,
                reservedNames,
                allowSqlSource,
                originalName: value?.name,
              }) as unknown as Value,
            );
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Confira os dados informados.",
            );
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <DefaultInput
            label="Nome"
            aria-label="Nome"
            value={String(form.name ?? "")}
            readOnly={kind === "field"}
            onChange={(event) => set("name", event.target.value)}
          />
          <DefaultInput
            label="Rótulo"
            aria-label="Rótulo"
            value={String(form.label ?? "")}
            onChange={(event) => set("label", event.target.value)}
          />
          {kind === "parameter" && (
            <>
              {select(
                "Tipo",
                "type",
                [
                  "text",
                  "string",
                  "integer",
                  "decimal",
                  "boolean",
                  "date",
                  "dateRange",
                  "datetime",
                  "time",
                  "uuid",
                  "select",
                  "multiSelect",
                ].map((type) => ({ value: type, label: typeLabels[type] })),
              )}
              {select("Origem", "source", [
                { value: "MANUAL", label: "Informado pelo usuário" },
                { value: "STATIC", label: "Opções estáticas" },
                { value: "DATA_DICTIONARY", label: "Dicionário de dados" },
                ...(allowSqlSource
                  ? [{ value: "SQL", label: "Consulta SQL" }]
                  : []),
              ])}
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(form.required)}
                  onChange={(event) => set("required", event.target.checked)}
                />
                Obrigatório
              </label>
              {parameterValue("defaultValue", "Valor padrão")}
              {parameterValue("sampleValue", "Valor de teste")}
              {(form.type === "select" || form.type === "multiSelect") &&
                !usesDictionary &&
                form.source !== "SQL" && (
                  <label
                    className="sm:col-span-2"
                    htmlFor={controlId + "-options"}
                  >
                    <span className="mb-1 block text-sm font-medium">
                      Opções estáticas (JSON)
                    </span>
                    <textarea
                      id={controlId + "-options"}
                      className="min-h-32 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-neutral-950"
                      value={String(form.optionsJson ?? "[]")}
                      onChange={(event) =>
                        set("optionsJson", event.target.value)
                      }
                    />
                  </label>
                )}
              {allowSqlSource && form.source === "SQL" && (
                <>
                  <DefaultSelect
                    label="Fonte de dados das opções"
                    aria-label="Fonte de dados das opções"
                    syncUrl={false}
                    value={
                      (form.sqlOptions as ReportParameter["sqlOptions"])
                        ?.dataSource ?? "PDT_CONNECT"
                    }
                    options={[
                      { value: "PDT_CONNECT", label: "PDT Connect" },
                      { value: "VRMASTER", label: "VR Master" },
                    ]}
                    onChangeValue={(dataSource) =>
                      set("sqlOptions", {
                        sqlText: "",
                        ...(form.sqlOptions as object),
                        dataSource,
                      })
                    }
                  />
                  <label className="sm:col-span-2 text-sm">
                    <span className="mb-1 block font-medium">
                      SQL das opções
                    </span>
                    <textarea
                      aria-label="SQL das opções"
                      className="min-h-32 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-neutral-950"
                      value={
                        (form.sqlOptions as ReportParameter["sqlOptions"])
                          ?.sqlText ?? ""
                      }
                      placeholder="SELECT id AS VALUE, nome AS LABEL FROM ..."
                      onChange={(event) =>
                        set("sqlOptions", {
                          dataSource: "PDT_CONNECT",
                          ...(form.sqlOptions as object),
                          sqlText: event.target.value,
                        })
                      }
                    />
                    <span className="text-xs text-neutral-500">
                      Retorne VALUE e LABEL, sem parâmetros.
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={
                        (form.sqlOptions as ReportParameter["sqlOptions"])
                          ?.valueSemantic === "STORE_ID"
                      }
                      onChange={(event) =>
                        set("sqlOptions", {
                          ...(form.sqlOptions as object),
                          valueSemantic: event.target.checked
                            ? "STORE_ID"
                            : undefined,
                        })
                      }
                    />
                    VALUE representa o ID da loja (aplicar permissões por loja)
                  </label>
                </>
              )}
              {usesDictionary && (
                <>
                  {select(
                    "Entidade do dicionário",
                    "dictionaryEntityId",
                    [
                      {
                        value: "",
                        label: entitiesLoading ? "Carregando..." : "Selecione",
                      },
                      ...entities.map((item) => ({
                        value: item.id,
                        label: item.label + " (" + item.source + ")",
                      })),
                    ],
                    entitiesLoading,
                  )}
                  {select(
                    "Campo de valor",
                    "valueFieldId",
                    [
                      {
                        value: "",
                        label: entityLoading ? "Carregando..." : "Selecione",
                      },
                      ...dictionaryFields.map((field) => ({
                        value: field.id,
                        label: field.label,
                      })),
                    ],
                    entityLoading || !entity,
                  )}
                  {select(
                    "Campo de exibição",
                    "displayFieldId",
                    [
                      {
                        value: "",
                        label: entityLoading ? "Carregando..." : "Selecione",
                      },
                      ...dictionaryFields.map((field) => ({
                        value: field.id,
                        label: field.label,
                      })),
                    ],
                    entityLoading || !entity,
                  )}
                  {(entitiesError || entityError) && (
                    <p
                      role="alert"
                      className="text-sm text-red-600 sm:col-span-2"
                    >
                      {entitiesError || entityError}
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {kind === "variable" && (
            <>
              {select("Cálculo", "calculation", [
                { value: "count", label: "Contagem" },
                { value: "sum", label: "Soma" },
                { value: "avg", label: "Média" },
                { value: "min", label: "Mínimo" },
                { value: "max", label: "Máximo" },
              ])}
              {select("Campo", "fieldName", [
                {
                  value: "",
                  label:
                    form.calculation === "count"
                      ? "Todos os registros"
                      : "Selecione",
                },
                ...fields.map((field) => ({
                  value: field.name,
                  label: field.label || field.name,
                })),
              ])}
              {select("Reiniciar cálculo", "resetType", [
                { value: "report", label: "Por relatório" },
                { value: "group", label: "Por grupo" },
              ])}
              {form.resetType === "group" &&
                select("Grupo", "resetGroupName", [
                  { value: "", label: "Selecione" },
                  ...groups
                    .filter((group) => group.enabled !== false)
                    .map((group) => ({ value: group.name, label: group.name })),
                ])}
            </>
          )}
          {kind === "group" && (
            <>
              {select("Campo", "fieldName", [
                { value: "", label: "Selecione" },
                ...fields.map((field) => ({
                  value: field.name,
                  label: field.label || field.name,
                })),
              ])}
              {select("Ordenação", "sortDirection", [
                { value: "asc", label: "Crescente" },
                { value: "desc", label: "Decrescente" },
              ])}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enabled !== false}
                  onChange={(event) => set("enabled", event.target.checked)}
                />
                Ativo
              </label>
            </>
          )}
          {kind === "field" && (
            <>
              {select(
                "Tipo",
                "type",
                [
                  "TEXT",
                  "INTEGER",
                  "DECIMAL",
                  "BOOLEAN",
                  "DATE",
                  "DATETIME",
                  "TIME",
                  "UUID",
                  "MONEY",
                  "PERCENT",
                  "JSON",
                  "UNKNOWN",
                ].map((type) => ({
                  value: type,
                  label: typeLabels[type.toLowerCase()],
                })),
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.visible !== false}
                  onChange={(event) => set("visible", event.target.checked)}
                />
                Visível
              </label>
              <DefaultInput
                label="Formato"
                aria-label="Formato"
                value={String(form.format ?? "")}
                onChange={(event) => set("format", event.target.value)}
              />
            </>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </p>
        )}
        <footer className="mt-5 flex justify-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <DefaultButton type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </DefaultButton>
          <DefaultButton
            type="submit"
            disabled={usesDictionary && (entitiesLoading || entityLoading)}
          >
            Salvar
          </DefaultButton>
        </footer>
      </form>
    </ReportDialog>
  );
}

function initialForm(
  kind: MetadataKind,
  value: Value | undefined,
  fields: ReportField[],
): Record<string, unknown> {
  if (value)
    return {
      ...value,
      ...(kind === "parameter"
        ? {
            source: (value as ReportParameter).source ?? "MANUAL",
            optionsJson: JSON.stringify(
              (value as ReportParameter).options ?? [],
              null,
              2,
            ),
          }
        : {}),
    };
  if (kind === "parameter")
    return {
      name: "parameter",
      label: "Parâmetro",
      type: "text",
      required: false,
      source: "MANUAL",
      optionsJson: "[]",
    };
  if (kind === "variable")
    return {
      name: "variable",
      label: "Variável",
      calculation: "count",
      resetType: "report",
    };
  if (kind === "group")
    return {
      name: "group",
      fieldName: fields[0]?.name ?? "",
      sortDirection: "asc",
      enabled: true,
    };
  return {};
}
