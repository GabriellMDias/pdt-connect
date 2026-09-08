import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../../components/inputs/DefaultButton";
import StoreSelect from "../../../../components/inputs/StoreSelect";
import Tag from "../../../../components/Tag";
import { getParameter, patchParameter } from "../services/parametersApi";
import type {
  ParameterEffective,
  ParameterListItem,
} from "../types/parameters";
import { ValueEditor } from "./ValueEditors";

type Source = ParameterListItem["source"];

type DraftState = {
  value: unknown;
  originalValue: unknown;
  source: Source;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  saved: boolean;
};

type PendingChange = {
  key: string;
  item: ParameterListItem;
  storeId: number | null;
  draft: DraftState;
};

const GLOBAL_TARGET = "GLOBAL";
const SECRET_MASK = "********";
const SECRET_PARAMETER_CODES = new Set(["SMTP_PASSWORD", "WEATHER_API_KEY"]);
const SENSITIVE_CODE_PATTERN =
  /(password|senha|secret|token|x-token|client[_.-]?secret|refresh[_.-]?token|api[_.-]?key|access[_.-]?key)/i;

function isSensitiveParameter(code: string) {
  return SECRET_PARAMETER_CODES.has(code) || SENSITIVE_CODE_PATTERN.test(code);
}

function targetKey(code: string, storeId: number | null) {
  return `${code}::${storeId ?? GLOBAL_TARGET}`;
}

function parseTargetKey(key: string) {
  const separatorIndex = key.lastIndexOf("::");
  const code = key.slice(0, separatorIndex);
  const rawStoreId = key.slice(separatorIndex + 2);
  return {
    code,
    storeId: rawStoreId === GLOBAL_TARGET ? null : Number(rawStoreId),
  };
}

function valueForEditor(
  item: Pick<ParameterListItem, "code" | "type" | "value">,
) {
  if (!isSensitiveParameter(item.code)) {
    return normalizeForEditor(item.type, item.value);
  }

  if (item.value == null || item.value === "") {
    return "";
  }

  return SECRET_MASK;
}

function normalizeForEditor(type: ParameterListItem["type"], value: unknown) {
  switch (type) {
    case "BOOL": {
      if (typeof value === "boolean") return value;
      if (typeof value === "number") return value !== 0;
      if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();
        if (normalized === "true" || normalized === "1") return true;
        if (normalized === "false" || normalized === "0" || normalized === "")
          return false;
      }
      return Boolean(value);
    }
    case "INT": {
      if (value === null || value === undefined || value === "") return null;
      if (typeof value === "number" && Number.isInteger(value)) return value;
      const normalized = String(value).trim();
      return /^-?\d+$/.test(normalized) ? Number(normalized) : null;
    }
    case "DECIMAL": {
      if (value === null || value === undefined || value === "") return null;
      if (typeof value === "number" && Number.isFinite(value))
        return String(value);
      const normalized = String(value).trim().replace(",", ".");
      return /^-?\d+(\.\d+)?$/.test(normalized) ? normalized : null;
    }
    case "JSON": {
      if (value == null || value === "") return null;
      if (typeof value === "object") return value;
      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch {
          return null;
        }
      }
      return null;
    }
    case "STRING":
    default:
      return value == null ? "" : String(value);
  }
}

function toWireString(value: unknown, type: ParameterListItem["type"]): string {
  switch (type) {
    case "STRING":
      return value == null ? "" : String(value);
    case "INT": {
      if (value == null || value === "") return "";
      const normalized = String(value).trim();
      if (/^-?\d+$/.test(normalized)) return normalized;
      throw new Error("Valor invalido: esperado inteiro.");
    }
    case "BOOL":
      return value ? "true" : "false";
    case "DECIMAL": {
      if (value == null || value === "") return "";
      const normalized = String(value).trim().replace(",", ".");
      if (/^-?\d+(\.\d+)?$/.test(normalized)) return normalized;
      throw new Error("Valor invalido: esperado numero decimal.");
    }
    case "JSON": {
      if (value == null || value === "") return "";
      try {
        return JSON.stringify(value);
      } catch {
        throw new Error("JSON invalido.");
      }
    }
    default:
      return String(value ?? "");
  }
}

function valuesEqual(type: ParameterListItem["type"], a: unknown, b: unknown) {
  if (type === "BOOL") return Boolean(a) === Boolean(b);
  if (type === "INT")
    return (a == null ? "" : String(a)) === (b == null ? "" : String(b));
  if (type === "DECIMAL")
    return (a == null ? "" : String(a)) === (b == null ? "" : String(b));
  if (type === "JSON")
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  return (a == null ? "" : String(a)) === (b == null ? "" : String(b));
}

function draftFromItem(item: ParameterListItem): DraftState {
  const value = valueForEditor(item);
  return {
    value,
    originalValue: value,
    source: item.source ?? null,
    loaded: true,
    loading: false,
    error: null,
    saved: false,
  };
}

function draftFromEffective(
  item: ParameterListItem,
  effective: ParameterEffective,
): DraftState {
  const value = valueForEditor({
    code: item.code,
    type: item.type,
    value: effective.value,
  });

  return {
    value,
    originalValue: value,
    source: effective.source,
    loaded: true,
    loading: false,
    error: null,
    saved: false,
  };
}

function isDraftDirty(item: ParameterListItem, draft: DraftState) {
  if (draft.loading || !draft.loaded) return false;
  if (
    isSensitiveParameter(item.code) &&
    draft.value === SECRET_MASK &&
    draft.originalValue === SECRET_MASK
  ) {
    return false;
  }
  return !valuesEqual(item.type, draft.value, draft.originalValue);
}

function typeLabel(type: ParameterListItem["type"]) {
  switch (type) {
    case "BOOL":
      return "Booleano";
    case "INT":
      return "Inteiro";
    case "DECIMAL":
      return "Decimal";
    case "JSON":
      return "JSON";
    default:
      return "Texto";
  }
}

function scopeLabel(scope: ParameterListItem["scope"]) {
  switch (scope) {
    case "STORE":
      return "Loja";
    case "BOTH":
      return "Global/Loja";
    default:
      return "Global";
  }
}

function sourceLabel(source: Source) {
  if (source === "STORE") return "Override loja";
  if (source === "GLOBAL") return "Global";
  return "Sem valor";
}

function sourceClassName(source: Source) {
  if (source === "STORE") {
    return "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200";
  }

  if (source === "GLOBAL") {
    return "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/12 dark:text-sky-200";
  }

  return "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200";
}

function scopeClassName(scope: ParameterListItem["scope"]) {
  if (scope === "STORE") {
    return "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/35 dark:bg-violet-500/12 dark:text-violet-200";
  }

  if (scope === "BOTH") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/12 dark:text-emerald-200";
  }

  return "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200";
}

function groupLabel(item: ParameterListItem) {
  return item.groupName || item.group || "Sem grupo";
}

function helperText(item: ParameterListItem, storeId: number | null) {
  if (item.scope === "GLOBAL") return "Parametro global.";
  if (item.scope === "STORE" && !storeId)
    return "Selecione uma loja para editar este parametro.";
  if (item.scope === "STORE" && storeId)
    return `Valor especifico da loja #${storeId}.`;
  if (item.scope === "BOTH" && !storeId)
    return "Sem loja selecionada: edita o valor global padrao.";
  return `Editando override para a loja #${storeId}.`;
}

export default function ParameterTable({
  token,
  items,
  allItems,
  title = "Parametros",
  emptyText = "Nenhum parametro encontrado.",
  showGroupLabel = false,
}: {
  token: string | null | undefined;
  items: ParameterListItem[];
  allItems: ParameterListItem[];
  title?: string;
  emptyText?: string;
  showGroupLabel?: boolean;
}) {
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [selectedStoreByCode, setSelectedStoreByCode] = useState<
    Record<string, number | null>
  >({});
  const [savingAll, setSavingAll] = useState(false);

  const itemByCode = useMemo(() => {
    const map = new Map<string, ParameterListItem>();
    for (const item of allItems) map.set(item.code, item);
    return map;
  }, [allItems]);

  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const item of allItems) {
        const key = targetKey(item.code, null);
        const current = next[key];
        if (!current || !isDraftDirty(item, current)) {
          next[key] = draftFromItem(item);
        }
      }
      return next;
    });
  }, [allItems]);

  const ensureDraftForTarget = useCallback(
    async (item: ParameterListItem, storeId: number | null) => {
      const key = targetKey(item.code, storeId);

      if (storeId === null) {
        setDrafts((prev) =>
          prev[key] ? prev : { ...prev, [key]: draftFromItem(item) },
        );
        return;
      }

      const currentDraft = drafts[key];
      if (currentDraft?.loaded || currentDraft?.loading) return;

      setDrafts((prev) => {
        return {
          ...prev,
          [key]: {
            value: null,
            originalValue: null,
            source: null,
            loaded: false,
            loading: true,
            error: null,
            saved: false,
          },
        };
      });

      try {
        const effective = await getParameter(token, item.code, storeId);
        setDrafts((prev) => ({
          ...prev,
          [key]: draftFromEffective(item, effective),
        }));
      } catch (error) {
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || {
              value: null,
              originalValue: null,
              source: null,
              loaded: false,
              loading: false,
              saved: false,
            }),
            loading: false,
            error:
              error instanceof Error
                ? error.message
                : "Erro ao carregar valor da loja.",
          },
        }));
      }
    },
    [drafts, token],
  );

  const handleStoreChange = useCallback(
    (item: ParameterListItem, storeId: number | null) => {
      setSelectedStoreByCode((prev) => ({ ...prev, [item.code]: storeId }));
      void ensureDraftForTarget(item, storeId);
    },
    [ensureDraftForTarget],
  );

  const updateDraftValue = useCallback(
    (item: ParameterListItem, storeId: number | null, value: unknown) => {
      const key = targetKey(item.code, storeId);
      setDrafts((prev) => {
        const current = prev[key] || draftFromItem(item);
        return {
          ...prev,
          [key]: {
            ...current,
            value,
            loaded: true,
            loading: false,
            error: null,
            saved: false,
          },
        };
      });
    },
    [],
  );

  const pendingChanges = useMemo<PendingChange[]>(() => {
    const changes: PendingChange[] = [];
    for (const [key, draft] of Object.entries(drafts)) {
      const { code, storeId } = parseTargetKey(key);
      const item = itemByCode.get(code);
      if (!item) continue;
      if (isDraftDirty(item, draft))
        changes.push({ key, item, storeId, draft });
    }
    return changes;
  }, [drafts, itemByCode]);

  const itemCountText = useMemo(() => {
    const count = items.length;
    return `${count.toLocaleString("pt-BR")} parametro${count === 1 ? "" : "s"}`;
  }, [items.length]);

  async function handleSaveAll() {
    if (savingAll || pendingChanges.length === 0) return;

    setSavingAll(true);
    const theme = document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
    let savedCount = 0;
    let failedCount = 0;

    for (const change of pendingChanges) {
      const { key, item, storeId, draft } = change;

      if (item.scope === "STORE" && storeId === null) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error: "Selecione uma loja para salvar este parametro.",
          },
        }));
        continue;
      }

      if (item.scope === "GLOBAL" && storeId !== null) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error: "Parametro global nao aceita loja.",
          },
        }));
        continue;
      }

      if (isSensitiveParameter(item.code) && draft.value === SECRET_MASK) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error:
              "Informe um novo valor para alterar este parametro sensivel.",
          },
        }));
        continue;
      }

      let wireValue: string;
      try {
        wireValue = toWireString(draft.value, item.type);
      } catch (error) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error: error instanceof Error ? error.message : "Valor invalido.",
          },
        }));
        continue;
      }

      setDrafts((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          error: null,
          saved: false,
        },
      }));

      try {
        const effective = await patchParameter(
          token,
          item.code,
          wireValue,
          storeId ?? undefined,
        );
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...draftFromEffective(item, effective),
            saved: true,
          },
        }));
        savedCount += 1;
      } catch (error) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error: error instanceof Error ? error.message : "Erro ao salvar.",
          },
        }));
      }
    }

    setSavingAll(false);

    if (savedCount > 0 && failedCount === 0) {
      toast.success("Alteracoes salvas com sucesso.", { theme });
    } else if (savedCount > 0) {
      toast.warn(
        `${savedCount} alteracao(oes) salva(s), ${failedCount} com erro.`,
        { theme },
      );
    } else {
      toast.error("Nao foi possivel salvar as alteracoes.", { theme });
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-sm dark:border-white/10 dark:bg-pilar-default-bg-dark/30">
        <div className="flex flex-none flex-col gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-3 dark:border-white/10 dark:bg-pilar-default-bg2-dark lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-neutral-800 dark:text-neutral-100">
              {title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-neutral-300 bg-white px-3 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
                {itemCountText}
              </span>
              {pendingChanges.length > 0 && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200">
                  {pendingChanges.length.toLocaleString("pt-BR")} alteracao
                  {pendingChanges.length === 1 ? "" : "es"} pendente
                  {pendingChanges.length === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>

          <DefaultButton
            type="button"
            onClick={handleSaveAll}
            disabled={savingAll || pendingChanges.length === 0}
            className="w-full rounded-lg px-3 py-2 text-sm lg:w-auto"
          >
            {savingAll ? "Salvando..." : "Salvar alteracoes"}
          </DefaultButton>
        </div>

        {items.length === 0 ? (
          <div className="grid min-h-[220px] place-items-center px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
            {emptyText}
          </div>
        ) : (
          <div className="min-h-0 flex-1 divide-y divide-neutral-200 overflow-y-auto overflow-x-hidden dark:divide-white/10">
            {items.map((item) => {
              const storeId =
                item.scope === "GLOBAL"
                  ? null
                  : (selectedStoreByCode[item.code] ?? null);
              const key = targetKey(item.code, storeId);
              const draft = drafts[key] || draftFromItem(item);
              const dirty = isDraftDirty(item, draft);
              const disabled =
                savingAll ||
                draft.loading ||
                Boolean(draft.error && !draft.loaded) ||
                (item.scope === "STORE" && storeId === null);
              const isSensitive = isSensitiveParameter(item.code);

              return (
                <div
                  key={item.code}
                  className={`grid min-w-0 gap-4 px-4 py-4 transition-colors hover:bg-neutral-50/80 dark:hover:bg-white/[0.03] xl:grid-cols-[minmax(260px,1fr)_minmax(230px,320px)_minmax(320px,560px)] ${
                    dirty ? "bg-amber-50/55 dark:bg-amber-500/10" : ""
                  }`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="break-all font-mono text-xs font-semibold text-neutral-800 dark:text-neutral-100">
                        {item.code}
                      </span>
                      <p className="text-sm leading-5 text-neutral-600 dark:text-neutral-300">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {showGroupLabel && (
                        <Tag className="border-neutral-300 bg-white text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200">
                          {groupLabel(item)}
                        </Tag>
                      )}
                      <Tag className="border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200">
                        {typeLabel(item.type)}
                      </Tag>
                      <Tag className={scopeClassName(item.scope)}>
                        {scopeLabel(item.scope)}
                      </Tag>
                      <Tag className={sourceClassName(draft.source)}>
                        {sourceLabel(draft.source)}
                      </Tag>
                      {dirty && (
                        <Tag className="border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-200">
                          Alterado
                        </Tag>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      {item.scope === "GLOBAL" ? "Aplicacao" : "Loja"}
                    </span>
                    {item.scope === "GLOBAL" ? (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-600 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-300">
                        Valor global
                      </div>
                    ) : (
                      <StoreSelect
                        value={storeId}
                        onChange={(id) => handleStoreChange(item, id)}
                        placeholder={
                          item.scope === "BOTH"
                            ? "Valor global padrao"
                            : "Selecione a loja..."
                        }
                        syncUrl={false}
                        onlyActive
                        autoSelectIfSingle={item.scope === "STORE"}
                        className="w-full"
                        disabled={savingAll}
                      />
                    )}
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {helperText(item, storeId)}
                    </p>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Valor
                    </span>
                    {draft.loading ? (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-400">
                        Carregando valor da loja...
                      </div>
                    ) : (
                      <ValueEditor
                        type={item.type}
                        value={draft.value}
                        onChange={(value) =>
                          updateDraftValue(item, storeId, value)
                        }
                        disabled={disabled}
                        secret={isSensitive}
                      />
                    )}
                    {draft.error && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-300">
                        {draft.error}
                      </p>
                    )}
                    {draft.saved && !draft.error && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        Salvo com sucesso.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
