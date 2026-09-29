import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Layout from "../../components/Layout";
import DefaultButton from "../../components/inputs/DefaultButton";
import DefaultInput from "../../components/inputs/DefaultInput";
import ConfirmModal from "../../components/modals/ConfirmModal";
import { useAuth } from "../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../services/permission";
import MetadataDialog from "../report-builder/components/MetadataDialog";
import type { ReportField, ReportParameter } from "../report-builder/types";
import { dashboardRequest, type Definition, type Version } from "./api";
import DashboardDesigner from "./DashboardDesigner";
import DashboardLaunchers from "./DashboardLaunchers";
import DashboardDialog from "./DashboardDialog";
import { DashboardView } from "./DashboardView";
import { tableConfig } from "./table-config";
import { dashboardTextConfig } from "./text-config";
import { levelArgumentSample } from "./level-navigation";

const EMPTY_FIELDS: ReportField[] = [];
const EMPTY_GROUPS: [] = [];

export default function DashboardEditorPage() {
  const { id = "" } = useParams();
  return <DashboardEditor key={id} id={id} />;
}

function DashboardEditor({ id }: { id: string }) {
  const { token, userId, permissions } = useAuth();
  const [definition, setDefinition] = useState<Definition | null>(null);
  const [busy, setBusy] = useState(false);
  const [parameter, setParameter] = useState<
    ReportParameter | null | undefined
  >();
  const [preview, setPreview] = useState<Definition | null>(null);
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [panel, setPanel] = useState<"settings" | "launchers" | null>(null);
  const [launcherBusy, setLauncherBusy] = useState(false);
  const [launcherMenuManaging, setLauncherMenuManaging] = useState(false);
  const [error, setError] = useState("");
  const [reloadId, setReloadId] = useState(0);
  const canPublish =
    userId === 0 ||
    hasPermission((permissions ?? []) as PermissionBag, "dashboards:publicar");

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const next = await dashboardRequest<Definition>(
          token,
          `dashboards/${id}/draft`,
          "GET",
          undefined,
          signal,
        );
        if (signal?.aborted) return;
        if (next.dashboard.id !== id)
          throw new Error("Dashboard retornado não corresponde ao solicitado.");
        setDefinition(next);
        setError("");
      } catch (loadError) {
        if (signal?.aborted) return;
        setError(
          loadError instanceof Error ? loadError.message : "Falha ao carregar.",
        );
      }
    },
    [id, token],
  );
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void load(controller.signal);
    return () => controller.abort();
  }, [load, reloadId]);

  if (!definition)
    return (
      <Layout title="Designer de dashboard">
        <div className="space-y-3 text-neutral-900 dark:text-neutral-100">
          <p role={error ? "alert" : "status"}>{error || "Carregando..."}</p>
          {error && (
            <DefaultButton
              variant="secondary"
              onClick={() => setReloadId((value) => value + 1)}
            >
              Tentar novamente
            </DefaultButton>
          )}
        </div>
      </Layout>
    );

  const setVersion = (version: Version) => {
    setDefinition((current) => (current ? { ...current, version } : current));
    setPreview(null);
  };
  const save = async () => {
    if (definition.dashboard.id !== id)
      throw new Error("Recarregue o Dashboard antes de salvar.");
    await dashboardRequest(token, `dashboards/${id}`, "PATCH", {
      name: definition.dashboard.name,
      description: definition.dashboard.description ?? "",
      active: definition.dashboard.active,
      controlAccess: definition.dashboard.controlAccess,
    });
    const saved = await dashboardRequest<Definition>(
      token,
      `dashboards/${id}/draft`,
      "PATCH",
      {
        revision: definition.version.revision,
        parameters: definition.version.parameters,
        levels: definition.version.levels.map((level) => ({
          key: level.key,
          name: level.name,
          sortOrder: level.sortOrder,
          arguments: level.arguments ?? [],
          components: level.components.map((component) => ({
            key: component.key,
            title: component.title,
            type: component.type,
            sortOrder: component.sortOrder,
            x: component.x,
            y: component.y,
            width: component.width,
            height: component.height,
            sqlText: component.sqlText,
            text: component.text,
            fields: component.fields,
            dataSource: component.dataSource ?? null,
            tableConfig: tableConfig(component),
            textConfig: dashboardTextConfig(component),
            events: component.events ?? null,
          })),
        })),
      },
    );
    setDefinition(saved);
    window.dispatchEvent(new Event("dashboard-launchers:changed"));
    return saved;
  };
  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (actionError) {
      toast.error(
        actionError instanceof Error
          ? actionError.message
          : "Falha na operação.",
      );
    } finally {
      setBusy(false);
    }
  };
  const detectFields = async (componentKey: string) => {
    const authoredLevel = definition.version.levels.find((level) =>
      level.components.some((component) => component.key === componentKey),
    );
    const authored = authoredLevel?.components.find(
      (component) => component.key === componentKey,
    );
    if (!authored || !authoredLevel) return;
    const saved = await save();
    const sample = Object.fromEntries([
      ...saved.version.parameters.map(
        (item) => [item.name, item.sampleValue ?? item.defaultValue] as const,
      ),
      ...(authoredLevel.arguments ?? []).map(
        (argument) =>
          [argument.name, levelArgumentSample(argument.type)] as const,
      ),
    ]);
    const result = await dashboardRequest<{
      fields: ReportField[];
      parameterNames?: string[];
    }>(token, `dashboards/${id}/query`, "POST", {
      sqlText: authored.sqlText,
      parameters: sample,
      levelKey: authoredLevel.key,
      ...(authored.dataSource ? { dataSource: authored.dataSource } : {}),
    });
    setDefinition({
      ...saved,
      version: {
        ...saved.version,
        levels: saved.version.levels.map((level) => ({
          ...level,
          components: level.components.map((component) => {
            if (component.key !== componentKey) return component;
            const detected = {
              ...component,
              fields: result.fields,
              parameterNames: result.parameterNames,
            };
            const config = tableConfig(detected);
            if (
              !result.fields.some(
                (field) => field.name === config.stableSortField,
              )
            )
              config.stableSortField = undefined;
            return { ...detected, tableConfig: config };
          }),
        })),
      },
    });
    toast.success("SQL executada e Fields detectados. Salve o DRAFT.");
  };

  return (
    <Layout title={`Designer: ${definition.dashboard.name}`}>
      <fieldset
        disabled={busy || !!preview || !!panel || publishConfirm}
        className="h-full min-h-0 min-w-0"
      >
        <DashboardDesigner
          version={definition.version}
          busy={busy || !!preview || !!panel || publishConfirm}
          onChange={setVersion}
          toolbarActions={
            <>
              <DefaultButton
                variant="secondary"
                onClick={() => setPanel("settings")}
              >
                Configurações
              </DefaultButton>
              <DefaultButton
                variant="secondary"
                onClick={() => setPanel("launchers")}
              >
                Launchers
              </DefaultButton>
            </>
          }
          onSave={() =>
            void act(async () => {
              await save();
              toast.success("Rascunho salvo.");
            })
          }
          onPreview={() => void act(async () => setPreview(await save()))}
          onPublish={canPublish ? () => setPublishConfirm(true) : undefined}
          onDetectFields={(componentKey) =>
            void act(() => detectFields(componentKey))
          }
        />
      </fieldset>

      {panel === "settings" && (
        <DashboardDialog
          title="Configurações e parâmetros"
          busy={busy}
          nestedDialog={parameter !== undefined}
          onClose={() => setPanel(null)}
        >
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <DefaultInput
                label="Nome"
                value={definition.dashboard.name}
                onChange={(event) =>
                  setDefinition({
                    ...definition,
                    dashboard: {
                      ...definition.dashboard,
                      name: event.target.value,
                    },
                  })
                }
              />
              <DefaultInput
                label="Descrição"
                value={definition.dashboard.description ?? ""}
                onChange={(event) =>
                  setDefinition({
                    ...definition,
                    dashboard: {
                      ...definition.dashboard,
                      description: event.target.value,
                    },
                  })
                }
              />
              <label>
                <input
                  type="checkbox"
                  checked={definition.dashboard.active}
                  onChange={(event) =>
                    setDefinition({
                      ...definition,
                      dashboard: {
                        ...definition.dashboard,
                        active: event.target.checked,
                      },
                    })
                  }
                />{" "}
                Ativo
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={definition.dashboard.controlAccess}
                  onChange={(event) =>
                    setDefinition({
                      ...definition,
                      dashboard: {
                        ...definition.dashboard,
                        controlAccess: event.target.checked,
                      },
                    })
                  }
                />{" "}
                Exigir permissão dinâmica
              </label>
              <span>Fonte: {definition.dashboard.dataSource}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="font-medium">Parâmetros:</span>
              {definition.version.parameters.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-1"
                >
                  <DefaultButton
                    variant="secondary"
                    onClick={() => setParameter(item)}
                  >
                    {item.label || item.name}
                  </DefaultButton>
                  <button
                    type="button"
                    className="text-sm text-red-600"
                    onClick={() =>
                      setVersion({
                        ...definition.version,
                        parameters: definition.version.parameters.filter(
                          (parameterItem) => parameterItem.name !== item.name,
                        ),
                      })
                    }
                  >
                    Remover
                  </button>
                </span>
              ))}
              <DefaultButton onClick={() => setParameter(null)}>
                Adicionar parâmetro
              </DefaultButton>
            </div>
            <div className="flex justify-end">
              <DefaultButton
                onClick={() =>
                  void act(async () => {
                    await save();
                    setPanel(null);
                    toast.success("Rascunho salvo.");
                  })
                }
              >
                Salvar rascunho
              </DefaultButton>
            </div>
          </fieldset>
        </DashboardDialog>
      )}

      {preview && (
        <DashboardDialog
          title="Preview DRAFT"
          fullHeight
          onClose={() => setPreview(null)}
        >
          <DashboardView
            key={`${preview.version.id}:${preview.version.revision}`}
            definition={preview}
            id={id}
            runtime={false}
          />
        </DashboardDialog>
      )}
      {panel === "launchers" && (
        <DashboardDialog
          title="Launchers"
          busy={launcherBusy}
          nestedDialog={launcherMenuManaging}
          onClose={() => setPanel(null)}
        >
          <DashboardLaunchers id={id} onBusyChange={setLauncherBusy} onManageChange={setLauncherMenuManaging} />
        </DashboardDialog>
      )}

      {parameter !== undefined && (
        <MetadataDialog
          allowSqlSource
          open={parameter !== undefined}
          kind="parameter"
          value={parameter ?? undefined}
          token={token}
          fields={EMPTY_FIELDS}
          groups={EMPTY_GROUPS}
          reservedNames={definition.version.parameters.map((item) => item.name)}
          onClose={() => setParameter(undefined)}
          onSave={(value) => {
            const next = value as ReportParameter;
            if (
              definition.version.parameters.some(
                (item) =>
                  item.name === next.name && item.name !== parameter?.name,
              )
            ) {
              toast.error("Já existe um parâmetro com este nome.");
              return;
            }
            setVersion({
              ...definition.version,
              parameters: parameter
                ? definition.version.parameters.map((item) =>
                    item.name === parameter.name ? next : item,
                  )
                : [...definition.version.parameters, next],
            });
            setParameter(undefined);
          }}
        />
      )}
      <ConfirmModal
        open={publishConfirm}
        title="Publicar dashboard"
        message="Salvar e publicar esta versão para todos os Launchers?"
        loading={busy}
        onCancel={() => setPublishConfirm(false)}
        onConfirm={() =>
          void act(async () => {
            const saved = await save();
            await dashboardRequest(token, `dashboards/${id}/publish`, "POST", {
              revision: saved.version.revision,
            });
            setPublishConfirm(false);
            setPreview(null);
            setDefinition(null);
            await load();
            window.dispatchEvent(new Event("dashboard-launchers:changed"));
            toast.success("Dashboard publicado.");
          })
        }
      />
    </Layout>
  );
}
