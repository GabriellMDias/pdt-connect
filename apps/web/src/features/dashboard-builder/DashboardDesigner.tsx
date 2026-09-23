import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Rnd } from "react-rnd";
import CloseIcon from "@mui/icons-material/Close";
import DashboardCustomizeIcon from "@mui/icons-material/DashboardCustomize";
import RedoIcon from "@mui/icons-material/Redo";
import SettingsIcon from "@mui/icons-material/Settings";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import TextFieldsIcon from "@mui/icons-material/TextFields";
import UndoIcon from "@mui/icons-material/Undo";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultCheckbox from "../../components/inputs/DefaultCheckbox";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import SimpleTable, { type Column } from "../../components/table/SimpleTable";
import type {
  Component,
  DashboardLevelArgument,
  DashboardLevelArgumentType,
  Level,
  Version,
} from "./api";
import TableProperties from "./TableProperties";
import TextProperties from "./TextProperties";
import DashboardText from "./DashboardText";
import { DEFAULT_DASHBOARD_TEXT_CONFIG } from "./text-config";
import { dashboardColumns, tableConfig } from "./table-config";
import { levelArgumentSample } from "./level-navigation";
import {
  DASHBOARD_ROW_SNAP,
  canvasPointFromClient,
  canvasHeight,
  clampGeometry,
  dashboardColumnWidth,
  geometryFromPixels,
  geometryToPixels,
} from "./designer-geometry";

type Props = {
  version: Version;
  busy: boolean;
  onChange: (version: Version) => void;
  onSave: () => void;
  onPreview: () => void;
  onPublish?: () => void;
  onDetectFields: (componentKey: string) => void;
  toolbarActions?: ReactNode;
};

const clone = (value: Version): Version => structuredClone(value);

export default function DashboardDesigner({
  version,
  busy,
  onChange,
  onSave,
  onPreview,
  onPublish,
  onDetectFields,
  toolbarActions,
}: Props) {
  const [levelIndex, setLevelIndex] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string>();
  const [past, setPast] = useState<Version[]>([]);
  const [future, setFuture] = useState<Version[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [workspaceWidth, setWorkspaceWidth] = useState(1);
  const [workspaceHeight, setWorkspaceHeight] = useState(1);
  const viewportRef = useRef<HTMLElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const columnWidth = dashboardColumnWidth(workspaceWidth);
  const level = version.levels[levelIndex] ?? version.levels[0];
  const selected = level?.components.find((item) => item.key === selectedKey);
  const height = canvasHeight(level?.components ?? [], workspaceHeight / zoom);
  const previewParameters = useMemo(
    () =>
      Object.fromEntries([
        ...version.parameters.map(
          (parameter) =>
            [
              parameter.name,
              parameter.sampleValue ?? parameter.defaultValue ?? "",
            ] as const,
        ),
        ...(level?.arguments ?? []).map(
          (argument) =>
            [argument.name, levelArgumentSample(argument.type)] as const,
        ),
      ]),
    [level?.arguments, version.parameters],
  );

  useEffect(() => {
    if (levelIndex >= version.levels.length)
      setLevelIndex(Math.max(0, version.levels.length - 1));
  }, [levelIndex, version.levels.length]);

  useEffect(() => {
    setPast([]);
    setFuture([]);
    setLevelIndex(0);
    setSelectedKey(undefined);
  }, [version.id]);

  useEffect(() => {
    const workspace = workspaceRef.current;
    const viewport = viewportRef.current;
    if (!workspace || !viewport) return;
    const measure = () => {
      const style = getComputedStyle(viewport);
      setWorkspaceWidth(Math.max(1, workspace.clientWidth));
      setWorkspaceHeight(
        Math.max(
          1,
          viewport.clientHeight -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom),
        ),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const commit = (next: Version) => {
    if (busy) return;
    setPast((items) => [...items.slice(-49), clone(version)]);
    setFuture([]);
    onChange(next);
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    setPast((items) => items.slice(0, -1));
    setFuture((items) => [clone(version), ...items.slice(0, 49)]);
    onChange({
      ...previous,
      id: version.id,
      version: version.version,
      revision: version.revision,
      status: version.status,
    });
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((items) => items.slice(1));
    setPast((items) => [...items.slice(-49), clone(version)]);
    onChange({
      ...next,
      id: version.id,
      version: version.version,
      revision: version.revision,
      status: version.status,
    });
  };

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        busy ||
        (target instanceof HTMLElement &&
          (target.closest("input, textarea, select") ||
            target.isContentEditable))
      )
        return;
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });

  const updateLevel = (next: Level) =>
    commit({
      ...version,
      levels: version.levels.map((item, index) =>
        index === levelIndex ? next : item,
      ),
    });
  const updateComponent = (key: string, patch: Partial<Component>) => {
    if (!level) return;
    updateLevel({
      ...level,
      components: level.components.map((item) =>
        item.key === key ? { ...item, ...patch } : item,
      ),
    });
  };
  const addComponent = (type: Component["type"], x = 0, y?: number) => {
    if (busy || !level || level.components.length >= 20) return;
    const key = crypto.randomUUID();
    const geometry = clampGeometry({
      x,
      y:
        y ??
        Math.max(
          0,
          ...level.components.map(
            (item) => item.y + item.height + DASHBOARD_ROW_SNAP,
          ),
        ),
      width: type === "TABLE" ? 12 : 4,
      height: type === "TABLE" ? 300 : 140,
    });
    updateLevel({
      ...level,
      components: [
        ...level.components,
        {
          key,
          title: type === "TABLE" ? "Tabela" : "Texto",
          type,
          sortOrder: level.components.length,
          ...geometry,
          sqlText: "",
          text: type === "TEXT" ? "Novo texto" : "",
          fields: [],
          events: [],
          ...(type === "TEXT"
            ? { textConfig: DEFAULT_DASHBOARD_TEXT_CONFIG }
            : {}),
        },
      ],
    });
    setSelectedKey(key);
  };

  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
      aria-label="Designer do dashboard"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-neutral-200 bg-white p-2 text-sm dark:border-neutral-700 dark:bg-neutral-900">
        <DefaultButton disabled={busy} onClick={onSave} className="text-sm">
          Salvar
        </DefaultButton>
        <DefaultButton disabled={busy} variant="secondary" onClick={onPreview}>
          Prévia
        </DefaultButton>
        {onPublish && (
          <DefaultButton disabled={busy} onClick={onPublish}>
            Publicar
          </DefaultButton>
        )}
        {toolbarActions}
        <span className="mx-1 h-6 w-px bg-neutral-200 dark:bg-neutral-700" />
        <button
          type="button"
          title="Desfazer (Ctrl+Z)"
          aria-label="Desfazer"
          className="rounded-md p-2 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800"
          disabled={!past.length || busy}
          onClick={undo}
        >
          <UndoIcon fontSize="small" />
        </button>
        <button
          type="button"
          title="Refazer (Ctrl+Shift+Z)"
          aria-label="Refazer"
          className="rounded-md p-2 hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800"
          disabled={!future.length || busy}
          onClick={redo}
        >
          <RedoIcon fontSize="small" />
        </button>
        <select
          aria-label="Nível do dashboard"
          className="h-9 min-w-0 max-w-44 rounded-md border border-neutral-200 bg-transparent px-2 dark:border-neutral-700"
          value={levelIndex}
          onChange={(event) => {
            setLevelIndex(Number(event.target.value));
            setSelectedKey(undefined);
          }}
        >
          {version.levels.map((item, index) => (
            <option key={item.key} value={index}>
              {item.name}
            </option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="Componentes e níveis"
            aria-expanded={paletteOpen}
            title="Componentes e níveis"
            onClick={() => setPaletteOpen((open) => !open)}
            className={`rounded-md p-2 ${paletteOpen ? "bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-200" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
          >
            <DashboardCustomizeIcon fontSize="small" />
          </button>
          <select
            aria-label="Zoom do canvas"
            title="Zoom do canvas"
            className="h-9 rounded-md border border-neutral-200 bg-transparent px-1 dark:border-neutral-700"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          >
            {[0.5, 0.75, 1, 1.25, 1.5].map((value) => (
              <option key={value} value={value}>
                {value * 100}%
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Propriedades"
            aria-expanded={propertiesOpen}
            title="Propriedades"
            onClick={() => setPropertiesOpen((open) => !open)}
            className={`flex items-center gap-1 rounded-md p-2 ${propertiesOpen ? "bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-200" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
          >
            <SettingsIcon fontSize="small" />
            <span className="hidden xl:inline">Propriedades</span>
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <aside
          aria-label="Componentes"
          className={`${paletteOpen ? "w-48 space-y-5 p-3" : "w-12 p-1"} shrink-0 overflow-y-auto border-r border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900`}
        >
          <div>
            {paletteOpen && (
              <h2 className="mb-2 text-sm font-semibold">Componentes</h2>
            )}
            {(["TABLE", "TEXT"] as const).map((type) => (
              <button
                key={type}
                type="button"
                draggable={!busy}
                disabled={busy || (level?.components.length ?? 0) >= 20}
                title={
                  type === "TABLE" ? "Adicionar tabela" : "Adicionar texto"
                }
                aria-label={
                  type === "TABLE" ? "Adicionar tabela" : "Adicionar texto"
                }
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "copy";
                  event.dataTransfer.setData(
                    "application/x-dashboard-component",
                    type,
                  );
                }}
                onClick={() => addComponent(type)}
                className={`mb-2 flex w-full cursor-grab items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 py-2 text-left hover:border-primary-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-800 ${paletteOpen ? "px-3" : "justify-center"}`}
              >
                {type === "TABLE" ? (
                  <TableChartOutlinedIcon fontSize="small" />
                ) : (
                  <TextFieldsIcon fontSize="small" />
                )}
                {paletteOpen && (
                  <span className="text-sm font-medium">
                    {type === "TABLE" ? "Tabela" : "Texto"}
                  </span>
                )}
              </button>
            ))}
          </div>
          {paletteOpen && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-semibold">Níveis</h2>
                <button
                  type="button"
                  disabled={busy || version.levels.length >= 10}
                  className="text-sm text-primary-600 disabled:opacity-40"
                  onClick={() => {
                    const index = version.levels.length;
                    commit({
                      ...version,
                      levels: [
                        ...version.levels,
                        {
                          key: crypto.randomUUID(),
                          name: `Nível ${index + 1}`,
                          sortOrder: index,
                          arguments: [],
                          components: [],
                        },
                      ],
                    });
                    setLevelIndex(index);
                    setSelectedKey(undefined);
                  }}
                >
                  + Adicionar
                </button>
              </div>
              <div className="space-y-1">
                {version.levels.map((item, index) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`w-full truncate rounded-md px-3 py-2 text-left text-sm ${index === levelIndex ? "bg-primary-100 text-primary-800 dark:bg-primary-950 dark:text-primary-200" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}
                    title={item.name}
                    onClick={() => {
                      setLevelIndex(index);
                      setSelectedKey(undefined);
                    }}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <main
          ref={viewportRef}
          className="min-h-0 min-w-0 flex-1 overflow-auto bg-neutral-200 p-2 dark:bg-neutral-800"
          aria-label="Área de edição"
        >
          <div ref={workspaceRef} className="w-full" data-dashboard-workspace>
            <div
              style={{ width: workspaceWidth * zoom, height: height * zoom }}
            >
              <div
                ref={canvasRef}
                data-dashboard-canvas
                className="relative origin-top-left overflow-hidden bg-white shadow-sm dark:bg-neutral-950"
                style={{
                  width: workspaceWidth,
                  transform: `scale(${zoom})`,
                  height,
                  backgroundImage:
                    "linear-gradient(to right, rgba(148,163,184,.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,.16) 1px, transparent 1px)",
                  backgroundSize: `${columnWidth}px ${DASHBOARD_ROW_SNAP}px`,
                }}
                onDragOver={(event) => {
                  if (
                    event.dataTransfer.types.includes(
                      "application/x-dashboard-component",
                    )
                  ) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const type = event.dataTransfer.getData(
                    "application/x-dashboard-component",
                  );
                  if (type !== "TABLE" && type !== "TEXT") return;
                  const rect = canvasRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const point = canvasPointFromClient(
                    event.clientX,
                    event.clientY,
                    rect,
                    zoom,
                  );
                  addComponent(
                    type,
                    Math.floor(point.x / columnWidth),
                    Math.max(
                      0,
                      Math.round(point.y / DASHBOARD_ROW_SNAP) *
                        DASHBOARD_ROW_SNAP,
                    ),
                  );
                }}
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget)
                    setSelectedKey(undefined);
                }}
              >
                {level?.components.map((item) => {
                  const pixels = geometryToPixels(item, workspaceWidth);
                  return (
                    <Rnd
                      key={item.key}
                      data-dashboard-component={item.key}
                      bounds="parent"
                      scale={zoom}
                      dragHandleClassName="dashboard-component-handle"
                      // react-draggable snaps pointer deltas before dividing by scale.
                      dragGrid={[columnWidth * zoom, DASHBOARD_ROW_SNAP * zoom]}
                      resizeGrid={[columnWidth, DASHBOARD_ROW_SNAP]}
                      minWidth={columnWidth}
                      minHeight={80}
                      position={{ x: pixels.x, y: pixels.y }}
                      size={{
                        width: pixels.width,
                        height: pixels.height,
                      }}
                      disableDragging={busy}
                      enableResizing={!busy}
                      onMouseDown={() => setSelectedKey(item.key)}
                      onDragStop={(_event, data) =>
                        updateComponent(
                          item.key,
                          geometryFromPixels(
                            data.x,
                            data.y,
                            pixels.width,
                            item.height,
                            workspaceWidth,
                          ),
                        )
                      }
                      onResizeStop={(
                        _event,
                        _direction,
                        ref,
                        _delta,
                        position,
                      ) =>
                        updateComponent(
                          item.key,
                          geometryFromPixels(
                            position.x,
                            position.y,
                            ref.offsetWidth,
                            ref.offsetHeight,
                            workspaceWidth,
                          ),
                        )
                      }
                      className={`overflow-hidden rounded-lg border bg-white shadow-sm dark:bg-neutral-900 ${selectedKey === item.key ? "border-primary-500 ring-2 ring-primary-300" : "border-neutral-300 dark:border-neutral-700"}`}
                    >
                      <div
                        onDoubleClick={() => setPropertiesOpen(true)}
                        className="dashboard-component-handle flex h-8 cursor-move items-center border-b border-neutral-200 px-2 text-sm font-semibold dark:border-neutral-700"
                      >
                        <span className="truncate" title={item.title}>
                          {item.title || item.type}
                        </span>
                      </div>
                      <div className="pointer-events-none h-[calc(100%-2rem)] overflow-auto">
                        <CanvasComponent
                          component={item}
                          parameters={previewParameters}
                        />
                      </div>
                    </Rnd>
                  );
                })}
                {!level?.components.length && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-500">
                    Adicione uma tabela ou texto.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>

        {propertiesOpen && (
          <aside
            aria-label="Painel de propriedades"
            className="absolute inset-y-0 right-0 z-20 w-[min(360px,calc(100%-3rem))] overflow-auto border-l border-neutral-200 bg-white p-3 shadow-xl xl:static xl:w-[340px] xl:shrink-0 xl:shadow-none dark:border-neutral-700 dark:bg-neutral-900"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-sm font-semibold">
                {selected?.title || level?.name || "Propriedades"}
              </h2>
              <button
                type="button"
                aria-label="Fechar propriedades"
                title="Fechar propriedades"
                onClick={() => setPropertiesOpen(false)}
                className="rounded-md p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>
            {level && !selected && (
              <fieldset disabled={busy} className="space-y-3">
                <DefaultInput
                  label="Nome do nível"
                  value={level.name}
                  onChange={(event) =>
                    updateLevel({ ...level, name: event.target.value })
                  }
                />
                {levelIndex > 0 && (
                  <LevelArgumentsEditor
                    arguments={level.arguments ?? []}
                    disabled={busy}
                    onChange={(arguments_) =>
                      updateLevel({ ...level, arguments: arguments_ })
                    }
                  />
                )}
                <DefaultButton
                  variant="secondary"
                  disabled={busy || levelIndex === 0}
                  onClick={() => {
                    commit({
                      ...version,
                      levels: version.levels
                        .filter((_, index) => index !== levelIndex)
                        .map((item, index) => ({ ...item, sortOrder: index })),
                    });
                    setLevelIndex(0);
                  }}
                >
                  Remover nível
                </DefaultButton>
              </fieldset>
            )}
            {selected && (
              <ComponentProperties
                key={selected.key}
                component={selected}
                busy={busy}
                onChange={(patch) => updateComponent(selected.key, patch)}
                onDetect={() => onDetectFields(selected.key)}
                parameters={version.parameters}
                levelArguments={level.arguments ?? []}
                sourceLevel={level}
                levels={version.levels}
                onRemove={() => {
                  updateLevel({
                    ...level,
                    components: level.components.filter(
                      (item) => item.key !== selected.key,
                    ),
                  });
                  setSelectedKey(undefined);
                }}
              />
            )}
          </aside>
        )}
      </div>
    </section>
  );
}

function CanvasComponent({
  component,
  parameters,
}: {
  component: Component;
  parameters: Record<string, unknown>;
}) {
  const columns = useMemo<Column<Record<string, unknown>>[]>(
    () => dashboardColumns(component.fields, tableConfig(component)),
    [component],
  );
  if (component.type === "TEXT")
    return <DashboardText component={component} parameters={parameters} />;
  return (
    <SimpleTable
      columns={columns}
      data={[]}
      loading={false}
      stickyHeader
      wrapperClassName="h-full min-h-24 overflow-auto"
      emptyMessage={
        columns.length ? "Prévia da tabela" : "Detecte os Fields da consulta"
      }
    />
  );
}

function ComponentProperties({
  component,
  busy,
  onChange,
  onDetect,
  parameters,
  levelArguments,
  sourceLevel,
  levels,
  onRemove,
}: {
  component: Component;
  busy: boolean;
  onChange: (patch: Partial<Component>) => void;
  onDetect: () => void;
  parameters: Version["parameters"];
  levelArguments: DashboardLevelArgument[];
  sourceLevel: Level;
  levels: Level[];
  onRemove: () => void;
}) {
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-3">
      <DefaultInput
        label="Título"
        value={component.title}
        onChange={(event) => onChange({ title: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-2">
        <DefaultInput
          label="Coluna X"
          aria-label="Coluna X"
          type="number"
          min={0}
          max={11}
          value={component.x}
          onChange={(event) =>
            onChange(
              clampGeometry({ ...component, x: Number(event.target.value) }),
            )
          }
        />
        <DefaultInput
          label="Posição Y"
          aria-label="Posição Y"
          type="number"
          min={0}
          max={10000}
          value={component.y}
          onChange={(event) =>
            onChange(
              clampGeometry({ ...component, y: Number(event.target.value) }),
            )
          }
        />
        <DefaultInput
          label="Largura"
          aria-label="Largura em colunas"
          type="number"
          min={1}
          max={12}
          value={component.width}
          onChange={(event) =>
            onChange(
              clampGeometry({
                ...component,
                width: Number(event.target.value),
              }),
            )
          }
        />
        <DefaultInput
          label="Altura"
          aria-label="Altura em pixels"
          type="number"
          min={80}
          max={4000}
          value={component.height}
          onChange={(event) =>
            onChange(
              clampGeometry({
                ...component,
                height: Number(event.target.value),
              }),
            )
          }
        />
      </div>
      <DefaultButton
        type="button"
        variant="secondary"
        disabled={busy || (component.x === 0 && component.width === 12)}
        onClick={() => onChange({ x: 0, width: 12 })}
      >
        Largura total
      </DefaultButton>
      {component.type === "TEXT" ? (
        <TextProperties component={component} onChange={onChange} />
      ) : (
        <TableProperties
          component={component}
          busy={busy}
          onChange={onChange}
          onDetect={onDetect}
          parameters={parameters}
          levelArguments={levelArguments}
          sourceLevel={sourceLevel}
          levels={levels}
        />
      )}
      <DefaultButton variant="secondary" onClick={onRemove}>
        Remover componente
      </DefaultButton>
    </fieldset>
  );
}

const LEVEL_ARGUMENT_TYPE_OPTIONS: {
  value: DashboardLevelArgumentType;
  label: string;
}[] = [
  { value: "text", label: "Texto" },
  { value: "integer", label: "Inteiro" },
  { value: "decimal", label: "Decimal" },
  { value: "boolean", label: "Booleano" },
  { value: "date", label: "Data" },
  { value: "datetime", label: "Data e hora" },
  { value: "time", label: "Hora" },
  { value: "uuid", label: "UUID" },
];

function LevelArgumentsEditor({
  arguments: arguments_,
  disabled,
  onChange,
}: {
  arguments: DashboardLevelArgument[];
  disabled: boolean;
  onChange: (arguments_: DashboardLevelArgument[]) => void;
}) {
  const update = (index: number, patch: Partial<DashboardLevelArgument>) =>
    onChange(
      arguments_.map((argument, item) =>
        item === index ? { ...argument, ...patch } : argument,
      ),
    );
  return (
    <fieldset className="space-y-2 rounded-lg border border-neutral-200 p-3 dark:border-neutral-700">
      <div className="flex items-center justify-between gap-2">
        <div>
          <legend className="font-medium">Argumentos do nível</legend>
          <p className="text-xs text-neutral-500">
            Recebidos da linha selecionada no nível anterior.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || arguments_.length >= 30}
          className="text-sm text-primary-600 disabled:opacity-40"
          onClick={() =>
            onChange([
              ...arguments_,
              {
                name: `argumento_${arguments_.length + 1}`,
                type: "text",
                required: true,
              },
            ])
          }
        >
          + Adicionar
        </button>
      </div>
      {!arguments_.length && (
        <p className="text-xs text-neutral-500">
          Nenhum argumento configurado.
        </p>
      )}
      {arguments_.map((argument, index) => (
        <div
          key={index}
          className="space-y-2 rounded border border-neutral-200 p-2 dark:border-neutral-700"
        >
          <DefaultInput
            label="Nome"
            value={argument.name}
            maxLength={80}
            onChange={(event) =>
              update(index, {
                name: event.target.value
                  .replace(/[^A-Za-z0-9_]/g, "")
                  .replace(/^[0-9]+/, "")
                  .slice(0, 80),
              })
            }
          />
          <DefaultSelect
            label="Tipo"
            value={argument.type}
            options={LEVEL_ARGUMENT_TYPE_OPTIONS}
            onChange={(event) =>
              update(index, {
                type: event.target.value as DashboardLevelArgumentType,
              })
            }
          />
          <div className="flex items-center justify-between gap-2">
            <DefaultCheckbox
              label="Obrigatório"
              checked={argument.required}
              onChange={(event) =>
                update(index, { required: event.target.checked })
              }
            />
            <button
              type="button"
              className="text-sm text-red-600"
              onClick={() =>
                onChange(arguments_.filter((_, item) => item !== index))
              }
            >
              Remover
            </button>
          </div>
        </div>
      ))}
      {!!arguments_.length && (
        <p className="text-xs text-neutral-500">
          Use os nomes na SQL deste nível, por exemplo: :id_loja.
        </p>
      )}
    </fieldset>
  );
}
