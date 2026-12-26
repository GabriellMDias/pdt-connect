import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import DefaultButton from "../../../../components/inputs/DefaultButton";
import StoreSelect from "../../../../components/inputs/StoreSelect";
import Tag from "../../../../components/Tag";
import { getParameter, matchesValueError, patchParameter } from "../services/parametersApi";
import { jsonEditorText, validJsonText } from "../services/parameterJson";
import { numericParameterText } from "../services/parameterNumbers";
import { isSecretPlaceholder, isSensitiveParameter, SECRET_MASK } from "../services/parameterSecrets";
import type {
  InvalidParameterValue,
  ParameterEffective,
  ParameterListItem,
} from "../types/parameters";
import { ValueEditor } from "./ValueEditors";

type Source = ParameterListItem["source"];

type DraftState = {
  value: unknown;
  originalValue: unknown;
  dirty: boolean;
  source: Source;
  valueError?: ParameterListItem["valueError"];
  replacing?: boolean;
  inputError?: string;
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
  item: ParameterListItem,
) {
  if (!isSensitiveParameter(item.code)) {
    if (item.type === "JSON") return jsonEditorText(item);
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
    case "INT":
    case "DECIMAL":
    case "STRING":
    default:
      return value == null ? "" : String(value);
  }
}

type PreparedValue = { text: string; error?: undefined } | { error: string; text?: undefined };

function prepareValue(value: unknown, { code, type }: ParameterListItem): PreparedValue {
  if (isSensitiveParameter(code) && isSecretPlaceholder(value)) {
    return { error: "Informe um novo valor ou cancele a alteração. A máscara é reservada." };
  }
  switch (type) {
    case "BOOL":
      return { text: value ? "true" : "false" };
    case "INT":
    case "DECIMAL": {
      const text = numericParameterText(type, value);
      if (text !== null) return { text };
      return { error: type === "INT"
        ? "Informe um inteiro entre -9007199254740991 e 9007199254740991."
        : "Informe um número decimal sem separador de milhares." };
    }
    case "JSON":
      return validJsonText(value) ? { text: value } : { error: "JSON inválido. Revise o texto antes de salvar." };
    default:
      return { text: String(value ?? "") };
  }
}

function valuesEqual(type: ParameterListItem["type"], a: unknown, b: unknown) {
  if (type === "BOOL") return Boolean(a) === Boolean(b);
  return (a == null ? "" : String(a)) === (b == null ? "" : String(b));
}

function draftFromItem(item: ParameterListItem): DraftState {
  const value = valueForEditor(item);
  return {
    value,
    originalValue: value,
    dirty: false,
    source: item.source ?? null,
    valueError: item.valueError,
    loaded: true,
    loading: false,
    error: null,
    saved: false,
  };
}

function draftFromEffective(
  item: ParameterListItem,
  effective: ParameterEffective | InvalidParameterValue | null,
): DraftState {
  return draftFromItem({
    ...item,
    value: effective?.value ?? null,
    source: effective?.source ?? null,
    valueError: effective && "valueError" in effective ? effective.valueError : undefined,
  });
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
  if (item.code === "vr.prest_serv" && item.type === "JSON")
    return "Informe um objeto com a lista cpfs. Uma lista vazia pode remover vínculos de prestadores na próxima sincronização.";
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
  const confirmedGlobals = useRef(new Map<string, DraftState>());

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
        if (!current?.dirty) {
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
            dirty: false,
            source: null,
            loaded: false,
            loading: true,
            error: null,
            saved: false,
          },
        };
      });

      const globalBeforeRead = confirmedGlobals.current.get(item.code);
      try {
        const effective = await getParameter(token, item.code, storeId);
        if (effective && "valueError" in effective && !matchesValueError(effective.valueError, item.type)) {
          throw new Error("O tipo do parâmetro mudou.");
        }
        const globalAfterRead = confirmedGlobals.current.get(item.code);
        // O GET pode ter sido resolvido antes de uma gravação global confirmada nesta tela.
        const inherited = globalAfterRead && globalAfterRead !== globalBeforeRead && effective?.source !== "STORE";
        setDrafts((prev) => ({
          ...prev,
          [key]: inherited ? globalAfterRead : draftFromEffective(item, effective),
        }));
      } catch {
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || {
              value: null,
              originalValue: null,
              dirty: false,
              source: null,
              loaded: false,
              loading: false,
              saved: false,
            }),
            loading: false,
            error: "Não foi possível carregar o valor da loja.",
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
        const prepared = prepareValue(value, item);
        // Uma grafia equivalente de um INT herdado não deve criar um override.
        const comparable = item.type === "INT" && prepared.text !== undefined
          ? String(Number(prepared.text)) : value;
        // Uma primeira escolha explícita de false também configura um BOOL.
        const original = current.replacing && isSensitiveParameter(item.code) ? "" : current.originalValue;
        const dirty = (item.type === "BOOL" && current.source === null) ||
          !valuesEqual(item.type, comparable, original);
        return {
          ...prev,
          [key]: {
            ...current,
            value,
            dirty,
            inputError: dirty ? prepared.error : undefined,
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

  function toggleReplacement(key: string) {
    setDrafts(prev => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: {
          ...current,
          replacing: !current.replacing,
          value: current.replacing ? current.originalValue : "",
          dirty: false,
          inputError: undefined,
          error: null,
          saved: false,
        },
      };
    });
  }

  const pendingChanges = useMemo<PendingChange[]>(() => {
    const changes: PendingChange[] = [];
    for (const [key, draft] of Object.entries(drafts)) {
      const { code, storeId } = parseTargetKey(key);
      const item = itemByCode.get(code);
      if (!item) continue;
      if (draft.dirty)
        changes.push({ key, item, storeId, draft });
    }
    return changes;
  }, [drafts, itemByCode]);

  const invalidChanges = pendingChanges.filter(change => change.draft.inputError);
  const canSave = pendingChanges.length > invalidChanges.length;

  const itemCountText = useMemo(() => {
    const count = items.length;
    return `${count.toLocaleString("pt-BR")} parametro${count === 1 ? "" : "s"}`;
  }, [items.length]);

  async function handleSaveAll() {
    if (savingAll || !canSave) return;

    setSavingAll(true);
    const theme = document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
    let savedCount = 0;
    let failedCount = 0;

    for (const change of pendingChanges) {
      const { key, item, storeId, draft } = change;
      if (draft.inputError) {
        failedCount += 1;
        continue;
      }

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

      const prepared = prepareValue(draft.value, item);
      if (prepared.text === undefined) {
        failedCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            error: prepared.error,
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
          prepared.text,
          storeId ?? undefined,
        );
        const confirmed = draftFromEffective(item, effective);
        if (storeId === null) confirmedGlobals.current.set(item.code, confirmed);
        setDrafts((prev) => {
          const next = { ...prev, [key]: { ...confirmed, saved: true } };
          if (storeId !== null || item.scope !== "BOTH") return next;
          for (const [otherKey, other] of Object.entries(prev)) {
            const target = parseTargetKey(otherKey);
            if (target.code !== item.code || target.storeId === null) continue;
            if (!other.loaded || other.source === "STORE") continue;
            // Atualize a referência de comparação sem apagar o valor local ou o erro
            // de um override que ainda precisa ser gravado.
            next[otherKey] = other.dirty
              ? { ...other, originalValue: confirmed.value, source: confirmed.source, valueError: undefined }
              : confirmed;
          }
          return next;
        });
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
              {invalidChanges.length > 0 && (
                <span className="break-all text-xs text-red-600 dark:text-red-300">
                  Valor pendente de correção em {invalidChanges.map(({ item, storeId }) =>
                    `${item.code} (${storeId === null ? "global" : "loja #" + storeId})`
                  ).join(", ")}. Somente as demais alterações podem ser salvas.
                </span>
              )}
            </div>
          </div>

          <DefaultButton
            type="button"
            onClick={handleSaveAll}
            disabled={savingAll || !canSave}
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
              const { dirty } = draft;
              const disabled =
                savingAll ||
                draft.loading ||
                Boolean(draft.error && !draft.loaded) ||
                (item.scope === "STORE" && storeId === null);
              const isSensitive = isSensitiveParameter(item.code);
              const protectedValue = isSensitive && draft.originalValue === SECRET_MASK;
              const inheritedError = draft.source === "GLOBAL" && storeId !== null;
              const replacementType = item.type === "INT" ? "inteiro" : "JSON";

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
                    {draft.valueError && (
                      <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">
                        {typeLabel(item.type)} inválido no valor {draft.source === "STORE" ? "da loja" : "global"}.
                        {inheritedError && " Salvar cria um valor só para esta loja."}
                        {inheritedError && item.scope === "BOTH" && " Para corrigir o global, limpe a seleção de loja."}
                      </p>
                    )}
                    {protectedValue && !draft.replacing && (
                      <span className="mr-3 font-mono" aria-label="Valor protegido">{SECRET_MASK}</span>
                    )}
                    {(protectedValue || draft.valueError || draft.replacing) && (
                      <button
                        type="button"
                        className="cursor-pointer text-xs font-medium underline disabled:opacity-50"
                        disabled={disabled}
                        onClick={() => toggleReplacement(key)}
                      >
                        {protectedValue ? (draft.replacing ? "Cancelar alteração" : "Alterar segredo")
                          : draft.replacing ? "Cancelar substituição" : inheritedError
                          ? `Definir ${replacementType} da loja` : `Substituir ${replacementType}`}
                      </button>
                    )}
                    {draft.loading ? (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-400">
                        Carregando valor da loja...
                      </div>
                    ) : ((!draft.valueError && !protectedValue) || draft.replacing) && (
                      <ValueEditor
                        type={item.type}
                        value={draft.value}
                        ariaLabel={item.type !== "BOOL" ? `${typeLabel(item.type)} de ${item.code}` : undefined}
                        invalid={Boolean(draft.inputError)}
                        onChange={(value) =>
                          updateDraftValue(item, storeId, value)
                        }
                        disabled={disabled}
                        secret={isSensitive}
                      />
                    )}
                    {draft.inputError && (
                      <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">
                        {draft.inputError}
                      </p>
                    )}
                    {draft.error && (
                      <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">
                        {draft.error}
                        {!draft.loaded && storeId !== null && (
                          <button
                            type="button"
                            className="ml-2 cursor-pointer underline disabled:opacity-50"
                            disabled={savingAll || draft.loading}
                            onClick={() => void ensureDraftForTarget(item, storeId)}
                          >
                            Recarregar
                          </button>
                        )}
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
