import { useCallback, useMemo, useState } from "react";
import { toast } from "react-toastify";
import Layout from "../../../../components/Layout";
import {
  GridForm,
  type Column,
  type Id,
} from "../../../../components/crud/GridForm";
import { useAuth } from "../../../../hooks/useAuth";
import DailyResultLineConfigForm from "./components/DailyResultLineConfigForm";
import { useDailyResultLineConfigCrud } from "./hooks/useDailyResultLineConfigCrud";
import type { Option } from "../../../../components/inputs/MultiSelect";
import type {
  DailyResultLineConfig,
  DailyResultLinePayload,
  VrMasterDreOption,
} from "./types";
import { DETAIL_SOURCE_OPTIONS } from "./types";

export default function DailyResultLineConfigPage() {
  const { token } = useAuth();
  const {
    fetchAll,
    createItem,
    updateItem,
    deleteItem,
    seedDefault,
    fetchVrMasterDreOptions,
  } =
    useDailyResultLineConfigCrud(token);
  const [rows, setRows] = useState<DailyResultLineConfig[]>([]);
  const [dreOptions, setDreOptions] = useState<Option[]>([]);
  const [vrMasterDreOptions, setVrMasterDreOptions] = useState<VrMasterDreOption[]>([]);
  const [dreOptionsError, setDreOptionsError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const fetchAllWithState = useCallback(async () => {
    void refreshVersion;
    const [data, vrMasterDreOptions] = await Promise.all([
      fetchAll(),
      fetchVrMasterDreOptions()
        .then((options) => {
          setDreOptionsError(null);
          return options;
        })
        .catch(() => {
          setDreOptionsError("Nao foi possivel carregar os DREs e contas do VRMaster. Atualize a pagina para tentar novamente.");
          return [] as VrMasterDreOption[];
        }),
    ]);
    setRows(data);
    setDreOptions(toDreOptions(vrMasterDreOptions));
    setVrMasterDreOptions(vrMasterDreOptions);
    return data;
  }, [fetchAll, fetchVrMasterDreOptions, refreshVersion]);

  const lineOptions = useMemo(
    () =>
      rows
        .slice()
        .sort((a, b) => a.order - b.order || a.id - b.id)
        .map((line) => ({
          value: line.lineId,
          label: `${line.lineId} - ${line.label}`,
        })),
    [rows],
  );

  const columns: Column<DailyResultLineConfig>[] = useMemo(
    () => [
      { key: "order", header: "Ordem", width: "80px", align: "right", sortable: true },
      { key: "lineId", header: "ID linha", width: "170px", sortable: true },
      { key: "label", header: "Descricao", width: "320px", sortable: true },
      {
        key: "sourceType",
        header: "Tipo",
        width: "150px",
        sortable: true,
        sortAccessor: (row) => sourceTypeLabel(row.sourceType),
        render: (row) => sourceTypeLabel(row.sourceType),
      },
      {
        key: "format",
        header: "Formato",
        width: "120px",
        sortable: true,
        sortAccessor: (row) => formatLabel(row.format),
        render: (row) => formatLabel(row.format),
      },
      {
        key: "distributionStrategy",
        header: "Estrategia",
        width: "240px",
        sortable: true,
        sortAccessor: (row) => distributionStrategyLabel(row),
        render: (row) => distributionStrategyLabel(row),
      },
      {
        key: "visible",
        header: "Visivel",
        width: "90px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.visible ? 1 : 0),
        render: (row) => statusBadge(row.visible),
      },
      {
        key: "active",
        header: "Ativa",
        width: "90px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.active ? 1 : 0),
        render: (row) => statusBadge(row.active),
      },
      {
        key: "detail",
        header: "Detalhe",
        width: "160px",
        align: "center",
        sortable: true,
        sortAccessor: (row) => detailText(row),
        render: (row) => detailLabel(row),
      },
      {
        key: "style",
        header: "Destaque",
        width: "140px",
        sortable: true,
        sortAccessor: (row) => styleText(row),
        render: (row) => styleText(row),
      },
    ],
    [],
  );

  return (
    <Layout title="Configurar Resultado Diario">
      {dreOptionsError && (
        <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {dreOptionsError}
        </p>
      )}
      <GridForm<DailyResultLineConfig, DailyResultLinePayload, Partial<DailyResultLinePayload>>
        title=""
        idOf={(row) => row.id}
        columns={columns}
        fetchAll={fetchAllWithState}
        createItem={createItem}
        updateItem={(id: Id, data) => updateItem(id, data)}
        deleteItem={deleteItem}
        renderForm={(props) => (
          <DailyResultLineConfigForm
            {...props}
            lineOptions={lineOptions}
            dreOptions={dreOptions}
            vrMasterDreOptions={vrMasterDreOptions}
          />
        )}
        searchPlaceholder="Buscar por ID, descricao, tipo ou origem..."
        exportFileName="resultado-diario-configuracao"
        exportTitle="Configurar Resultado Diario"
        defaultSort={{ key: "order", direction: "asc" }}
        canCreate
        canEdit
        canDelete
        actionsForRow={() => [
          {
            key: "seed-default",
            label: "Restaurar seed padrao",
            allowWithoutSelection: true,
            onClick: async () => {
              try {
                await seedDefault();
                setRefreshVersion((value) => value + 1);
                toast.success("Seed padrao aplicado com sucesso.", {
                  position: "top-right",
                  autoClose: 5000,
                  hideProgressBar: false,
                  pauseOnHover: true,
                  draggable: true,
                  theme: "dark",
                });
              } catch (error: unknown) {
                toast.error(error instanceof Error ? error.message : String(error), {
                  position: "top-right",
                  autoClose: 5000,
                  hideProgressBar: false,
                  pauseOnHover: true,
                  draggable: true,
                  theme: "dark",
                });
              }
            },
          },
        ]}
      />
    </Layout>
  );
}

function toDreOptions(options: VrMasterDreOption[]): Option[] {
  return options.map((option) => {
    const typeLabel = option.typeLabel ? ` - ${option.typeLabel}` : "";
    const orderLabel =
      option.order !== undefined && option.order !== null
        ? ` ordem ${option.order}`
        : "";

    return {
      value: option.id,
      label: `${option.id} - ${option.description}${typeLabel}${orderLabel}`,
    };
  });
}

function sourceTypeLabel(value: DailyResultLineConfig["sourceType"]) {
  const labels: Record<DailyResultLineConfig["sourceType"], string> = {
    DIRECT_FIELD: "Campo direto",
    PARTICIPATION: "Participacao",
    SUM: "Soma",
    GROUP: "Grupo",
    DRE_VRMASTER: "DRE VRMaster",
  };

  return labels[value] ?? value;
}

function formatLabel(value?: DailyResultLineConfig["format"] | null) {
  if (value === "money") return "Monetario";
  if (value === "percent") return "Percentual";
  return "-";
}

function distributionStrategyLabel(row: DailyResultLineConfig) {
  if (row.sourceType !== "DIRECT_FIELD") return "-";

  const sourceConfig = asRecord(row.sourceConfig);
  const value = sourceConfig?.distributionStrategy;

  if (value === "PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT") {
    return "Resultado atual + rateio da diferenca";
  }

  if (value === "VRMASTER_COST_CENTER_BASE_WITH_FALLBACK_APPORTIONMENT") {
    return "Base VRMaster + rateio sem centro";
  }

  if (value === "VRMASTER_COST_CENTER_EXACT") {
    return "Base VRMaster exata por centro";
  }

  return "Nao definida";
}

function styleText(row: DailyResultLineConfig) {
  return [
    row.bold ? "Negrito" : null,
    row.shade ? "Fundo" : null,
  ].filter(Boolean).join(" / ") || "-";
}

function detailText(row: DailyResultLineConfig) {
  const detailConfig = asRecord(row.detailConfig);
  const defaultDetailSource = DETAIL_SOURCE_OPTIONS.find((option) =>
    option.implementedLineIds.includes(row.lineId),
  );
  const hasDefaultDetail = Boolean(defaultDetailSource && !detailConfig);
  const enabled =
    hasDefaultDetail ||
    (detailConfig?.enabled !== false &&
      detailConfig?.detailEnabled !== false &&
      (detailConfig?.enabled === true ||
        detailConfig?.detailEnabled === true ||
        Boolean(detailConfig?.detailSourceKey || detailConfig?.detailSourceType)));

  if (!enabled) return "Nao";

  const key =
    typeof detailConfig?.detailSourceKey === "string"
      ? detailConfig.detailSourceKey
      : defaultDetailSource
        ? defaultDetailSource.detailSourceKey
        : "-";

  return `Sim - ${key}`;
}

function statusBadge(enabled: boolean) {
  return (
    <span
      className={[
        "rounded-full px-2 py-1 text-xs",
        enabled
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200"
          : "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
      ].join(" ")}
    >
      {enabled ? "Sim" : "Nao"}
    </span>
  );
}

function detailLabel(row: DailyResultLineConfig) {
  const detailConfig = asRecord(row.detailConfig);
  const defaultDetailSource = DETAIL_SOURCE_OPTIONS.find((option) =>
    option.implementedLineIds.includes(row.lineId),
  );
  const hasDefaultDetail = Boolean(defaultDetailSource && !detailConfig);
  const enabled =
    hasDefaultDetail ||
    (detailConfig?.enabled !== false &&
      detailConfig?.detailEnabled !== false &&
      (detailConfig?.enabled === true ||
        detailConfig?.detailEnabled === true ||
        Boolean(detailConfig?.detailSourceKey || detailConfig?.detailSourceType)));

  if (!enabled) return statusBadge(false);

  const key =
    typeof detailConfig?.detailSourceKey === "string"
      ? detailConfig.detailSourceKey
      : defaultDetailSource
        ? defaultDetailSource.detailSourceKey
        : "-";

  return (
    <span className="rounded-full bg-blue-100 px-2 py-1 text-xs text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
      Sim - {key}
    </span>
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
