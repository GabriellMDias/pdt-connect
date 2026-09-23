import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Popover from "@mui/material/Popover";
import { useVirtualizer } from "@tanstack/react-virtual";
import DefaultButton from "../../components/inputs/DefaultButton";
import {
  dashboardRequest,
  type DashboardDistinct,
  type DashboardFilter,
  type DashboardScalar,
} from "./api";
import { DashboardBlockCache } from "./block-cache";
import { queueDashboardRequest } from "./request-queue";

type Props = {
  anchor: HTMLElement;
  field: string;
  label: string;
  endpoint: string;
  versionId: string;
  parameters: Record<string, unknown>;
  token?: string | null;
  filters: DashboardFilter[];
  onApply: (filter?: DashboardFilter) => void;
  onClose: () => void;
};

export default function ColumnFilterPopover(props: Props) {
  const current = props.filters.find((filter) => filter.field === props.field);
  const [all, setAll] = useState(!current || current.operator === "notIn");
  const [values, setValues] = useState<Set<DashboardScalar>>(
    () =>
      new Set(
        current?.values ??
          (current?.operator === "eq" ? [current.value ?? null] : []),
      ),
  );
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const toggle = (value: DashboardScalar) => {
    if (!values.has(value) && values.size >= 1000) {
      setError(
        "Limite de 1.000 valores selecionados ou excluídos. Refine o filtro.",
      );
      return;
    }
    setError("");
    setValues((previous) => {
      const next = new Set(previous);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };
  return (
    <Popover
      open
      anchorEl={props.anchor}
      onClose={props.onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      slotProps={{
        paper: {
          sx: { width: 320, maxWidth: "calc(100vw - 32px)", borderRadius: 2 },
        },
      }}
    >
      <div
        role="dialog"
        aria-label={`Filtrar ${props.label}`}
        className="space-y-3 bg-white p-3 text-sm text-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
      >
        <div className="font-medium">{props.label}</div>
        <input
          aria-label={`Pesquisar ${props.label}`}
          placeholder="Pesquisar valores"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700"
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={all && values.size === 0}
            ref={(element) => {
              if (element) element.indeterminate = values.size > 0;
            }}
            onChange={() => {
              setAll(!(all && values.size === 0));
              setValues(new Set());
              setError("");
            }}
          />
          Selecionar todos
        </label>
        <p className="text-xs text-neutral-500">
          A pesquisa apenas localiza valores. Selecionar todos inclui todos os
          valores da coluna.
        </p>
        <DistinctOptions
          key={query}
          {...props}
          search={query}
          all={all}
          selected={values}
          onToggle={toggle}
        />
        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <DefaultButton variant="secondary" onClick={props.onClose}>
            Cancelar
          </DefaultButton>
          <DefaultButton
            onClick={() =>
              props.onApply(
                all && values.size === 0
                  ? undefined
                  : {
                      field: props.field,
                      operator: all ? "notIn" : "in",
                      values: [...values],
                    },
              )
            }
          >
            Aplicar
          </DefaultButton>
        </div>
      </div>
    </Popover>
  );
}

function DistinctOptions(
  props: Props & {
    search: string;
    all: boolean;
    selected: Set<DashboardScalar>;
    onToggle: (value: DashboardScalar) => void;
  },
) {
  const { token, endpoint, parameters, versionId, field, filters, search } =
    props;
  const fetchBlock = useCallback(
    async (offset: number, limit: number, signal: AbortSignal) => {
      const result = await queueDashboardRequest(signal, () =>
        dashboardRequest<DashboardDistinct>(
          token,
          `${endpoint}/distinct`,
          "POST",
          {
            parameters,
            expectedVersionId: versionId,
            field,
            search,
            offset,
            limit,
            filters,
          },
          signal,
        ),
      );
      if (result.versionId !== versionId)
        throw new Error("A versão foi alterada. Recarregue o Dashboard.");
      return { ...result, rows: result.values.map((value) => ({ value })) };
    },
    [token, endpoint, parameters, versionId, field, filters, search],
  );
  const [store, setStore] = useState<DashboardBlockCache<{
    value: DashboardScalar;
  }> | null>(null);
  useEffect(() => {
    // Shared sparse LRU: at most 400 options, while the DOM only contains the viewport.
    const next = new DashboardBlockCache({
      chunkSize: 50,
      maxCachedChunks: 8,
      preloadThreshold: 10,
      fetchBlock,
    });
    setStore(next);
    next.setRange(0, 10);
    return () => next.dispose();
  }, [fetchBlock]);
  return store ? (
    <OptionsViewport
      store={store}
      all={props.all}
      selected={props.selected}
      onToggle={props.onToggle}
    />
  ) : (
    <p role="status">Carregando...</p>
  );
}

function OptionsViewport({
  store,
  all,
  selected,
  onToggle,
}: {
  store: DashboardBlockCache<{ value: DashboardScalar }>;
  all: boolean;
  selected: Set<DashboardScalar>;
  onToggle: (value: DashboardScalar) => void;
}) {
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: snapshot.count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 36,
    overscan: 4,
    initialRect: { width: 280, height: 252 },
  });
  const items = virtualizer.getVirtualItems();
  const first = items[0]?.index;
  const last = items[items.length - 1]?.index;
  useEffect(() => {
    if (first !== undefined && last !== undefined) store.setRange(first, last);
  }, [store, first, last]);
  return (
    <>
      <div
        ref={scrollRef}
        data-distinct-viewport
        style={{ height: 252, overflow: "auto", position: "relative" }}
      >
        <div
          style={{ height: virtualizer.getTotalSize(), position: "relative" }}
        >
          {items.map((item) => {
            const row = store.getRow(item.index);
            return (
              <div
                key={item.key}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: item.size,
                  transform: `translateY(${item.start}px)`,
                }}
              >
                {row ? (
                  <label className="flex h-full cursor-pointer items-center gap-2 px-1 hover:bg-neutral-50 dark:hover:bg-neutral-800">
                    <input
                      type="checkbox"
                      checked={
                        all ? !selected.has(row.value) : selected.has(row.value)
                      }
                      onChange={() => onToggle(row.value)}
                    />
                    <span
                      className="truncate"
                      title={String(row.value ?? "(Vazio)")}
                    >
                      {row.value === null
                        ? "(Vazio)"
                        : row.value === true
                          ? "Sim"
                          : row.value === false
                            ? "Não"
                            : String(row.value)}
                    </span>
                  </label>
                ) : (
                  <span role="status">Carregando...</span>
                )}
              </div>
            );
          })}
        </div>
        {!snapshot.count && <p>Sem valores</p>}
      </div>
      {snapshot.error && (
        <div role="alert" className="text-xs text-red-600">
          {snapshot.error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => store.retry()}
          >
            Tentar novamente
          </button>
        </div>
      )}
    </>
  );
}
