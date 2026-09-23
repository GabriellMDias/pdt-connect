import Editor from "@monaco-editor/react";
import { useState } from "react";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import DefaultSelect from "../../components/inputs/DefaultSelect";
import type {
  Component,
  DashboardColumn,
  DashboardLevelArgument,
  DashboardTableConfig,
  DashboardComponentEvent,
  Level,
} from "./api";
import type { ReportParameter } from "../report-builder/types";
import { tableConfig } from "./table-config";
import DashboardDialog from "./DashboardDialog";
import {
  defaultOpenLevelEvent,
  eventValidationErrors,
  rowFieldCompatible,
} from "./dashboard-events";

export default function TableProperties({
  component,
  busy,
  onChange,
  onDetect,
  parameters,
  levelArguments,
  sourceLevel,
  levels,
}: {
  component: Component;
  busy: boolean;
  onChange: (patch: Partial<Component>) => void;
  onDetect: () => void;
  parameters: ReportParameter[];
  levelArguments: DashboardLevelArgument[];
  sourceLevel: Level;
  levels: Level[];
}) {
  const [tab, setTab] = useState<"PROPERTIES" | "EVENTS">("PROPERTIES");
  const [queryOpen, setQueryOpen] = useState(false);
  const config = tableConfig(component);
  const change = (patch: Partial<DashboardTableConfig>) =>
    onChange({ tableConfig: { ...config, ...patch } });
  const columnChange = (field: string, patch: Partial<DashboardColumn>) =>
    change({
      columns: config.columns.map((column) =>
        column.field === field ? { ...column, ...patch } : column,
      ),
    });
  return (
    <div className="space-y-3">
      <div
        className="flex gap-1 border-b border-neutral-200 pb-2 dark:border-neutral-700"
        role="tablist"
        aria-label="Configuração da tabela"
      >
        <DefaultButton
          variant={tab === "PROPERTIES" ? "primary" : "secondary"}
          onClick={() => setTab("PROPERTIES")}
        >
          Propriedades
        </DefaultButton>
        <DefaultButton
          variant={tab === "EVENTS" ? "primary" : "secondary"}
          onClick={() => setTab("EVENTS")}
        >
          Eventos
        </DefaultButton>
      </div>
      {tab === "EVENTS" ? (
        <TableEvents
          component={component}
          sourceLevel={sourceLevel}
          levels={levels}
          onChange={onChange}
        />
      ) : (
        <div className="space-y-3">
          <DefaultSelect
            label="Fonte de dados"
            value={component.dataSource ?? ""}
            options={[
              { value: "", label: "Fonte do Dashboard" },
              { value: "VRMASTER", label: "VRMASTER" },
              { value: "PDT_CONNECT", label: "PDT_CONNECT" },
            ]}
            onChange={(event) =>
              onChange({
                dataSource: (event.target.value ||
                  null) as Component["dataSource"],
                fields: [],
                tableConfig: {
                  ...config,
                  columns: [],
                  stableSortField: undefined,
                },
              })
            }
          />
          <div>
            <DefaultButton
              variant="secondary"
              onClick={() => setQueryOpen(true)}
            >
              Editar SQL
            </DefaultButton>
          </div>
          {queryOpen && (
            <DashboardDialog
              title={`Consulta · ${component.title}`}
              busy={busy}
              fullHeight
              onClose={() => setQueryOpen(false)}
            >
              <div className="flex h-full min-h-0 flex-col gap-3">
                <div className="min-h-0 flex-1 overflow-hidden rounded border border-neutral-200 dark:border-neutral-700">
                  <Editor
                    height="100%"
                    language="sql"
                    value={component.sqlText}
                    onChange={(value) =>
                      onChange({
                        sqlText: value ?? "",
                        parameterNames: undefined,
                      })
                    }
                    options={{
                      minimap: { enabled: false },
                      readOnly: busy,
                      automaticLayout: true,
                      scrollBeyondLastLine: false,
                    }}
                  />
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-neutral-500">
                  {parameters.map((parameter) => (
                    <code key={parameter.name}>
                      {parameter.type === "dateRange"
                        ? `:${parameter.name}_start / :${parameter.name}_end`
                        : `:${parameter.name}`}
                    </code>
                  ))}
                  {levelArguments.map((argument) => (
                    <code key={argument.name}>:{argument.name}</code>
                  ))}
                </div>
                <div className="flex shrink-0 justify-end gap-2">
                  <DefaultButton
                    disabled={busy || !component.sqlText.trim()}
                    onClick={onDetect}
                  >
                    Executar amostra e detectar Fields
                  </DefaultButton>
                  <DefaultButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setQueryOpen(false)}
                  >
                    Concluir
                  </DefaultButton>
                </div>
              </div>
            </DashboardDialog>
          )}
          {component.parameterNames !== undefined &&
            component.parameterNames.length > 0 && (
              <p className="text-xs text-neutral-500">
                Parâmetros utilizados:{" "}
                {component.parameterNames
                  .map((name) =>
                    parameters.find((parameter) => parameter.name === name)
                      ?.type === "dateRange"
                      ? `:${name}_start / :${name}_end`
                      : `:${name}`,
                  )
                  .join(", ")}
              </p>
            )}
          {!!levelArguments.length && (
            <p className="text-xs text-neutral-500">
              Argumentos:{" "}
              {levelArguments.map((item) => `:${item.name}`).join(", ")}
            </p>
          )}
          <DefaultButton
            disabled={busy || !component.sqlText.trim()}
            onClick={onDetect}
          >
            Executar amostra e detectar Fields
          </DefaultButton>
          <DefaultSelect
            label="Modo de exibição"
            value={config.mode}
            options={[
              { value: "PAGINATED", label: "Paginação" },
              { value: "CONTINUOUS", label: "Rolagem contínua" },
            ]}
            onChange={(event) =>
              change({
                mode: event.target.value as DashboardTableConfig["mode"],
              })
            }
          />
          {config.mode === "PAGINATED" ? (
            <>
              <DefaultSelect
                label="Itens por página"
                value={config.pageSize}
                options={config.pageSizeOptions.map((value) => ({
                  value,
                  label: String(value),
                }))}
                onChange={(event) =>
                  change({ pageSize: Number(event.target.value) })
                }
              />
              <fieldset className="rounded border border-neutral-200 p-2 text-sm dark:border-neutral-700">
                <legend>Opções de tamanho</legend>
                {[10, 20, 50, 100, 200, 500].map((size) => (
                  <label key={size} className="mr-3 inline-flex gap-1">
                    <input
                      type="checkbox"
                      checked={config.pageSizeOptions.includes(size)}
                      disabled={
                        config.pageSizeOptions.length === 1 &&
                        config.pageSizeOptions.includes(size)
                      }
                      onChange={(event) => {
                        const options = event.target.checked
                          ? [...config.pageSizeOptions, size].sort(
                              (a, b) => a - b,
                            )
                          : config.pageSizeOptions.filter(
                              (item) => item !== size,
                            );
                        change({
                          pageSizeOptions: options,
                          pageSize: options.includes(config.pageSize)
                            ? config.pageSize
                            : options[0],
                        });
                      }}
                    />
                    {size}
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <DefaultInput
                label="Linhas por bloco"
                type="number"
                min={50}
                max={500}
                value={config.chunkSize}
                onChange={(event) =>
                  change({ chunkSize: Number(event.target.value) })
                }
              />
              <DefaultInput
                label="Overscan (linhas)"
                type="number"
                min={1}
                max={30}
                value={config.overscan}
                onChange={(event) =>
                  change({ overscan: Number(event.target.value) })
                }
              />
              <DefaultInput
                label="Antecipar (linhas)"
                type="number"
                min={0}
                max={100}
                value={config.preloadThreshold}
                onChange={(event) =>
                  change({ preloadThreshold: Number(event.target.value) })
                }
              />
              <DefaultInput
                label="Blocos em cache"
                type="number"
                min={8}
                max={20}
                value={config.maxCachedChunks}
                onChange={(event) =>
                  change({ maxCachedChunks: Number(event.target.value) })
                }
              />
              <DefaultInput
                label="Altura da linha (px)"
                type="number"
                min={28}
                max={100}
                value={config.rowHeight}
                onChange={(event) =>
                  change({ rowHeight: Number(event.target.value) })
                }
              />
            </div>
          )}
          <DefaultSelect
            label="Campo de ordenação estável"
            value={config.stableSortField ?? ""}
            options={[
              { value: "", label: "Selecionar campo" },
              ...component.fields.map((field) => ({
                value: field.name,
                label: field.label || field.name,
              })),
            ]}
            onChange={(event) =>
              change({ stableSortField: event.target.value || undefined })
            }
          />
          <DefaultSelect
            label="Direção inicial"
            value={config.sortDirection}
            options={[
              { value: "asc", label: "Crescente" },
              { value: "desc", label: "Decrescente" },
            ]}
            onChange={(event) =>
              change({ sortDirection: event.target.value as "asc" | "desc" })
            }
          />
          {config.mode === "CONTINUOUS" && !config.stableSortField && (
            <p
              role="alert"
              className="text-xs text-amber-700 dark:text-amber-300"
            >
              Selecione um campo único para ordenar os blocos.
            </p>
          )}
          <h3 className="font-medium">Colunas</h3>
          {config.columns.map((column, index) => {
            const field = component.fields.find(
              (item) => item.name === column.field,
            )!;
            const numeric = ["INTEGER", "DECIMAL", "MONEY", "PERCENT"].includes(
              field.type,
            );
            return (
              <details
                key={column.field}
                className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700"
              >
                <summary
                  className="cursor-pointer truncate text-sm"
                  title={column.field}
                >
                  {index + 1}. {column.label || column.field}
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="break-all text-xs text-neutral-500">
                    {column.field} · {field.type}
                  </p>
                  <DefaultInput
                    label="Título"
                    value={column.label}
                    onChange={(event) =>
                      columnChange(column.field, { label: event.target.value })
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <DefaultInput
                      label="Ordem"
                      type="number"
                      min={0}
                      max={100}
                      value={column.order}
                      onChange={(event) =>
                        columnChange(column.field, {
                          order: Number(event.target.value),
                        })
                      }
                    />
                    <DefaultInput
                      label="Largura (px)"
                      type="number"
                      min={60}
                      max={1200}
                      value={column.width}
                      onChange={(event) =>
                        columnChange(column.field, {
                          width: Number(event.target.value),
                        })
                      }
                    />
                  </div>
                  <DefaultSelect
                    label="Alinhamento"
                    value={column.alignment}
                    options={[
                      { value: "left", label: "Esquerda" },
                      { value: "center", label: "Centro" },
                      { value: "right", label: "Direita" },
                    ]}
                    onChange={(event) =>
                      columnChange(column.field, {
                        alignment: event.target
                          .value as DashboardColumn["alignment"],
                      })
                    }
                  />
                  <DefaultSelect
                    label="Formato"
                    value={column.format}
                    options={[
                      { value: "", label: "Automático" },
                      ...(numeric
                        ? [
                            { value: "currency", label: "Moeda BRL" },
                            { value: "percent", label: "Percentual" },
                          ]
                        : []),
                    ]}
                    onChange={(event) =>
                      columnChange(column.field, { format: event.target.value })
                    }
                  />
                  <DefaultSelect
                    label="Agregação do resultado filtrado"
                    value={column.aggregate ?? ""}
                    options={[
                      { value: "", label: "Nenhuma" },
                      { value: "count", label: "Contagem" },
                      ...(numeric
                        ? [
                            { value: "sum", label: "Soma" },
                            { value: "avg", label: "Média" },
                          ]
                        : []),
                      ...(!["JSON", "BOOLEAN"].includes(field.type)
                        ? [
                            { value: "min", label: "Mínimo" },
                            { value: "max", label: "Máximo" },
                          ]
                        : []),
                    ]}
                    onChange={(event) =>
                      columnChange(column.field, {
                        aggregate: (event.target.value ||
                          undefined) as DashboardColumn["aggregate"],
                      })
                    }
                  />
                  <div className="flex flex-wrap gap-3 text-sm">
                    <label>
                      <input
                        type="checkbox"
                        checked={column.visible}
                        onChange={(event) =>
                          columnChange(column.field, {
                            visible: event.target.checked,
                          })
                        }
                      />{" "}
                      Visível
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={column.sortable}
                        onChange={(event) =>
                          columnChange(column.field, {
                            sortable: event.target.checked,
                          })
                        }
                      />{" "}
                      Ordenável
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={column.sticky ?? false}
                        onChange={(event) =>
                          columnChange(column.field, {
                            sticky: event.target.checked,
                          })
                        }
                      />{" "}
                      Fixar à esquerda
                    </label>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TableEvents({
  component,
  sourceLevel,
  levels,
  onChange,
}: {
  component: Component;
  sourceLevel: Level;
  levels: Level[];
  onChange: (patch: Partial<Component>) => void;
}) {
  const targets = [...levels]
    .filter((level) => level.sortOrder > sourceLevel.sortOrder)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const event = component.events?.[0];
  const target = targets.find(
    (level) => level.key === event?.action.targetLevelKey,
  );
  const errors = event
    ? eventValidationErrors(event, component, sourceLevel, levels)
    : [];
  const setEvent = (next: DashboardComponentEvent) =>
    onChange({ events: [next] });
  const selectTarget = (key: string) => {
    const selected = targets.find((level) => level.key === key);
    onChange({
      events: selected
        ? [defaultOpenLevelEvent(selected, component.fields)]
        : [],
    });
  };
  const selectField = (argumentName: string, fieldName: string) => {
    if (!event) return;
    const remaining = event.action.argumentMappings.filter(
      (item) => item.argumentName !== argumentName,
    );
    setEvent({
      ...event,
      action: {
        ...event.action,
        argumentMappings: fieldName
          ? [
              ...remaining,
              { argumentName, value: { source: "ROW_FIELD", fieldName } },
            ]
          : remaining,
      },
    });
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-neutral-500">
        Configure a ação ao dar duplo clique em uma linha. Somente campos
        detectados da consulta podem fornecer argumentos.
      </p>
      {component.events == null && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Componente legado: o duplo clique ainda abre automaticamente o próximo
          nível, usando Fields com o mesmo nome dos argumentos. Configure um
          evento para escolher o destino e os mapeamentos.
        </p>
      )}
      {!targets.length ? (
        <p className="text-neutral-500">
          Crie um nível posterior para configurar este evento.
        </p>
      ) : !event ? (
        <DefaultButton onClick={() => selectTarget(targets[0].key)}>
          Adicionar evento Double Click Row
        </DefaultButton>
      ) : (
        <>
          <div className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
            <p>
              <span className="font-medium">Evento:</span> Double Click Row
            </p>
            <p>
              <span className="font-medium">Ação:</span> Open Dashboard Level
            </p>
          </div>
          <DefaultSelect
            label="Nível de destino"
            value={event.action.targetLevelKey}
            options={targets.map((item) => ({
              value: item.key,
              label: item.name,
            }))}
            onChange={(change) => selectTarget(change.target.value)}
          />
          {target && (
            <div className="space-y-2">
              <p className="font-medium">Argumentos do nível</p>
              {!target.arguments?.length && (
                <p className="text-neutral-500">
                  Este nível não exige argumentos.
                </p>
              )}
              {(target.arguments ?? []).map((argument) => {
                const selected =
                  event.action.argumentMappings.find(
                    (item) => item.argumentName === argument.name,
                  )?.value.fieldName ?? "";
                const compatible = component.fields.filter((field) =>
                  rowFieldCompatible(field, argument.type),
                );
                const selectedField = component.fields.find(
                  (field) => field.name === selected,
                );
                return (
                  <div
                    key={argument.name}
                    className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700"
                  >
                    <DefaultSelect
                      label={`${argument.name} · ${argument.type}${argument.required ? " · obrigatório" : ""}`}
                      value={selected}
                      options={[
                        {
                          value: "",
                          label: argument.required
                            ? "Selecione um Field"
                            : "Não enviar",
                        },
                        ...compatible.map((field) => ({
                          value: field.name,
                          label: `${field.label || field.name} (${field.name})`,
                        })),
                      ]}
                      onChange={(change) =>
                        selectField(argument.name, change.target.value)
                      }
                    />
                    {selected && (
                      <code className="text-xs text-neutral-500">
                        $ROW{"{"}
                        {selected}
                        {"}"}
                      </code>
                    )}
                    {selected && !selectedField && (
                      <p role="alert" className="text-xs text-red-600">
                        Field inexistente. Selecione outro.
                      </p>
                    )}
                    {!compatible.length && (
                      <p className="text-xs text-amber-700">
                        Nenhum Field detectado é compatível com este argumento.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {!!errors.length && (
            <div
              role="alert"
              className="rounded-md border border-red-300 p-2 text-red-700 dark:text-red-300"
            >
              {errors.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </div>
          )}
          <DefaultButton
            variant="secondary"
            onClick={() => onChange({ events: [] })}
          >
            Remover evento
          </DefaultButton>
        </>
      )}
      {component.events == null && (
        <DefaultButton
          variant="secondary"
          onClick={() => onChange({ events: [] })}
        >
          Desativar navegação automática
        </DefaultButton>
      )}
    </div>
  );
}
