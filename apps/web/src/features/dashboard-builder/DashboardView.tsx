import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import FilterListIcon from "@mui/icons-material/FilterList";
import { toast } from "react-toastify";
import { useParams } from "react-router-dom";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import { useAuth } from "../../hooks/useAuth";
import {
  dashboardRequest,
  runtimeBase,
  type Definition,
  type Level,
  type DashboardComponentEvent,
  type Component,
} from "./api";
import DashboardTable, { type DashboardTableViewState } from "./DashboardTable";
import DashboardText from "./DashboardText";
import DashboardDialog from "./DashboardDialog";
import DashboardParameterInput from "./DashboardParameterInput";
import { DASHBOARD_COLUMNS } from "./designer-geometry";
import {
  componentParameterValues,
  defaultDashboardParameterValue,
  parameterValuesKey,
} from "./parameter-values";
import {
  levelArgumentsFromRow,
  type LevelNavigationEntry,
} from "./level-navigation";
import { doubleClickTransition } from "./dashboard-events";

export function DashboardView({
  definition,
  id,
  runtime,
}: {
  definition: Definition;
  id: string;
  runtime: boolean;
}) {
  const { token } = useAuth();
  const nextEntryId = useRef(1);
  const tableStates = useRef(
    new Map<number, Map<string, Partial<DashboardTableViewState>>>(),
  );
  const [navigation, setNavigation] = useState<LevelNavigationEntry[]>(() => [
    {
      entryId: 0,
      levelKey: definition.version.levels[0]?.key ?? "",
      arguments: {},
    },
  ]);
  const [runId, setRunId] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<Record<string, unknown>>(
    {},
  );
  const [filterError, setFilterError] = useState("");
  const [values, setValues] = useState<Record<string, unknown>>(() => ({
    ...Object.fromEntries(
      definition.version.parameters.map((parameter) => [
        parameter.name,
        defaultDashboardParameterValue(parameter),
      ]),
    ),
    ...definition.parameterPreset,
  }));
  const currentNavigation = navigation.at(-1);
  const levelIndex = Math.max(
    0,
    definition.version.levels.findIndex(
      (item) => item.key === currentNavigation?.levelKey,
    ),
  );
  const level = definition.version.levels[levelIndex];
  const executionValues = {
    ...values,
    ...(currentNavigation?.arguments ?? {}),
  };
  const componentParameterNames = (names: string[] | undefined) => [
    ...new Set([
      ...(names ?? []),
      ...(level?.arguments ?? []).map((argument) => argument.name),
    ]),
  ];
  const rememberTableState = useCallback(
    (
      entryId: number,
      componentKey: string,
      patch: Partial<DashboardTableViewState>,
    ) => {
      let components = tableStates.current.get(entryId);
      if (!components) {
        components = new Map();
        tableStates.current.set(entryId, components);
      }
      components.set(componentKey, {
        ...components.get(componentKey),
        ...patch,
      });
    },
    [],
  );
  const openLevel = useCallback(
    (
      target: Level,
      event: DashboardComponentEvent | null,
      row: Record<string, unknown>,
    ) => {
      const extracted = levelArgumentsFromRow(
        target.arguments,
        row,
        event?.action.argumentMappings,
      );
      if (!extracted.ok) {
        toast.error(
          [
            extracted.missing.length
              ? `Argumentos obrigatórios ausentes: ${extracted.missing.join(", ")}.`
              : "",
            extracted.invalid.length
              ? `Valores incompatíveis: ${extracted.invalid.join(", ")}.`
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
        return;
      }
      setNavigation((current) => [
        ...current,
        {
          entryId: nextEntryId.current++,
          levelKey: target.key,
          arguments: extracted.values,
        },
      ]);
      setEnabled(true);
    },
    [],
  );
  const fillTable =
    level?.components.length === 1 &&
    level.components[0].type === "TABLE" &&
    level.components[0].x === 0 &&
    level.components[0].y === 0 &&
    level.components[0].width === DASHBOARD_COLUMNS;
  const contentHeight = Math.max(
    1,
    ...(level?.components.map((component) => component.y + component.height) ??
      []),
  );
  const hasParameters = definition.version.parameters.length > 0;
  const openFilters = () => {
    setPendingValues(structuredClone(values));
    setFilterError("");
    setFiltersOpen(true);
  };
  const applyFilters = () => {
    for (const parameter of definition.version.parameters) {
      const value = pendingValues[parameter.name];
      const range =
        value && typeof value === "object" && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : null;
      if (
        parameter.required &&
        (value === null ||
          value === undefined ||
          value === "" ||
          (Array.isArray(value) && !value.length) ||
          (parameter.type === "dateRange" && (!range?.start || !range?.end)))
      ) {
        setFilterError("Preencha " + (parameter.label || parameter.name) + ".");
        return;
      }
      if (
        parameter.type === "dateRange" &&
        range &&
        (!!range.start !== !!range.end ||
          (range.start && String(range.start) > String(range.end)))
      ) {
        setFilterError(
          "Confira o período de " + (parameter.label || parameter.name) + ".",
        );
        return;
      }
    }
    if (parameterValuesKey(values) !== parameterValuesKey(pendingValues)) {
      setValues(pendingValues);
      tableStates.current.clear();
      setNavigation((current) => (current.length > 1 ? [current[0]] : current));
    }
    setEnabled(true);
    setFiltersOpen(false);
  };
  return (
    <div
      className="flex h-full min-h-0 w-full min-w-0 flex-col gap-2 text-neutral-900 dark:text-neutral-100"
      data-testid="dashboard-runtime"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <nav
          aria-label="Níveis do dashboard"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
        >
          {navigation.map((entry, index) => {
            const item = definition.version.levels.find(
              (candidate) => candidate.key === entry.levelKey,
            );
            if (!item) return null;
            const current = index === navigation.length - 1;
            return (
              <span
                key={entry.entryId}
                className="flex min-w-0 items-center gap-1"
              >
                {index > 0 && (
                  <span aria-hidden="true" className="text-neutral-400">
                    /
                  </span>
                )}
                <button
                  type="button"
                  aria-current={current ? "page" : undefined}
                  disabled={current}
                  className="truncate rounded px-2 py-1 text-sm font-medium enabled:cursor-pointer enabled:text-emerald-700 enabled:hover:bg-neutral-100 dark:enabled:text-emerald-400 dark:enabled:hover:bg-neutral-800"
                  title={item.name}
                  onClick={() => {
                    setNavigation((entries) => {
                      for (const removed of entries.slice(index + 1))
                        tableStates.current.delete(removed.entryId);
                      return entries.slice(0, index + 1);
                    });
                    setEnabled(true);
                  }}
                >
                  {item.name}
                </button>
              </span>
            );
          })}
        </nav>
        {hasParameters && (
          <DefaultButton
            variant="secondary"
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            aria-controls="dashboard-parameters"
            onClick={openFilters}
            iconLeft={<FilterListIcon fontSize="small" />}
          >
            Filtros
          </DefaultButton>
        )}
        <DefaultButton
          disabled={!level}
          onClick={() => {
            if (!enabled && hasParameters) {
              openFilters();
              return;
            }
            setEnabled(true);
            setRunId((value) => value + 1);
          }}
        >
          Atualizar
        </DefaultButton>
      </div>
      {hasParameters && filtersOpen && (
        <DashboardDialog
          title="Filtros do Dashboard"
          onClose={() => setFiltersOpen(false)}
        >
          <form
            id="dashboard-parameters"
            onSubmit={(event) => {
              event.preventDefault();
              applyFilters();
            }}
          >
            <div className="flex flex-col gap-4">
              {definition.version.parameters.map((parameter) => (
                <DashboardParameterInput
                  key={parameter.name}
                  parameter={parameter}
                  value={pendingValues[parameter.name]}
                  base={runtimeBase(id, runtime)}
                  token={token}
                  disabled={Object.prototype.hasOwnProperty.call(
                    definition.parameterPreset ?? {},
                    parameter.name,
                  )}
                  onChange={(value) => {
                    setFilterError("");
                    setPendingValues((current) => ({
                      ...current,
                      [parameter.name]: value,
                    }));
                  }}
                />
              ))}
            </div>
            {filterError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {filterError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <DefaultButton
                type="button"
                variant="secondary"
                onClick={() => setFiltersOpen(false)}
              >
                Cancelar
              </DefaultButton>
              <DefaultButton type="submit">Aplicar</DefaultButton>
            </div>
          </form>
        </DashboardDialog>
      )}
      {!!Object.keys(currentNavigation?.arguments ?? {}).length && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">Argumentos:</span>
          {Object.entries(currentNavigation?.arguments ?? {}).map(
            ([name, value]) => (
              <span
                key={name}
                className="rounded-full bg-neutral-100 px-2 py-1 dark:bg-neutral-800"
              >
                {name} = {String(value ?? "")}
              </span>
            ),
          )}
        </div>
      )}
      <div
        className="min-h-0 min-w-0 flex-1 overflow-auto"
        data-testid="dashboard-runtime-viewport"
      >
        <div
          className="relative w-full"
          style={{
            width: "100%",
            height: fillTable ? "100%" : contentHeight,
            minHeight: undefined,
          }}
        >
          {level?.components.map((component) => {
            return (
              <section
                key={`${currentNavigation?.entryId}:${component.key}`}
                data-dashboard-component={component.key}
                className="absolute box-border flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900"
                style={{
                  left: `${(component.x / DASHBOARD_COLUMNS) * 100}%`,
                  top: component.y,
                  width: `${(component.width / DASHBOARD_COLUMNS) * 100}%`,
                  height: fillTable ? "100%" : component.height,
                }}
              >
                {component.title && (
                  <h2
                    className="shrink-0 truncate px-3 pt-2 text-sm font-semibold"
                    title={component.title}
                  >
                    {component.title}
                  </h2>
                )}
                <RuntimeComponent
                  component={component}
                  level={level}
                  levels={definition.version.levels}
                  base={runtimeBase(id, runtime)}
                  versionId={definition.version.id}
                  token={token}
                  parameterKey={parameterValuesKey(
                    componentParameterValues(
                      executionValues,
                      componentParameterNames(component.parameterNames),
                    ),
                  )}
                  enabled={enabled}
                  runId={runId}
                  entryId={currentNavigation!.entryId}
                  states={tableStates.current}
                  onStateChange={rememberTableState}
                  onOpenLevel={openLevel}
                />
              </section>
            );
          })}
          {!level?.components.length && (
            <p className="p-4 text-sm text-neutral-500">
              Nenhum componente neste nível.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const RuntimeComponent = memo(function RuntimeComponent({
  component,
  level,
  levels,
  base,
  versionId,
  token,
  parameterKey,
  enabled,
  runId,
  entryId,
  states,
  onStateChange,
  onOpenLevel,
}: {
  component: Component;
  level: Level;
  levels: Level[];
  base: string;
  versionId: string;
  token?: string | null;
  parameterKey: string;
  enabled: boolean;
  runId: number;
  entryId: number;
  states: Map<number, Map<string, Partial<DashboardTableViewState>>>;
  onStateChange: (
    entryId: number,
    componentKey: string,
    patch: Partial<DashboardTableViewState>,
  ) => void;
  onOpenLevel: (
    level: Level,
    event: DashboardComponentEvent | null,
    row: Record<string, unknown>,
  ) => void;
}) {
  const parameters = useMemo(
    () => Object.fromEntries(JSON.parse(parameterKey)),
    [parameterKey],
  );
  const transition = useMemo(
    () => doubleClickTransition(component, level, levels),
    [component, level, levels],
  );
  const onRowDoubleClick = useCallback(
    (row: Record<string, unknown>) => {
      if (transition) onOpenLevel(transition.target, transition.event, row);
    },
    [transition, onOpenLevel],
  );
  const onViewStateChange = useCallback(
    (patch: Partial<DashboardTableViewState>) =>
      onStateChange(entryId, component.key, patch),
    [entryId, component.key, onStateChange],
  );
  const initialState = useRef(states.get(entryId)?.get(component.key)).current;
  if (component.type === "TEXT")
    return (
      <DashboardText
        component={component}
        parameters={parameters}
        className="min-h-0 flex-1"
      />
    );
  return (
    <DashboardTable
      component={component}
      endpoint={`${base}/levels/${encodeURIComponent(level.key)}/components/${encodeURIComponent(component.key)}`}
      versionId={versionId}
      parameters={parameters}
      token={token}
      enabled={enabled}
      runId={runId}
      restoredState={initialState}
      onViewStateChange={onViewStateChange}
      onRowDoubleClick={transition ? onRowDoubleClick : undefined}
    />
  );
});

export default function DashboardLauncherPage() {
  const { launcherId = "" } = useParams();
  const { token } = useAuth();
  const [definition, setDefinition] = useState<Definition | null>(null);
  const [error, setError] = useState("");
  const [reloadId, setReloadId] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setDefinition(null);
    setError("");
    void dashboardRequest<Definition>(
      token,
      `dashboard-runtime/launchers/${launcherId}`,
      "GET",
      undefined,
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) setDefinition(result);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Dashboard indisponível.",
          );
      });
    return () => controller.abort();
  }, [launcherId, token, reloadId]);
  return (
    <Layout title={definition?.dashboard.name ?? "Dashboard"}>
      {error ? (
        <div className="space-y-3 text-neutral-900 dark:text-neutral-100">
          <p role="alert">{error}</p>
          <DefaultButton
            variant="secondary"
            onClick={() => setReloadId((value) => value + 1)}
          >
            Tentar novamente
          </DefaultButton>
        </div>
      ) : definition ? (
        <DashboardView
          key={definition.version.id}
          definition={definition}
          id={launcherId}
          runtime
        />
      ) : (
        <p role="status" className="text-neutral-900 dark:text-neutral-100">
          Carregando...
        </p>
      )}
    </Layout>
  );
}
