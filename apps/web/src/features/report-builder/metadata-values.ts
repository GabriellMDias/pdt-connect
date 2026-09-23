import type { ReportField, ReportGroup, ReportParameter } from "./types";

export type MetadataKind = "parameter" | "variable" | "group" | "field";

export function metadataValueText(value: unknown): string {
  if (value === undefined || value === null) return "";
  return Array.isArray(value) || typeof value === "object"
    ? JSON.stringify(value)
    : String(value);
}

export function metadataDateRange(value: unknown) {
  const range =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return { start: String(range.start ?? ""), end: String(range.end ?? "") };
}

export function parseMetadataValue(
  type: string,
  value: unknown,
  label: string,
): unknown {
  const fail = (message: string): never => {
    throw new Error(`${label}: ${message}`);
  };
  if (value === undefined || value === null || value === "") return undefined;
  if (type === "dateRange") {
    const range = metadataDateRange(value);
    if (!range.start && !range.end) return undefined;
    if (!validDate(range.start) || !validDate(range.end))
      return fail("informe as duas datas válidas do período.");
    if (range.start > range.end)
      return fail("a data final deve ser igual ou posterior à inicial.");
    return range;
  }
  if (type === "multiSelect") {
    let parsed = value;
    if (typeof parsed === "string") {
      if (!parsed.trim()) return undefined;
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return fail('use uma lista JSON, como ["A", "B"] ou [1, 2].');
      }
    }
    if (!Array.isArray(parsed) || parsed.some((item) => !isScalar(item)))
      return fail("a lista deve conter apenas textos, números ou booleanos.");
    return parsed;
  }
  if (typeof value === "object") return fail("informe um valor simples.");
  const text = String(value).trim();
  if (!text) return undefined;
  if (type === "boolean") {
    if (value === true || text === "true" || text === "1") return true;
    if (value === false || text === "false" || text === "0") return false;
    return fail("selecione Sim ou Não.");
  }
  if (type === "integer" || type === "decimal") {
    const number = Number(text.replace(",", "."));
    if (
      typeof value === "boolean" ||
      !Number.isFinite(number) ||
      (type === "integer" && !Number.isSafeInteger(number))
    )
      return fail(
        type === "integer"
          ? "informe um número inteiro válido."
          : "informe um número válido.",
      );
    return number;
  }
  if (type === "date" && !validDate(text))
    return fail("informe uma data válida.");
  if (type === "time" && !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(text))
    return fail("informe um horário válido.");
  if (type === "datetime" && Number.isNaN(new Date(text).getTime()))
    return fail("informe data e hora válidas.");
  if (
    type === "uuid" &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      text,
    )
  )
    return fail("informe um UUID válido.");
  return type === "select" ? value : String(value);
}

export function parseMetadataOptions(
  text: unknown,
): NonNullable<ReportParameter["options"]> {
  try {
    const parsed: unknown = JSON.parse(String(text ?? "[]"));
    if (
      !Array.isArray(parsed) ||
      parsed.some(
        (option) =>
          !option ||
          typeof option !== "object" ||
          !isScalar(option.value) ||
          typeof option.label !== "string" ||
          !option.label.trim(),
      )
    )
      throw new Error();
    const options = parsed as NonNullable<ReportParameter["options"]>;
    if (
      new Set(options.map((option) => String(option.value))).size !==
      options.length
    )
      throw new Error();
    return options;
  } catch {
    throw new Error(
      'Opções: use valores únicos e rótulos preenchidos, como [{"value":"1","label":"Opção 1"}].',
    );
  }
}

export function normalizeMetadata(
  kind: MetadataKind,
  form: Record<string, unknown>,
  context: {
    fields: ReportField[];
    groups: ReportGroup[];
    originalName?: string;
    reservedNames?: string[];
    allowSqlSource?: boolean;
    entity?: {
      id: number;
      active: boolean;
      isPresent?: boolean;
      fields: Array<{
        id: number;
        visible: boolean;
        isPresent?: boolean;
        sensitive?: boolean;
      }>;
    } | null;
  },
): Record<string, unknown> {
  const result = { ...form };
  delete result.optionsJson;
  const name = String(form.name ?? "").trim();
  if (kind !== "field" && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name))
    throw new Error(
      "O nome deve começar com letra ou sublinhado e conter apenas letras, números e sublinhados.",
    );
  result.name = name;
  if (name !== context.originalName && context.reservedNames?.includes(name))
    throw new Error("Já existe um item com este nome.");
  result.label = String(form.label ?? "").trim() || name;
  if (
    kind === "group" &&
    context.groups.some(
      (group) => group.name === name && group.name !== context.originalName,
    )
  )
    throw new Error("Já existe um grupo com este nome.");
  if (kind === "group" || kind === "variable") {
    if (kind === "group" || form.calculation !== "count" || form.fieldName) {
      if (!context.fields.some((field) => field.name === form.fieldName))
        throw new Error("Selecione um campo válido.");
    }
    if (
      kind === "variable" &&
      form.resetType === "group" &&
      !context.groups.some(
        (group) =>
          group.name === form.resetGroupName && group.enabled !== false,
      )
    )
      throw new Error("Selecione um grupo ativo para reiniciar o cálculo.");
    if (kind === "variable" && form.resetType !== "group")
      delete result.resetGroupName;
  }
  if (kind === "parameter") {
    const type = String(form.type ?? "text");
    result.defaultValue = parseMetadataValue(
      type,
      form.defaultValue,
      "Valor padrão",
    );
    result.sampleValue = parseMetadataValue(
      type,
      form.sampleValue,
      "Valor de teste",
    );
    if (form.source !== "SQL") delete result.sqlOptions;
    if (form.source === "SQL") {
      if (!context.allowSqlSource || !["select", "multiSelect"].includes(type))
        throw new Error(
          "A origem SQL está disponível para seleções do Dashboard.",
        );
      const options = form.sqlOptions as ReportParameter["sqlOptions"];
      if (
        !options ||
        !["VRMASTER", "PDT_CONNECT"].includes(options.dataSource) ||
        !options.sqlText?.trim()
      )
        throw new Error("Informe a fonte de dados e a SQL das opções.");
      result.sqlOptions = {
        dataSource: options.dataSource,
        sqlText: options.sqlText.trim(),
        ...(options.valueSemantic === "STORE_ID" ? { valueSemantic: "STORE_ID" } : {}),
      };
      delete result.dictionaryEntityId;
      delete result.valueFieldId;
      delete result.displayFieldId;
      delete result.options;
    } else if (form.source === "DATA_DICTIONARY") {
      const entity = context.entity;
      if (
        !entity ||
        entity.id !== Number(form.dictionaryEntityId) ||
        !entity.active ||
        entity.isPresent === false
      )
        throw new Error(
          "Selecione uma entidade disponível do dicionário de dados.",
        );
      for (const key of ["valueFieldId", "displayFieldId"] as const) {
        const fieldId = Number(form[key]);
        if (
          !entity.fields.some(
            (field) =>
              field.id === fieldId &&
              field.visible &&
              field.isPresent !== false &&
              !field.sensitive,
          )
        )
          throw new Error(
            key === "valueFieldId"
              ? "Selecione um campo de valor disponível."
              : "Selecione um campo de exibição disponível.",
          );
        result[key] = fieldId;
      }
      result.dictionaryEntityId = entity.id;
      delete result.options;
    } else {
      delete result.dictionaryEntityId;
      delete result.valueFieldId;
      delete result.displayFieldId;
      if (type === "select" || type === "multiSelect") {
        const options = parseMetadataOptions(form.optionsJson);
        if (form.source === "STATIC" && !options.length)
          throw new Error("Cadastre ao menos uma opção estática.");
        result.options = options;
        if (options.length) {
          for (const key of ["defaultValue", "sampleValue"] as const) {
            const selected = result[key];
            if (selected === undefined) continue;
            const values = Array.isArray(selected) ? selected : [selected];
            const normalized = values.map((item) => {
              const option = options.find(
                (candidate) => String(candidate.value) === String(item),
              );
              if (!option)
                throw new Error(
                  `${key === "defaultValue" ? "Valor padrão" : "Valor de teste"}: selecione valores cadastrados nas opções.`,
                );
              return option.value;
            });
            result[key] = type === "multiSelect" ? normalized : normalized[0];
          }
        }
      } else delete result.options;
    }
  }
  return result;
}

function isScalar(value: unknown): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
