import CheckIcon from "@mui/icons-material/Check";
import { useMemo } from "react";
import MultiSelect, { type Option } from "../../../../components/inputs/MultiSelect";
import type { PermissionCatalogEntry, Store } from "../types";
import { preservedStoresNotice } from "../utils";
import Badge from "./Badge";

export type PermissionValue = { global: boolean; stores: number[] };

type Props = {
  catalogItem: PermissionCatalogEntry;
  value: PermissionValue;
  stores: Store[];
  groupPath?: string;
  onToggleGlobal: (checked: boolean) => void;
  onSetStores: (storeIds: number[]) => void;
  changed: boolean;
  disabled: boolean;
};

export default function PermissionRow({
  catalogItem: p,
  value: state,
  stores,
  groupPath,
  onToggleGlobal,
  onSetStores,
  changed,
  disabled,
}: Props) {
  const selectedStoreIds = useMemo(
    () => Array.from(new Set(state.stores)),
    [state.stores],
  );

  const storeOptions = useMemo<Option[]>(() => {
    const options = stores.map((s) => ({
      value: String(s.id),
      label: `${s.storeName} (#${s.id})`,
    }));
    const known = new Set(options.map((option) => String(option.value)));

    for (const storeId of selectedStoreIds) {
      if (!known.has(String(storeId))) {
        options.push({ value: String(storeId), label: `Loja #${storeId}` });
      }
    }

    return options;
  }, [selectedStoreIds, stores]);

  const storeCount = selectedStoreIds.length;
  const granted = state.global || storeCount > 0;

  return (
    <div
      className={`grid min-w-0 gap-3 border-b border-neutral-200 px-4 py-3 transition-colors lg:grid-cols-[minmax(280px,1fr)_150px_minmax(340px,1.35fr)] ${
        changed
          ? "bg-emerald-50/75 dark:bg-emerald-500/10"
          : "bg-white dark:bg-transparent"
      } dark:border-white/10`}
    >
      <div className="min-w-0 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm text-neutral-800 dark:text-neutral-100">{p.label}</strong>
          <Badge tone={granted ? "success" : "neutral"}>{granted ? "ativa" : "inativa"}</Badge>
          {changed && <Badge tone="info">alterado</Badge>}
        </div>
        <code className="break-all text-xs text-neutral-500 dark:text-neutral-400">
          {groupPath ? `${groupPath}/${p.code}` : p.code}
        </code>
      </div>

      <div className="flex items-start lg:items-center">
        <button
          type="button"
          role="switch"
          disabled={disabled}
          aria-checked={state.global}
          onClick={() => onToggleGlobal(!state.global)}
          className={`inline-flex w-full max-w-[150px] items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
            state.global
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
              : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-white/15 dark:bg-pilar-default-bg-dark dark:text-neutral-300 dark:hover:bg-white/10"
          }`}
        >
          <span className="truncate">Global</span>
          <span className={`relative h-5 w-9 flex-none overflow-hidden rounded-full transition-colors ${state.global ? "bg-emerald-500" : "bg-neutral-300 dark:bg-neutral-600"}`}>
            <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${state.global ? "translate-x-4" : "translate-x-0"}`} />
          </span>
          <span className="sr-only">
            {state.global ? "Global ativo" : "Global inativo"}
          </span>
        </button>
      </div>

      <div className="min-w-0">
        {p.useStorePermission ? (
          state.global ? (
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
              <CheckIcon fontSize="small" />
              <span>Valido para todas as lojas</span>
            </div>
          ) : (
            <div className="min-w-0 space-y-2">
              <span className="block text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {storeCount} de {stores.length} loja{stores.length === 1 ? "" : "s"} selecionada{storeCount === 1 ? "" : "s"}
              </span>
              {stores.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 dark:border-white/15 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-400">
                  Nenhuma loja disponivel.
                </div>
              ) : (
                <MultiSelect
                  disabled={disabled}
                  options={storeOptions}
                  value={selectedStoreIds.map(String)}
                  onChange={(values) => {
                    const next = values
                      .map((value) => Number(value))
                      .filter((value) => Number.isFinite(value) && value !== 0);
                    onSetStores(Array.from(new Set(next)));
                  }}
                  placeholder="Selecione as lojas..."
                  className="w-full"
                  searchable
                  showSelectAll={storeOptions.length > 1}
                  clearable
                  maxMenuHeight={220}
                />
              )}
            </div>
          )
        ) : storeCount > 0 ? (
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            {preservedStoresNotice(selectedStoreIds)}
          </p>
        ) : (
          <div
            className={`inline-flex rounded-lg border px-3 py-2 text-sm ${
              state.global
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                : "border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-white/10 dark:bg-pilar-default-bg-dark/35 dark:text-neutral-400"
            }`}
          >
            {state.global ? "Permissão concedida" : "Permissão não concedida"}
          </div>
        )}
      </div>
    </div>
  );
}
