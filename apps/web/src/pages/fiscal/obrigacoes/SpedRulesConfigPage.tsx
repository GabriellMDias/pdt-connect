import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditNoteIcon from "@mui/icons-material/EditNote";
import HistoryIcon from "@mui/icons-material/History";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PublishedWithChangesIcon from "@mui/icons-material/PublishedWithChanges";
import RestoreIcon from "@mui/icons-material/Restore";
import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/Settings";
import ToggleOffIcon from "@mui/icons-material/ToggleOff";
import ToggleOnIcon from "@mui/icons-material/ToggleOn";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { toast } from "react-toastify";

import Layout from "../../../components/Layout";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import { IconButton } from "../../../components/crud/primitives";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import {
  fieldControlBaseClass,
  fieldLabelClass,
} from "../../../components/inputs/styles";
import SimpleTable, { type Column } from "../../../components/table/SimpleTable";
import Tag from "../../../components/Tag";
import { useAuth } from "../../../hooks/useAuth";
import { hasPermission, type PermissionBag } from "../../../services/permission";
import {
  spedRulesApi,
  type ItemPredicateCondition,
  type ItemPredicateConditionGroup,
  type ItemPredicateDefinition,
  type ItemPredicateFieldPath,
  type ItemPredicateOperator,
  type CreateSpedRulePayload,
  type SpedAnalysisGroup,
  type SpedArquivoAnalise,
  type SpedFieldCatalogItem,
  type SpedRuleAuditLog,
  type SpedRuleDetail,
  type SpedRuleListItem,
  type SpedRuleOperationalMode,
  type SpedRuleTestRunResponse,
  type SpedRuleVersion,
} from "./spedRulesApi";

const EDIT_PERMISSION = "sped:editarRegras";
const REPORT_PERMISSION = "sped:consultarRelatorioSPED";
const EMPTY_ARRAY: never[] = [];

type ModalTab = "details" | "edit" | "test" | "versions" | "history";

type ConfirmAction = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  refreshDetailAfter?: boolean;
  run: () => Promise<void>;
};

type EditableCondition = {
  id: string;
  field: ItemPredicateFieldPath;
  operator: ItemPredicateOperator;
  rawValue: string;
};

const FIELD_OPTIONS: Array<{ value: ItemPredicateFieldPath; label: string }> = [
  { value: "C170.COD_ITEM", label: "Código item" },
  { value: "C170.COD_NAT", label: "Código natureza" },
  { value: "C170.CFOP", label: "CFOP" },
  { value: "C170.CST_ICMS", label: "CST ICMS" },
  { value: "C170.VL_ICMS", label: "Valor ICMS" },
];

const STRING_OPERATORS: Array<{ value: ItemPredicateOperator; label: string }> = [
  { value: "EQ", label: "igual a" },
  { value: "NEQ", label: "diferente de" },
  { value: "IN", label: "está em" },
  { value: "NOT_IN", label: "não está em" },
];

const NUMBER_OPERATORS: Array<{ value: ItemPredicateOperator; label: string }> = [
  { value: "EQ", label: "igual a" },
  { value: "NEQ", label: "diferente de" },
  { value: "GT", label: "maior que" },
  { value: "GTE", label: "maior ou igual a" },
  { value: "LT", label: "menor que" },
  { value: "LTE", label: "menor ou igual a" },
  { value: "IS_ZERO", label: "é zero" },
];

function tagClassName(
  tone: "success" | "danger" | "neutral" | "info" | "warning" | "purple",
) {
  switch (tone) {
    case "success":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
    case "danger":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
    case "info":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
    case "warning":
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
    case "purple":
      return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200";
    default:
      return "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-200";
  }
}

function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("pt-BR");
}

function formatIssueCell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return JSON.stringify(value);
}

function formatMatchStatus(value: boolean | null) {
  if (value === null) return "Não comparado";
  return value ? "OK" : "Divergente";
}

function ruleKindLabel(kind: string) {
  switch (kind) {
    case "ITEM_PREDICATE":
      return "Predicado por item";
    case "LOOKUP_PREDICATE":
      return "Predicado com lookup";
    case "AGGREGATE_RECONCILIATION":
      return "Reconciliação agregada";
    case "REPORT_PROJECTION":
      return "Relatório";
    default:
      return kind || "-";
  }
}

function sourceLabel(source: string) {
  return source === "CONFIGURABLE" ? "Configurável" : "Código fixo";
}

function operationalModeLabel(mode?: SpedRuleOperationalMode | string | null) {
  switch (mode) {
    case "FIXED_ONLY":
      return "Somente fixa";
    case "SHADOW":
      return "Shadow";
    case "CONFIGURABLE_OFFICIAL":
      return "Configurável oficial";
    case "DISABLED":
      return "Configurável desativada";
    default:
      return mode || "-";
  }
}

function operationalModeTone(mode?: SpedRuleOperationalMode | string | null) {
  if (mode === "CONFIGURABLE_OFFICIAL") return "danger";
  if (mode === "SHADOW") return "warning";
  if (mode === "FIXED_ONLY") return "info";
  return "neutral";
}

function versionStatusTone(status?: string | null) {
  if (status === "PUBLISHED") return "success";
  if (status === "DRAFT") return "warning";
  if (status === "RETIRED") return "neutral";
  return "neutral";
}

function BooleanTag({ value }: { value: boolean }) {
  return (
    <Tag className={tagClassName(value ? "success" : "neutral")}>
      {value ? "Sim" : "Não"}
    </Tag>
  );
}

function StatusTag({ value }: { value?: string | null }) {
  return (
    <Tag className={tagClassName(versionStatusTone(value))}>
      {value ?? "-"}
    </Tag>
  );
}

export default function SpedRulesConfigPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(() => (permissions ?? []) as PermissionBag, [permissions]);
  const isAdmin = userId === 0;
  const canEdit = isAdmin || hasPermission(perms, EDIT_PERMISSION);
  const canRunTest = canEdit && (isAdmin || hasPermission(perms, REPORT_PERMISSION));

  const [rules, setRules] = useState<SpedRuleListItem[]>([]);
  const [analysisGroups, setAnalysisGroups] = useState<SpedAnalysisGroup[]>([]);
  const [fieldCatalog, setFieldCatalog] = useState<SpedFieldCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [kindFilter, setKindFilter] = useState("");
  const [showCreateRule, setShowCreateRule] = useState(false);

  const [detail, setDetail] = useState<SpedRuleDetail | null>(null);
  const [versions, setVersions] = useState<SpedRuleVersion[]>([]);
  const [audit, setAudit] = useState<SpedRuleAuditLog[]>([]);
  const [modalTab, setModalTab] = useState<ModalTab>("details");
  const [detailLoading, setDetailLoading] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const [nextRules, nextGroups, nextFieldCatalog] = await Promise.all([
        spedRulesApi.list(token),
        spedRulesApi.listGroups(token),
        spedRulesApi.fieldCatalog(token),
      ]);
      setRules(nextRules);
      setAnalysisGroups(nextGroups);
      setFieldCatalog(nextFieldCatalog);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar as regras SPED.",
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const groups = useMemo(
    () =>
      analysisGroups
        .filter((group) => group.active)
        .map((group) => group.name)
        .sort((a, b) => a.localeCompare(b)),
    [analysisGroups],
  );

  const kinds = useMemo(
    () =>
      Array.from(new Set(rules.map((rule) => rule.kind).filter(Boolean))).sort(),
    [rules],
  );

  const filteredRules = useMemo(() => {
    const normalizedQuery = normalizeSearch(query);
    return rules.filter((rule) => {
      const matchesQuery =
        !normalizedQuery ||
        normalizeSearch(`${rule.code} ${rule.name} ${rule.description ?? ""}`).includes(
          normalizedQuery,
        );
      const matchesGroup = !groupFilter || rule.group === groupFilter;
      const matchesKind = !kindFilter || rule.kind === kindFilter;
      const matchesActive =
        activeFilter === "ALL" ||
        (activeFilter === "ACTIVE" ? rule.active : !rule.active);

      return matchesQuery && matchesGroup && matchesKind && matchesActive;
    });
  }, [activeFilter, groupFilter, kindFilter, query, rules]);

  const refreshDetail = useCallback(
    async (ruleId: number) => {
      setDetailLoading(true);
      try {
        const [nextDetail, nextVersions, nextAudit] = await Promise.all([
          spedRulesApi.get(ruleId, token),
          spedRulesApi.versions(ruleId, token),
          spedRulesApi.audit(ruleId, token),
        ]);
        setDetail(nextDetail);
        setVersions(nextVersions);
        setAudit(nextAudit.items);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar os detalhes da regra.",
        );
      } finally {
        setDetailLoading(false);
      }
    },
    [token],
  );

  const openRule = useCallback(
    async (rule: SpedRuleListItem, tab: ModalTab) => {
      setModalTab(tab);
      setEditorDirty(false);
      setDetail({
        ...rule,
        createdByUserId: null,
        createdAt: "",
        updatedAt: "",
        currentVersionDetail: null,
        versions: [],
        recentShadowExecutions: [],
      });
      await refreshDetail(rule.id);
    },
    [refreshDetail],
  );

  function tryCloseModal() {
    if (editorDirty) {
      const confirmed = window.confirm(
        "Existem alterações não salvas no editor. Deseja sair mesmo assim?",
      );
      if (!confirmed) return;
    }

    setDetail(null);
    setVersions([]);
    setAudit([]);
    setEditorDirty(false);
  }

  async function runConfirmedAction() {
    if (!confirmAction || busyAction) return;

    setBusyAction(confirmAction.title);
    try {
      await confirmAction.run();
      setConfirmAction(null);
      await loadRules();
      if (detail && confirmAction.refreshDetailAfter !== false) {
        await refreshDetail(detail.id);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "A ação não pôde ser concluída.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  const confirmPublish = useCallback((
    rule: Pick<SpedRuleListItem, "id" | "code">,
    versionId?: number,
    versionNumber?: number,
  ) => {
    setConfirmAction({
      title: "Publicar versão",
      message:
        `Publicar ${
          versionNumber ? `a versão ${versionNumber}` : "o draft mais recente"
        } da regra ${rule.code}?\n\n` +
        "Isso altera apenas a versão configurável usada em shadow mode. O resultado oficial continua vindo das regras fixas.",
      confirmLabel: "Publicar",
      run: async () => {
        await spedRulesApi.publish(rule.id, versionId, "Publicado pela tela administrativa", token);
        toast.success("Versão publicada em shadow mode.");
      },
    });
  }, [token]);

  const confirmRollback = useCallback((
    rule: Pick<SpedRuleListItem, "id" | "code">,
    versionId?: number,
    versionNumber?: number,
  ) => {
    setConfirmAction({
      title: "Executar rollback",
      message:
        `Deseja apontar a regra ${rule.code} para ${
          versionNumber ? `a versão ${versionNumber}` : "a versão publicada anterior"
        }?\n\nO histórico será preservado e as análises oficiais fixas não serão alteradas.`,
      confirmLabel: "Rollback",
      tone: "danger",
      run: async () => {
        await spedRulesApi.rollback(rule.id, versionId, "Rollback pela tela administrativa", token);
        toast.success("Rollback registrado.");
      },
    });
  }, [token]);

  const confirmToggleActive = useCallback((rule: SpedRuleListItem) => {
    const nextActive = !rule.active;
    setConfirmAction({
      title: nextActive ? "Ativar regra" : "Desativar regra",
      message:
        `${nextActive ? "Ativar" : "Desativar"} a regra configurável ${rule.code}?\n\n` +
        "Esta ação afeta somente a execução em shadow mode.",
      confirmLabel: nextActive ? "Ativar" : "Desativar",
      tone: nextActive ? "primary" : "danger",
      run: async () => {
        await spedRulesApi.updateActive(
          rule.id,
          nextActive,
          nextActive
            ? "Ativada pela tela administrativa"
            : "Desativada pela tela administrativa",
          token,
        );
        toast.success(nextActive ? "Regra ativada." : "Regra desativada.");
      },
    });
  }, [token]);

  const confirmChangeMode = useCallback((
    rule: Pick<SpedRuleListItem, "id" | "code" | "operationalMode" | "currentVersionStatus">,
    mode: SpedRuleOperationalMode,
  ) => {
    if (rule.operationalMode === mode) return;

    const isOfficial = mode === "CONFIGURABLE_OFFICIAL";
    setConfirmAction({
      title: isOfficial ? "Tornar regra oficial" : "Alterar modo da regra",
      message:
        `Alterar a regra ${rule.code} de ${operationalModeLabel(rule.operationalMode)} para ${operationalModeLabel(mode)}?\n\n` +
        (isOfficial
          ? "A API só permitirá esta mudança se a versão atual estiver publicada e houver shadow/dry-run recente sem divergências. Se a regra configurável falhar durante o upload, a regra fixa equivalente será usada como fallback."
          : "Esta alteração não apaga histórico e não remove a regra fixa equivalente."),
      confirmLabel: isOfficial ? "Tornar oficial" : "Alterar modo",
      tone: isOfficial ? "danger" : "primary",
      run: async () => {
        await spedRulesApi.updateMode(
          rule.id,
          mode,
          `Modo alterado para ${mode} pela tela administrativa`,
          token,
        );
        toast.success("Modo operacional atualizado.");
      },
    });
  }, [token]);

  const createGroup = useCallback(async (
    payload: {
      code: string;
      name: string;
      description?: string;
      sortOrder?: number;
    },
  ) => {
    await spedRulesApi.createGroup(payload, token);
    toast.success("Grupo SPED criado.");
    await loadRules();
  }, [loadRules, token]);

  const updateGroup = useCallback(async (
    group: SpedAnalysisGroup,
    patch: {
      name?: string;
      description?: string;
      sortOrder?: number;
      reason?: string;
    },
  ) => {
    await spedRulesApi.updateGroup(group.id, patch, token);
    toast.success("Grupo SPED atualizado.");
    await loadRules();
  }, [loadRules, token]);

  const toggleGroupActive = useCallback(async (group: SpedAnalysisGroup) => {
    await spedRulesApi.updateGroupActive(
      group.id,
      !group.active,
      !group.active
        ? "Grupo ativado pela tela administrativa"
        : "Grupo inativado pela tela administrativa",
      token,
    );
    toast.success(!group.active ? "Grupo ativado." : "Grupo inativado.");
    await loadRules();
  }, [loadRules, token]);

  const confirmDeleteGroup = useCallback((group: SpedAnalysisGroup) => {
    setConfirmAction({
      title: "Excluir grupo",
      message:
        `Excluir o grupo ${group.name}?\n\n` +
        "Se houver regras vinculadas, o backend arquivará o grupo para preservar histórico.",
      confirmLabel: "Excluir",
      tone: "danger",
      refreshDetailAfter: false,
      run: async () => {
        const result = await spedRulesApi.deleteGroup(group.id, token);
        toast.success(result.archived ? "Grupo arquivado." : "Grupo excluído.");
      },
    });
  }, [token]);

  const createRule = useCallback(async (payload: CreateSpedRulePayload) => {
    const created = await spedRulesApi.create(payload, token);
    toast.success("Análise SPED criada com versão inicial em draft.");
    setShowCreateRule(false);
    await loadRules();
    await openRule(created, "versions");
  }, [loadRules, openRule, token]);

  const updateRuleMetadata = useCallback(async (
    rule: SpedRuleDetail,
    payload: {
      name?: string;
      description?: string;
      severity?: SpedRuleListItem["severity"];
      executionOrder?: number;
      reason?: string;
    },
  ) => {
    await spedRulesApi.update(rule.id, payload, token);
    toast.success("Metadados da análise atualizados.");
    await loadRules();
    await refreshDetail(rule.id);
  }, [loadRules, refreshDetail, token]);

  const updateRuleGroup = useCallback(async (
    rule: SpedRuleDetail,
    groupId: number | null,
  ) => {
    await spedRulesApi.updateRuleGroup(
      rule.id,
      groupId,
      "Grupo alterado pela tela administrativa",
      token,
    );
    toast.success("Grupo da análise atualizado.");
    await loadRules();
    await refreshDetail(rule.id);
  }, [loadRules, refreshDetail, token]);

  const confirmDeleteRule = useCallback((rule: Pick<SpedRuleListItem, "id" | "code">) => {
    setConfirmAction({
      title: "Excluir análise",
      message:
        `Excluir a análise ${rule.code}?\n\n` +
        "Se ela já tiver sido publicada ou executada, o backend fará arquivamento lógico para preservar rastreabilidade fiscal.",
      confirmLabel: "Excluir",
      tone: "danger",
      refreshDetailAfter: false,
      run: async () => {
        const result = await spedRulesApi.remove(
          rule.id,
          "Exclusão solicitada pela tela administrativa",
          token,
        );
        toast.success(result.archived ? "Análise arquivada." : "Análise excluída.");
        if (detail?.id === rule.id) {
          setDetail(null);
          setVersions([]);
          setAudit([]);
        }
      },
    });
  }, [detail?.id, token]);

  const columns: Column<SpedRuleListItem>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Código",
        width: 210,
        minWidth: 160,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => row.code,
        cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
      },
      {
        key: "name",
        header: "Nome",
        width: 340,
        minWidth: 220,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => row.name,
        overflow: "wrap",
        cell: (row) => (
          <div className="leading-tight">
            <div className="font-semibold text-neutral-800 dark:text-neutral-100">
              {row.name}
            </div>
            {row.description ? (
              <div className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {row.description}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        key: "group",
        header: "Grupo",
        width: 190,
        minWidth: 140,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => row.group,
        cell: (row) => row.group || "-",
      },
      {
        key: "kind",
        header: "Tipo",
        width: 165,
        minWidth: 140,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => ruleKindLabel(row.kind),
        cell: (row) => <Tag className={tagClassName("info")}>{ruleKindLabel(row.kind)}</Tag>,
      },
      {
        key: "severity",
        header: "Severidade",
        width: 120,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.severity,
        cell: (row) => <Tag className={tagClassName("danger")}>{row.severity}</Tag>,
      },
      {
        key: "source",
        header: "Origem",
        width: 130,
        align: "center",
        sortable: true,
        sortAccessor: (row) => sourceLabel(row.source),
        cell: (row) => <Tag className={tagClassName("purple")}>{sourceLabel(row.source)}</Tag>,
      },
      {
        key: "active",
        header: "Ativo",
        width: 95,
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.active ? 1 : 0),
        cell: (row) => <BooleanTag value={row.active} />,
      },
      {
        key: "currentVersion",
        header: "Versão",
        width: 95,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.currentVersion ?? 0,
        cell: (row) => row.currentVersion ?? "-",
      },
      {
        key: "status",
        header: "Status",
        width: 120,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.currentVersionStatus ?? "",
        cell: (row) => <StatusTag value={row.currentVersionStatus} />,
      },
      {
        key: "publishedAt",
        header: "Última publicação",
        width: 170,
        sortable: true,
        sortAccessor: (row) => row.publishedAt ?? "",
        cell: (row) => formatDateTime(row.publishedAt),
      },
      {
        key: "operationalMode",
        header: "Modo",
        width: 185,
        align: "center",
        sortable: true,
        sortAccessor: (row) => operationalModeLabel(row.operationalMode),
        cell: (row) => (
          <Tag className={tagClassName(operationalModeTone(row.operationalMode))}>
            {operationalModeLabel(row.operationalMode)}
          </Tag>
        ),
      },
      {
        key: "shadowMode",
        header: "Shadow",
        width: 125,
        align: "center",
        sortable: true,
        sortAccessor: (row) => (row.shadowModeActive ? 1 : 0),
        cell: (row) => (
          <Tag className={tagClassName(row.shadowModeActive ? "warning" : "neutral")}>
            {row.shadowMode ? (row.shadowModeActive ? "Rodando" : "Pausado") : "Não"}
          </Tag>
        ),
      },
      {
        key: "signals",
        header: "Sinais",
        width: 155,
        align: "center",
        cell: (row) => (
          <div className="flex justify-center gap-1">
            {row.hasRecentDivergence ? (
              <Tag className={tagClassName("warning")}>Divergência</Tag>
            ) : null}
            {row.hasRecentShadowFailure ? (
              <Tag className={tagClassName("danger")}>Falha</Tag>
            ) : null}
            {!row.hasRecentDivergence && !row.hasRecentShadowFailure ? (
              <Tag className={tagClassName("neutral")}>OK</Tag>
            ) : null}
          </div>
        ),
      },
      {
        key: "actions",
        header: "Ações",
        width: 250,
        minWidth: 220,
        align: "center",
        cell: (row) => (
          <div className="flex flex-wrap justify-center gap-1">
            <IconButton title="Visualizar" onClick={() => void openRule(row, "details")}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Editar configuração / criar draft"
              onClick={() => void openRule(row, "edit")}
              disabled={!canEdit}
              variant="primary"
            >
              <EditNoteIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Publicar draft mais recente"
              onClick={() => confirmPublish(row)}
              disabled={!canEdit}
              variant="green"
            >
              <PublishedWithChangesIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Testar regra em arquivo SPED"
              onClick={() => void openRule(row, "test")}
              disabled={!canRunTest}
              variant="primary"
            >
              <PlayArrowIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Rollback para versão publicada anterior"
              onClick={() => confirmRollback(row)}
              disabled={!canEdit}
              variant="danger"
            >
              <RestoreIcon fontSize="small" />
            </IconButton>
            <IconButton
              title={row.active ? "Desativar shadow mode" : "Ativar shadow mode"}
              onClick={() => confirmToggleActive(row)}
              disabled={!canEdit}
            >
              {row.active ? (
                <ToggleOnIcon fontSize="small" />
              ) : (
                <ToggleOffIcon fontSize="small" />
              )}
            </IconButton>
            <IconButton title="Histórico" onClick={() => void openRule(row, "history")}>
              <HistoryIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Excluir ou arquivar"
              onClick={() => confirmDeleteRule(row)}
              disabled={!canEdit}
              variant="danger"
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </div>
        ),
      },
    ],
    [
      canEdit,
      canRunTest,
      confirmDeleteRule,
      confirmPublish,
      confirmRollback,
      confirmToggleActive,
      openRule,
    ],
  );

  return (
    <Layout title="Configurações SPED">
      <div className="h-full p-4 md:p-6">
        <div className="mx-auto flex h-full max-w-[1700px] flex-col gap-4 overflow-y-auto rounded-2xl border border-neutral-200 bg-white/95 p-4 text-neutral-800 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100">
          <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <SettingsIcon fontSize="small" />
                <h1 className="text-xl font-semibold">Regras SPED configuráveis</h1>
              </div>
              <p className="mt-1 max-w-4xl text-sm text-neutral-600 dark:text-neutral-300">
                Administração controlada das regras configuráveis em shadow mode. O
                relatório oficial continua usando as análises fixas atuais.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <DefaultButton
                type="button"
                onClick={() => setShowCreateRule((value) => !value)}
                disabled={!canEdit}
              >
                <AddIcon fontSize="small" />
                Nova anÃ¡lise
              </DefaultButton>
              <DefaultButton
                type="button"
                onClick={() => void loadRules()}
                disabled={loading}
                variant="secondary"
              >
                {loading ? "Atualizando..." : "Atualizar"}
              </DefaultButton>
            </div>
          </header>

          <GroupsManagementPanel
            groups={analysisGroups}
            canEdit={canEdit}
            onCreate={createGroup}
            onUpdate={updateGroup}
            onToggleActive={toggleGroupActive}
            onDelete={confirmDeleteGroup}
          />

          {showCreateRule ? (
            <CreateItemPredicateRulePanel
              groups={analysisGroups}
              fieldCatalog={fieldCatalog}
              canEdit={canEdit}
              onCreate={createRule}
              onCancel={() => setShowCreateRule(false)}
            />
          ) : null}

          <section className="grid gap-3 rounded-2xl border border-neutral-200 bg-white/80 p-3 dark:border-neutral-700 dark:bg-neutral-900/30 lg:grid-cols-[minmax(240px,1fr)_220px_180px_220px]">
            <DefaultInput
              label="Buscar"
              iconLeft={<SearchIcon fontSize="small" />}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nome, código ou descrição"
            />
            <SelectField
              label="Grupo"
              value={groupFilter}
              onChange={setGroupFilter}
              options={[
                { value: "", label: "Todos" },
                ...groups.map((group) => ({ value: group, label: group })),
              ]}
            />
            <SelectField
              label="Ativo"
              value={activeFilter}
              onChange={(value) =>
                setActiveFilter(value as "ALL" | "ACTIVE" | "INACTIVE")
              }
              options={[
                { value: "ALL", label: "Todos" },
                { value: "ACTIVE", label: "Ativos" },
                { value: "INACTIVE", label: "Inativos" },
              ]}
            />
            <SelectField
              label="Tipo"
              value={kindFilter}
              onChange={setKindFilter}
              options={[
                { value: "", label: "Todos" },
                ...kinds.map((kind) => ({ value: kind, label: ruleKindLabel(kind) })),
              ]}
            />
          </section>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            Shadow mode: alterações publicadas aqui servem para comparação e auditoria.
            Elas não substituem os apontamentos oficiais exibidos ao usuário no upload
            SPED.
          </div>

          <SimpleTable<SpedRuleListItem>
            columns={columns}
            data={filteredRules}
            loading={loading}
            emptyMessage="Nenhuma regra configurável encontrada."
            getRowKey={(row) => row.id}
            onRowDoubleClick={(row) => void openRule(row, "details")}
            wrapperClassName="min-h-[380px] max-h-[calc(100vh-330px)] overflow-auto rounded-2xl border border-neutral-200 dark:border-neutral-700"
            tableClassName="w-full min-w-[1830px] text-sm text-left"
            stickyHeader
            rowBaseClassName="border-b border-neutral-100 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/60"
            exportOptions={{
              enabled: true,
              filename: "regras-sped-configuraveis",
              sheetName: "Regras SPED",
              mapCell: (_value, row, col) => exportCell(row, col.key),
            }}
          />
        </div>
      </div>

      {detail ? (
        <RuleDetailModal
          rule={detail}
          versions={versions}
          audit={audit}
          groups={analysisGroups}
          loading={detailLoading}
          tab={modalTab}
          canEdit={canEdit}
          canRunTest={canRunTest}
          token={token}
          onTabChange={(nextTab) => {
            if (editorDirty && nextTab !== "edit") {
              const confirmed = window.confirm(
                "Existem alterações não salvas no editor. Deseja trocar de aba mesmo assim?",
              );
              if (!confirmed) return;
              setEditorDirty(false);
            }
            setModalTab(nextTab);
          }}
          onClose={tryCloseModal}
          onDirtyChange={setEditorDirty}
          onCreateDraft={async (payload) => {
            await spedRulesApi.createDraft(detail.id, payload, token);
            toast.success("Draft criado. Publique a versão quando estiver validada.");
            setEditorDirty(false);
            await refreshDetail(detail.id);
            await loadRules();
            setModalTab("versions");
          }}
          onPublish={(version) =>
            confirmPublish(detail, version?.id, version?.version)
          }
          onRollback={(version) =>
            confirmRollback(detail, version?.id, version?.version)
          }
          onToggleActive={() => confirmToggleActive(detail)}
          onChangeMode={(mode) => confirmChangeMode(detail, mode)}
          onUpdateMetadata={(payload) => updateRuleMetadata(detail, payload)}
          onUpdateGroup={(groupId) => updateRuleGroup(detail, groupId)}
          onDelete={() => confirmDeleteRule(detail)}
        />
      ) : null}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title ?? ""}
        message={confirmAction?.message ?? ""}
        confirmLabel={busyAction ? "Processando..." : confirmAction?.confirmLabel}
        confirmTone={confirmAction?.tone}
        loading={Boolean(busyAction)}
        onCancel={() => {
          if (!busyAction) setConfirmAction(null);
        }}
        onConfirm={() => void runConfirmedAction()}
      />
    </Layout>
  );
}

function GroupsManagementPanel({
  groups,
  canEdit,
  onCreate,
  onUpdate,
  onToggleActive,
  onDelete,
}: {
  groups: SpedAnalysisGroup[];
  canEdit: boolean;
  onCreate: (payload: {
    code: string;
    name: string;
    description?: string;
    sortOrder?: number;
  }) => Promise<void>;
  onUpdate: (
    group: SpedAnalysisGroup,
    patch: {
      name?: string;
      description?: string;
      sortOrder?: number;
      reason?: string;
    },
  ) => Promise<void>;
  onToggleActive: (group: SpedAnalysisGroup) => Promise<void>;
  onDelete: (group: SpedAnalysisGroup) => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!code.trim() || !name.trim()) {
      toast.error("Informe código e nome do grupo.");
      return;
    }

    setSaving(true);
    try {
      await onCreate({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || undefined,
        sortOrder: Number(sortOrder) || 0,
      });
      setCode("");
      setName("");
      setDescription("");
      setSortOrder("0");
    } finally {
      setSaving(false);
    }
  }

  async function edit(group: SpedAnalysisGroup) {
    const nextName = window.prompt("Nome do grupo", group.name);
    if (nextName === null) return;
    const nextDescription = window.prompt(
      "Descrição do grupo",
      group.description ?? "",
    );
    if (nextDescription === null) return;
    const nextOrder = window.prompt("Ordem do grupo", String(group.sortOrder));
    if (nextOrder === null) return;

    await onUpdate(group, {
      name: nextName.trim(),
      description: nextDescription.trim() || undefined,
      sortOrder: Number(nextOrder) || 0,
      reason: "Grupo atualizado pela tela administrativa",
    });
  }

  return (
    <InfoCard title="Grupos de análises SPED">
      <div className="grid gap-3 lg:grid-cols-[160px_220px_minmax(220px,1fr)_120px_auto]">
        <DefaultInput
          label="Código"
          value={code}
          disabled={!canEdit || saving}
          placeholder="c170"
          onChange={(event) => setCode(event.target.value)}
        />
        <DefaultInput
          label="Nome"
          value={name}
          disabled={!canEdit || saving}
          placeholder="C170"
          onChange={(event) => setName(event.target.value)}
        />
        <DefaultInput
          label="Descrição"
          value={description}
          disabled={!canEdit || saving}
          placeholder="Validações item a item"
          onChange={(event) => setDescription(event.target.value)}
        />
        <DefaultInput
          label="Ordem"
          type="number"
          value={sortOrder}
          disabled={!canEdit || saving}
          onChange={(event) => setSortOrder(event.target.value)}
        />
        <div className="flex items-end">
          <DefaultButton
            type="button"
            disabled={!canEdit || saving}
            onClick={() => void create()}
            className="w-full"
          >
            {saving ? "Criando..." : "Criar grupo"}
          </DefaultButton>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {groups.map((group) => (
          <div
            key={group.id}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900/40"
          >
            <Tag className={tagClassName(group.active ? "success" : "neutral")}>
              {group.name}
            </Tag>
            <span className="font-mono text-xs text-neutral-500">{group.code}</span>
            <span className="text-xs text-neutral-500">{group.rulesCount} regra(s)</span>
            <button
              type="button"
              className="cursor-pointer text-xs font-semibold text-pilar-green hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canEdit}
              onClick={() => void edit(group)}
            >
              editar
            </button>
            <button
              type="button"
              className="cursor-pointer text-xs font-semibold text-amber-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canEdit}
              onClick={() => void onToggleActive(group)}
            >
              {group.active ? "inativar" : "ativar"}
            </button>
            <button
              type="button"
              className="cursor-pointer text-xs font-semibold text-rose-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canEdit}
              onClick={() => onDelete(group)}
            >
              excluir
            </button>
          </div>
        ))}
      </div>
    </InfoCard>
  );
}

function CreateItemPredicateRulePanel({
  groups,
  fieldCatalog,
  canEdit,
  onCreate,
  onCancel,
}: {
  groups: SpedAnalysisGroup[];
  fieldCatalog: SpedFieldCatalogItem[];
  canEdit: boolean;
  onCreate: (payload: CreateSpedRulePayload) => Promise<void>;
  onCancel: () => void;
}) {
  const conditionFieldOptions = useMemo(
    () =>
      fieldCatalog
        .filter((field) => field.canUseInItemPredicateCondition)
        .map((field) => ({
          value: field.key as ItemPredicateFieldPath,
          label: field.label,
        })),
    [fieldCatalog],
  );
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupId, setGroupId] = useState("");
  const [executionOrder, setExecutionOrder] = useState("0");
  const [message, setMessage] = useState("");
  const [conditions, setConditions] = useState<EditableCondition[]>([
    newEditableCondition(),
  ]);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!code.trim() || !name.trim()) {
      toast.error("Informe código e nome da análise.");
      return;
    }
    const validation = validateEditorState(conditions, message);
    if (validation) {
      toast.error(validation);
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || undefined,
        groupId: groupId ? Number(groupId) : null,
        source: "CONFIGURABLE",
        kind: "ITEM_PREDICATE",
        severity: "ERROR",
        executionOrder: Number(executionOrder) || 0,
        active: false,
        operationalMode: "DISABLED",
        definition: {
          when: buildConditionGroup(conditions),
          message: message.trim(),
        },
        resultDefinition: buildDefaultItemPredicateResultDefinition(message.trim()),
        publish: false,
        reason: "Análise criada pela tela administrativa",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <InfoCard title="Nova análise ITEM_PREDICATE">
      <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
        Esta criação usa somente a DSL limitada. A regra nasce como DRAFT e
        desativada; publique e ative shadow mode depois de revisar.
      </div>

      <div className="grid gap-3 lg:grid-cols-4">
        <DefaultInput
          label="Código"
          value={code}
          disabled={!canEdit || submitting}
          placeholder="NOVA_REGRA_C170"
          onChange={(event) => setCode(event.target.value)}
        />
        <DefaultInput
          label="Nome"
          value={name}
          disabled={!canEdit || submitting}
          onChange={(event) => setName(event.target.value)}
        />
        <SelectField
          label="Grupo"
          value={groupId}
          disabled={!canEdit || submitting}
          onChange={setGroupId}
          options={[
            { value: "", label: "Sem grupo" },
            ...groups.map((group) => ({
              value: String(group.id),
              label: group.name,
            })),
          ]}
        />
        <DefaultInput
          label="Ordem"
          type="number"
          min={0}
          value={executionOrder}
          disabled={!canEdit || submitting}
          onChange={(event) => setExecutionOrder(event.target.value)}
        />
      </div>

      <div className="mt-3">
        <label className={fieldLabelClass}>Descrição</label>
        <textarea
          className={`${fieldControlBaseClass} min-h-20`}
          value={description}
          disabled={!canEdit || submitting}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <div className="mt-4 space-y-3">
        {conditions.map((condition) => (
          <div
            key={condition.id}
            className="grid gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-700 lg:grid-cols-[220px_180px_1fr_auto]"
          >
            <SelectField
              label="Campo"
              value={condition.field}
              disabled={!canEdit || submitting}
              onChange={(value) =>
                setConditions((prev) =>
                  prev.map((item) =>
                    item.id === condition.id
                      ? {
                          ...item,
                          field: value as ItemPredicateFieldPath,
                          operator: defaultOperatorForField(value as ItemPredicateFieldPath),
                          rawValue: "",
                        }
                      : item,
                  ),
                )
              }
              options={conditionFieldOptions.length ? conditionFieldOptions : FIELD_OPTIONS}
            />
            <SelectField
              label="Operador"
              value={condition.operator}
              disabled={!canEdit || submitting}
              onChange={(value) =>
                setConditions((prev) =>
                  prev.map((item) =>
                    item.id === condition.id
                      ? {
                          ...item,
                          operator: value as ItemPredicateOperator,
                          rawValue: value === "IS_ZERO" ? "" : item.rawValue,
                        }
                      : item,
                  ),
                )
              }
              options={operatorsForField(condition.field)}
            />
            <DefaultInput
              label="Valor"
              value={condition.rawValue}
              disabled={!canEdit || submitting || condition.operator === "IS_ZERO"}
              placeholder={placeholderForCondition(condition)}
              onChange={(event) =>
                setConditions((prev) =>
                  prev.map((item) =>
                    item.id === condition.id
                      ? { ...item, rawValue: event.target.value }
                      : item,
                  ),
                )
              }
            />
            <div className="flex items-end">
              <IconButton
                title="Remover condição"
                variant="danger"
                disabled={!canEdit || submitting || conditions.length <= 1}
                onClick={() =>
                  setConditions((prev) =>
                    prev.filter((item) => item.id !== condition.id),
                  )
                }
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </div>
          </div>
        ))}
        <DefaultButton
          type="button"
          variant="secondary"
          disabled={!canEdit || submitting}
          onClick={() => setConditions((prev) => [...prev, newEditableCondition()])}
        >
          Adicionar condição
        </DefaultButton>
      </div>

      <div className="mt-4">
        <label className={fieldLabelClass}>Mensagem exibida</label>
        <textarea
          className={`${fieldControlBaseClass} min-h-20`}
          value={message}
          disabled={!canEdit || submitting}
          placeholder="Ex.: CFOP {{C170.CFOP}} com CST inesperado {{C170.CST_ICMS}}"
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <DefaultButton
          type="button"
          disabled={!canEdit || submitting}
          onClick={() => void submit()}
        >
          {submitting ? "Criando..." : "Criar análise em draft"}
        </DefaultButton>
        <DefaultButton type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </DefaultButton>
      </div>
    </InfoCard>
  );
}

function RuleDetailModal({
  rule,
  versions,
  audit,
  groups,
  loading,
  tab,
  canEdit,
  canRunTest,
  token,
  onTabChange,
  onClose,
  onDirtyChange,
  onCreateDraft,
  onPublish,
  onRollback,
  onToggleActive,
  onChangeMode,
  onUpdateMetadata,
  onUpdateGroup,
  onDelete,
}: {
  rule: SpedRuleDetail;
  versions: SpedRuleVersion[];
  audit: SpedRuleAuditLog[];
  groups: SpedAnalysisGroup[];
  loading: boolean;
  tab: ModalTab;
  canEdit: boolean;
  canRunTest: boolean;
  token?: string | null;
  onTabChange: (tab: ModalTab) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onCreateDraft: (payload: {
    when: ItemPredicateConditionGroup;
    message: string;
    reason?: string;
  }) => Promise<void>;
  onPublish: (version?: SpedRuleVersion) => void;
  onRollback: (version?: SpedRuleVersion) => void;
  onToggleActive: () => void;
  onChangeMode: (mode: SpedRuleOperationalMode) => void;
  onUpdateMetadata: (payload: {
    name?: string;
    description?: string;
    severity?: SpedRuleListItem["severity"];
    executionOrder?: number;
    reason?: string;
  }) => Promise<void>;
  onUpdateGroup: (groupId: number | null) => Promise<void>;
  onDelete: () => void;
}) {
  const currentVersion = rule.currentVersionDetail;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-3 py-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100">
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 p-4 dark:border-neutral-700">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{rule.name}</h2>
              <Tag className={tagClassName("purple")}>{sourceLabel(rule.source)}</Tag>
              <Tag className={tagClassName(operationalModeTone(rule.operationalMode))}>
                {operationalModeLabel(rule.operationalMode)}
              </Tag>
            </div>
            <p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">
              {rule.code}
            </p>
          </div>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
            onClick={onClose}
            aria-label="Fechar"
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-neutral-200 p-3 dark:border-neutral-700">
          <TabButton active={tab === "details"} onClick={() => onTabChange("details")}>
            Detalhes
          </TabButton>
          <TabButton active={tab === "edit"} onClick={() => onTabChange("edit")}>
            Editar / draft
          </TabButton>
          <TabButton active={tab === "test"} onClick={() => onTabChange("test")}>
            Teste dry-run
          </TabButton>
          <TabButton active={tab === "versions"} onClick={() => onTabChange("versions")}>
            Versões
          </TabButton>
          <TabButton active={tab === "history"} onClick={() => onTabChange("history")}>
            Histórico
          </TabButton>
          <div className="ml-auto flex gap-2">
            <DefaultButton
              type="button"
              variant="secondary"
              onClick={onToggleActive}
              disabled={!canEdit || loading}
            >
              {rule.active ? "Desativar configurável" : "Ativar shadow"}
            </DefaultButton>
            <DefaultButton
              type="button"
              onClick={() => onPublish()}
              disabled={!canEdit || loading}
            >
              Publicar draft
            </DefaultButton>
          </div>
        </div>

        <div className="overflow-y-auto p-4">
          {loading ? (
            <div className="rounded-2xl border border-neutral-200 p-8 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-300">
              Carregando detalhes da regra...
            </div>
          ) : null}

          {!loading && tab === "details" ? (
            <RuleDetails
              rule={rule}
              currentVersion={currentVersion}
              groups={groups}
              canEdit={canEdit}
              onChangeMode={onChangeMode}
              onUpdateMetadata={onUpdateMetadata}
              onUpdateGroup={onUpdateGroup}
              onDelete={onDelete}
            />
          ) : null}

          {!loading && tab === "edit" ? (
            <ItemPredicateEditor
              rule={rule}
              currentVersion={currentVersion}
              canEdit={canEdit}
              onDirtyChange={onDirtyChange}
              onCreateDraft={onCreateDraft}
            />
          ) : null}

          {!loading && tab === "test" ? (
            <TestRunPanel
              rule={rule}
              versions={versions}
              token={token}
              canRunTest={canRunTest}
            />
          ) : null}

          {!loading && tab === "versions" ? (
            <VersionsPanel
              rule={rule}
              versions={versions}
              canEdit={canEdit}
              onPublish={onPublish}
              onRollback={onRollback}
            />
          ) : null}

          {!loading && tab === "history" ? <AuditPanel audit={audit} /> : null}
        </div>
      </div>
    </div>
  );
}

function RuleDetails({
  rule,
  currentVersion,
  groups,
  canEdit,
  onChangeMode,
  onUpdateMetadata,
  onUpdateGroup,
  onDelete,
}: {
  rule: SpedRuleDetail;
  currentVersion: SpedRuleVersion | null;
  groups: SpedAnalysisGroup[];
  canEdit: boolean;
  onChangeMode: (mode: SpedRuleOperationalMode) => void;
  onUpdateMetadata: (payload: {
    name?: string;
    description?: string;
    severity?: SpedRuleListItem["severity"];
    executionOrder?: number;
    reason?: string;
  }) => Promise<void>;
  onUpdateGroup: (groupId: number | null) => Promise<void>;
  onDelete: () => void;
}) {
  const definition = getItemPredicateDefinition(currentVersion?.definition);
  const [metadataName, setMetadataName] = useState(rule.name);
  const [metadataDescription, setMetadataDescription] = useState(
    rule.description ?? "",
  );
  const [metadataOrder, setMetadataOrder] = useState(String(rule.executionOrder ?? 0));
  const [selectedGroupId, setSelectedGroupId] = useState(
    rule.groupId == null ? "" : String(rule.groupId),
  );
  const [savingMetadata, setSavingMetadata] = useState(false);

  useEffect(() => {
    setMetadataName(rule.name);
    setMetadataDescription(rule.description ?? "");
    setMetadataOrder(String(rule.executionOrder ?? 0));
    setSelectedGroupId(rule.groupId == null ? "" : String(rule.groupId));
  }, [rule.description, rule.executionOrder, rule.groupId, rule.name]);

  async function saveMetadata() {
    const executionOrder = Number(metadataOrder);
    if (!metadataName.trim()) {
      toast.error("Informe o nome da análise.");
      return;
    }
    if (!Number.isInteger(executionOrder) || executionOrder < 0) {
      toast.error("Informe uma ordem válida.");
      return;
    }

    setSavingMetadata(true);
    try {
      await onUpdateMetadata({
        name: metadataName.trim(),
        description: metadataDescription.trim() || undefined,
        executionOrder,
        reason: "Metadados atualizados pela tela administrativa",
      });
    } finally {
      setSavingMetadata(false);
    }
  }

  async function saveGroup() {
    setSavingMetadata(true);
    try {
      await onUpdateGroup(selectedGroupId ? Number(selectedGroupId) : null);
    } finally {
      setSavingMetadata(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="space-y-4">
        <InfoCard title="Resumo">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <InfoItem label="Grupo" value={rule.group || "-"} />
            <InfoItem label="Tipo" value={ruleKindLabel(rule.kind)} />
            <InfoItem label="Severidade" value={rule.severity} />
            <InfoItem label="Ativo" value={rule.active ? "Sim" : "Não"} />
            <InfoItem label="Modo" value={operationalModeLabel(rule.operationalMode)} />
            <InfoItem label="Versão atual" value={String(rule.currentVersion ?? "-")} />
            <InfoItem label="Status" value={rule.currentVersionStatus ?? "-"} />
            <InfoItem label="Última publicação" value={formatDateTime(rule.publishedAt)} />
            <InfoItem label="Criada em" value={formatDateTime(rule.createdAt)} />
            <InfoItem label="Atualizada em" value={formatDateTime(rule.updatedAt)} />
          </div>
        </InfoCard>

        <InfoCard title="Condição atual">
          {definition ? (
            <div className="space-y-3">
              <p className="text-sm text-neutral-700 dark:text-neutral-200">
                {definition.message}
              </p>
              <ConditionSummary group={definition.when} />
            </div>
          ) : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Definição não disponível ou fora do editor ITEM_PREDICATE.
            </p>
          )}
        </InfoCard>

        <InfoCard title="Últimas execuções shadow">
          <SimpleTable
            columns={executionColumns}
            data={rule.recentShadowExecutions}
            getRowKey={(row) => row.id}
            emptyMessage="Nenhuma execução shadow recente."
            wrapperClassName="max-h-72 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
            tableClassName="w-full min-w-[760px] text-sm"
            stickyHeader
          />
        </InfoCard>
      </section>

      <aside className="space-y-4">
        <InfoCard title="Cadastro">
          <div className="space-y-3">
            <DefaultInput
              label="Nome"
              value={metadataName}
              disabled={!canEdit || savingMetadata}
              onChange={(event) => setMetadataName(event.target.value)}
            />
            <div>
              <label className={fieldLabelClass}>Descrição</label>
              <textarea
                className={`${fieldControlBaseClass} min-h-20`}
                value={metadataDescription}
                disabled={!canEdit || savingMetadata}
                onChange={(event) => setMetadataDescription(event.target.value)}
              />
            </div>
            <DefaultInput
              label="Ordem"
              type="number"
              min={0}
              value={metadataOrder}
              disabled={!canEdit || savingMetadata}
              onChange={(event) => setMetadataOrder(event.target.value)}
            />
            <DefaultButton
              type="button"
              className="w-full"
              disabled={!canEdit || savingMetadata}
              onClick={() => void saveMetadata()}
            >
              Salvar metadados
            </DefaultButton>
          </div>
        </InfoCard>

        <InfoCard title="Grupo">
          <div className="space-y-3">
            <SelectField
              label="Grupo configurável"
              value={selectedGroupId}
              disabled={!canEdit || savingMetadata}
              onChange={setSelectedGroupId}
              options={[
                { value: "", label: "Sem grupo" },
                ...groups.map((group) => ({
                  value: String(group.id),
                  label: `${group.name}${group.active ? "" : " (inativo)"}`,
                })),
              ]}
            />
            <DefaultButton
              type="button"
              variant="secondary"
              className="w-full"
              disabled={!canEdit || savingMetadata}
              onClick={() => void saveGroup()}
            >
              Mover análise
            </DefaultButton>
          </div>
        </InfoCard>

        <InfoCard title="Governança">
          <div className="space-y-2 text-sm text-neutral-700 dark:text-neutral-200">
            <p>Origem exibida: {sourceLabel(rule.source)}</p>
            <p>Modo atual: {operationalModeLabel(rule.operationalMode)}</p>
            <p>Execução oficial configurável: {rule.officialModeActive ? "ativa" : "inativa"}</p>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              Tornar uma regra configurável oficial exige versão publicada e paridade
              recente em shadow/dry-run. Se ela falhar no upload, a análise fixa
              equivalente será usada como fallback.
            </p>
            <SelectField
              label="Modo operacional"
              value={rule.operationalMode}
              disabled={!canEdit}
              onChange={(value) => onChangeMode(value as SpedRuleOperationalMode)}
              options={[
                { value: "FIXED_ONLY", label: "Somente regra fixa" },
                { value: "SHADOW", label: "Fixa + shadow mode" },
                { value: "CONFIGURABLE_OFFICIAL", label: "Configurável oficial" },
                { value: "DISABLED", label: "Configurável desativada" },
              ]}
            />
            {rule.currentVersionStatus !== "PUBLISHED" ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100">
                A regra só pode virar oficial depois que uma versão estiver publicada.
              </p>
            ) : null}
          </div>
        </InfoCard>

        <InfoCard title="JSON somente leitura">
          <ReadonlyJson value={currentVersion?.definition ?? {}} />
        </InfoCard>

        <InfoCard title="Exclusão segura">
          <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
            Regras com publicação ou execução são arquivadas pelo backend para
            preservar histórico fiscal.
          </p>
          <DefaultButton
            type="button"
            variant="secondary"
            className="w-full border border-rose-200 text-rose-700 hover:bg-rose-50"
            disabled={!canEdit}
            onClick={onDelete}
          >
            Excluir / arquivar análise
          </DefaultButton>
        </InfoCard>
      </aside>
    </div>
  );
}

function ItemPredicateEditor({
  rule,
  currentVersion,
  canEdit,
  onDirtyChange,
  onCreateDraft,
}: {
  rule: SpedRuleDetail;
  currentVersion: SpedRuleVersion | null;
  canEdit: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onCreateDraft: (payload: {
    when: ItemPredicateConditionGroup;
    message: string;
    reason?: string;
  }) => Promise<void>;
}) {
  const definition = getItemPredicateDefinition(currentVersion?.definition);
  const parsed = useMemo(() => parseEditableConditions(definition), [definition]);
  const [conditions, setConditions] = useState<EditableCondition[]>(
    parsed.conditions,
  );
  const [message, setMessage] = useState(definition?.message ?? "");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setConditions(parsed.conditions);
    setMessage(definition?.message ?? "");
    setReason("");
    onDirtyChange(false);
  }, [definition, onDirtyChange, parsed.conditions]);

  const generatedWhen = useMemo(() => buildConditionGroup(conditions), [conditions]);
  const generatedDefinition = useMemo(() => {
    if (!definition) return null;
    return {
      ...definition,
      when: generatedWhen,
      message,
    };
  }, [definition, generatedWhen, message]);

  const markDirty = () => onDirtyChange(true);

  function updateCondition(id: string, patch: Partial<EditableCondition>) {
    setConditions((prev) =>
      prev.map((condition) => {
        if (condition.id !== id) return condition;
        const nextField = patch.field ?? condition.field;
        const fieldChanged = patch.field && patch.field !== condition.field;
        const nextOperator = fieldChanged
          ? defaultOperatorForField(nextField)
          : patch.operator ?? condition.operator;
        return {
          ...condition,
          ...patch,
          field: nextField,
          operator: nextOperator,
          rawValue:
            nextOperator === "IS_ZERO"
              ? ""
              : fieldChanged
                ? ""
                : patch.rawValue ?? condition.rawValue,
        };
      }),
    );
    markDirty();
  }

  async function submitDraft() {
    if (!definition || !parsed.supported) return;
    const validation = validateEditorState(conditions, message);
    if (validation) {
      toast.error(validation);
      return;
    }

    setSubmitting(true);
    try {
      await onCreateDraft({
        when: generatedWhen,
        message: message.trim(),
        reason: reason.trim() || undefined,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível criar o draft.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (rule.kind !== "ITEM_PREDICATE" || !definition) {
    return (
      <DisabledPanel title="Editor indisponível">
        Nesta etapa, a edição guiada está limitada a regras configuráveis do tipo
        ITEM_PREDICATE.
      </DisabledPanel>
    );
  }

  if (!parsed.supported) {
    return (
      <DisabledPanel title="Condição fora do editor simples">
        Esta regra possui agrupamento com OR ou estrutura aninhada. Ela continua
        segura para consulta, mas a edição visual desta primeira versão trabalha
        apenas com condições simples em AND.
      </DisabledPanel>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="space-y-4">
        <InfoCard title="Editor guiado ITEM_PREDICATE">
          <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
            Edite apenas campos whitelistados de C170. Não há SQL, regex, código
            livre ou JSON editável nesta tela.
          </div>

          <div className="space-y-3">
            {conditions.map((condition, index) => (
              <div
                key={condition.id}
                className="grid gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-700 lg:grid-cols-[190px_180px_1fr_auto]"
              >
                <SelectField
                  label={index === 0 ? "Campo" : "Campo"}
                  value={condition.field}
                  onChange={(value) =>
                    updateCondition(condition.id, {
                      field: value as ItemPredicateFieldPath,
                    })
                  }
                  options={FIELD_OPTIONS}
                  disabled={!canEdit || submitting}
                />
                <SelectField
                  label="Operador"
                  value={condition.operator}
                  onChange={(value) =>
                    updateCondition(condition.id, {
                      operator: value as ItemPredicateOperator,
                    })
                  }
                  options={operatorsForField(condition.field)}
                  disabled={!canEdit || submitting}
                />
                <DefaultInput
                  label={
                    condition.operator === "IN" || condition.operator === "NOT_IN"
                      ? "Valores (separados por vírgula)"
                      : "Valor"
                  }
                  value={condition.rawValue}
                  disabled={!canEdit || submitting || condition.operator === "IS_ZERO"}
                  placeholder={placeholderForCondition(condition)}
                  onChange={(event) =>
                    updateCondition(condition.id, { rawValue: event.target.value })
                  }
                />
                <div className="flex items-end">
                  <IconButton
                    title="Remover condição"
                    variant="danger"
                    disabled={!canEdit || submitting || conditions.length <= 1}
                    onClick={() => {
                      setConditions((prev) =>
                        prev.filter((item) => item.id !== condition.id),
                      );
                      markDirty();
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </div>
              </div>
            ))}

            <DefaultButton
              type="button"
              variant="secondary"
              disabled={!canEdit || submitting}
              onClick={() => {
                setConditions((prev) => [...prev, newEditableCondition()]);
                markDirty();
              }}
            >
              Adicionar condição
            </DefaultButton>
          </div>
        </InfoCard>

        <InfoCard title="Mensagem">
          <label className={fieldLabelClass}>Mensagem exibida no apontamento</label>
          <textarea
            className={`${fieldControlBaseClass} min-h-24`}
            value={message}
            disabled={!canEdit || submitting}
            onChange={(event) => {
              setMessage(event.target.value);
              markDirty();
            }}
          />
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Placeholders permitidos seguem a DSL limitada, por exemplo{" "}
            <span className="font-mono">{"{{C170.CST_ICMS}}"}</span>.
          </p>
        </InfoCard>

        <InfoCard title="Exceções">
          <DisabledPanel title="Planejado para a próxima etapa">
            A API ainda não edita nem executa exceções simples. Esta seção ficará
            habilitada quando o backend validar e aplicar exceções em shadow mode.
          </DisabledPanel>
        </InfoCard>
      </section>

      <aside className="space-y-4">
        <InfoCard title="Publicação">
          <div className="space-y-3">
            <InfoItem label="Severidade" value="ERROR (fixa nesta fase)" />
            <InfoItem label="Ativo" value={rule.active ? "Sim" : "Não"} />
            <label className={fieldLabelClass}>Motivo do draft</label>
            <textarea
              className={`${fieldControlBaseClass} min-h-20`}
              value={reason}
              disabled={!canEdit || submitting}
              placeholder="Ex.: ajuste de CST esperado para validação em shadow"
              onChange={(event) => setReason(event.target.value)}
            />
            <DefaultButton
              type="button"
              disabled={!canEdit || submitting}
              onClick={() => void submitDraft()}
              className="w-full"
            >
              {submitting ? "Criando draft..." : "Criar draft"}
            </DefaultButton>
          </div>
        </InfoCard>

        <InfoCard title="JSON resultante (somente leitura)">
          <ReadonlyJson value={generatedDefinition ?? {}} />
        </InfoCard>
      </aside>
    </div>
  );
}

function TestRunPanel({
  rule,
  versions,
  token,
  canRunTest,
}: {
  rule: SpedRuleDetail;
  versions: SpedRuleVersion[];
  token?: string | null;
  canRunTest: boolean;
}) {
  const runnableVersions = useMemo(
    () =>
      versions.filter(
        (version) => version.status === "DRAFT" || version.status === "PUBLISHED",
      ),
    [versions],
  );
  const defaultVersionId = useMemo(() => {
    const draft = runnableVersions.find((version) => version.status === "DRAFT");
    return String(draft?.id ?? rule.currentVersionId ?? runnableVersions[0]?.id ?? "");
  }, [runnableVersions, rule.currentVersionId]);

  const [arquivos, setArquivos] = useState<SpedArquivoAnalise[]>([]);
  const [loadingArquivos, setLoadingArquivos] = useState(false);
  const [selectedArquivoId, setSelectedArquivoId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState(defaultVersionId);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SpedRuleTestRunResponse | null>(null);

  useEffect(() => {
    setSelectedVersionId(defaultVersionId);
  }, [defaultVersionId]);

  useEffect(() => {
    let active = true;

    if (!canRunTest) {
      setArquivos([]);
      setSelectedArquivoId("");
      setLoadingArquivos(false);
      return () => {
        active = false;
      };
    }

    async function loadArquivos() {
      setLoadingArquivos(true);
      try {
        const response = await spedRulesApi.listArquivos(token);
        if (!active) return;
        setArquivos(response.items);
        setSelectedArquivoId((current) => current || String(response.items[0]?.id ?? ""));
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar arquivos SPED enviados.",
        );
      } finally {
        if (active) setLoadingArquivos(false);
      }
    }

    void loadArquivos();
    return () => {
      active = false;
    };
  }, [canRunTest, token]);

  async function runTest() {
    const arquivoAnaliseId = Number(selectedArquivoId);
    const versionId = Number(selectedVersionId);

    if (!arquivoAnaliseId) {
      toast.error("Selecione um arquivo SPED para executar o teste.");
      return;
    }

    if (!versionId) {
      toast.error("Selecione uma versão da regra para executar o teste.");
      return;
    }

    setRunning(true);
    setResult(null);
    try {
      const response = await spedRulesApi.testRun(
        rule.id,
        { arquivoAnaliseId, versionId },
        token,
      );
      setResult(response);
      toast.success("Teste da regra concluído. Nenhum resultado oficial foi alterado.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível executar o teste.",
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="space-y-4">
        <InfoCard title="Teste de regra em arquivo SPED">
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
            Dry-run executa a versão selecionada apenas para comparação. Ele grava
            um resumo em `SpedRuleTestRun` e não altera `AnalysisResult`, o arquivo
            SPED original nem o resultado oficial exibido ao usuário.
          </div>
          {!canRunTest ? (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100">
              Você precisa das permissões de edição de regras e consulta de relatório
              SPED para executar um dry-run.
            </div>
          ) : null}

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px_auto]">
            <SelectField
              label="Arquivo SPED enviado"
              value={selectedArquivoId}
              disabled={!canRunTest || running || loadingArquivos}
              onChange={(value) => setSelectedArquivoId(value)}
              options={[
                { value: "", label: loadingArquivos ? "Carregando..." : "Selecione" },
                ...arquivos.map((arquivo) => ({
                  value: String(arquivo.id),
                  label: `${arquivo.id} - ${arquivo.arquivoNome} - ${
                    arquivo.store?.storeName ?? "Loja não identificada"
                  }`,
                })),
              ]}
            />
            <SelectField
              label="Versão da regra"
              value={selectedVersionId}
              disabled={!canRunTest || running}
              onChange={(value) => setSelectedVersionId(value)}
              options={[
                { value: "", label: "Selecione" },
                ...runnableVersions.map((version) => ({
                  value: String(version.id),
                  label: `v${version.version} - ${version.status}`,
                })),
              ]}
            />
            <div className="flex items-end">
              <DefaultButton
                type="button"
                disabled={!canRunTest || running || loadingArquivos}
                onClick={() => void runTest()}
                className="w-full"
              >
                {running ? "Testando..." : "Testar regra"}
              </DefaultButton>
            </div>
          </div>
        </InfoCard>

        {result ? (
          <>
            <InfoCard title="Resumo do dry-run">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <InfoItem label="Status" value={result.status} />
                <InfoItem label="Duração" value={`${result.durationMs} ms`} />
                <InfoItem label="Fixo" value={result.fixedCount ?? "-"} />
                <InfoItem label="Configurável" value={result.configurableCount} />
                <InfoItem label="Diferença" value={result.difference ?? "-"} />
                <InfoItem label="Divergências" value={result.divergenceCount ?? "-"} />
                <InfoItem
                  label="Contagem"
                  value={formatMatchStatus(result.countMatches)}
                />
                <InfoItem
                  label="Conteúdo"
                  value={formatMatchStatus(result.contentMatches)}
                />
              </div>
              {result.fixedErrorMessage ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                  Comparação com a regra fixa indisponível: {result.fixedErrorMessage}
                </div>
              ) : null}
            </InfoCard>

            <IssueSampleTable
              title="Amostra de apontamentos configuráveis"
              rows={result.sample}
            />
            <IssueSampleTable
              title="Presentes no fixo e ausentes no configurável"
              rows={result.missingInConfigurableSample}
            />
            <IssueSampleTable
              title="Extras no configurável"
              rows={result.extraInConfigurableSample}
            />
          </>
        ) : null}
      </section>

      <aside className="space-y-4">
        <InfoCard title="Arquivo selecionado">
          {selectedArquivoId ? (
            <ArquivoSummary
              arquivo={arquivos.find((item) => String(item.id) === selectedArquivoId)}
            />
          ) : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Selecione um arquivo já enviado.
            </p>
          )}
        </InfoCard>

        <InfoCard title="Último resultado bruto">
          {result ? <ReadonlyJson value={result} /> : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Execute um teste para visualizar a resposta completa.
            </p>
          )}
        </InfoCard>
      </aside>
    </div>
  );
}

function VersionsPanel({
  rule,
  versions,
  canEdit,
  onPublish,
  onRollback,
}: {
  rule: SpedRuleDetail;
  versions: SpedRuleVersion[];
  canEdit: boolean;
  onPublish: (version?: SpedRuleVersion) => void;
  onRollback: (version?: SpedRuleVersion) => void;
}) {
  const columns = useMemo<Column<SpedRuleVersion>[]>(
    () => [
      {
        key: "version",
        header: "Versão",
        width: 90,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.version,
        cell: (row) => row.version,
      },
      {
        key: "status",
        header: "Status",
        width: 130,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.status,
        cell: (row) => <StatusTag value={row.status} />,
      },
      {
        key: "createdAt",
        header: "Criada em",
        width: 180,
        sortable: true,
        sortAccessor: (row) => row.createdAt,
        cell: (row) => formatDateTime(row.createdAt),
      },
      {
        key: "publishedAt",
        header: "Publicada em",
        width: 180,
        sortable: true,
        sortAccessor: (row) => row.publishedAt ?? "",
        cell: (row) => formatDateTime(row.publishedAt),
      },
      {
        key: "users",
        header: "Usuários",
        width: 150,
        cell: (row) => (
          <div className="text-xs">
            <div>Criou: {row.createdByUserId ?? "-"}</div>
            <div>Aprovou: {row.approvedByUserId ?? "-"}</div>
          </div>
        ),
      },
      {
        key: "checksum",
        header: "Checksum",
        width: 280,
        overflow: "wrap",
        cell: (row) => <span className="font-mono text-xs">{row.checksum}</span>,
      },
      {
        key: "actions",
        header: "Ações",
        width: 180,
        align: "center",
        cell: (row) => (
          <div className="flex justify-center gap-1">
            <IconButton
              title="Publicar esta versão"
              variant="green"
              disabled={!canEdit || row.status !== "DRAFT"}
              onClick={() => onPublish(row)}
            >
              <PublishedWithChangesIcon fontSize="small" />
            </IconButton>
            <IconButton
              title="Rollback para esta versão"
              variant="danger"
              disabled={
                !canEdit ||
                row.status !== "PUBLISHED" ||
                row.id === rule.currentVersionId
              }
              onClick={() => onRollback(row)}
            >
              <RestoreIcon fontSize="small" />
            </IconButton>
          </div>
        ),
      },
    ],
    [canEdit, onPublish, onRollback, rule.currentVersionId],
  );

  return (
    <InfoCard title="Histórico de versões">
      <SimpleTable<SpedRuleVersion>
        columns={columns}
        data={versions}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhuma versão encontrada."
        wrapperClassName="max-h-[60vh] overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
        tableClassName="w-full min-w-[1180px] text-sm"
        stickyHeader
      />
    </InfoCard>
  );
}

function AuditPanel({ audit }: { audit: SpedRuleAuditLog[] }) {
  return (
    <InfoCard title="Auditoria">
      <SimpleTable<SpedRuleAuditLog>
        columns={auditColumns}
        data={audit}
        getRowKey={(row) => row.id}
        emptyMessage="Nenhum registro de auditoria encontrado."
        wrapperClassName="max-h-[60vh] overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
        tableClassName="w-full min-w-[1120px] text-sm"
        stickyHeader
      />
    </InfoCard>
  );
}

function IssueSampleTable({
  title,
  rows,
}: {
  title: string;
  rows: Array<Record<string, unknown>>;
}) {
  const columns = useMemo<Column<Record<string, unknown>>[]>(() => {
    const keys = Array.from(
      new Set(rows.flatMap((row) => Object.keys(row))),
    ).slice(0, 12);

    return keys.map((key) => ({
      key,
      header: key,
      width: 150,
      minWidth: 110,
      resizable: true,
      overflow: "wrap",
      cell: (row) => formatIssueCell(row[key]),
    }));
  }, [rows]);

  return (
    <InfoCard title={title}>
      <SimpleTable<Record<string, unknown>>
        columns={columns}
        data={rows}
        getRowKey={(_row, index) => index}
        emptyMessage="Sem linhas nesta amostra."
        wrapperClassName="max-h-80 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
        tableClassName="w-full min-w-[900px] text-sm"
        stickyHeader
      />
    </InfoCard>
  );
}

function ArquivoSummary({ arquivo }: { arquivo?: SpedArquivoAnalise }) {
  if (!arquivo) {
    return (
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        Arquivo não encontrado na lista carregada.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <InfoItem label="ID" value={arquivo.id} />
      <InfoItem label="Arquivo" value={arquivo.arquivoNome} />
      <InfoItem label="Loja" value={arquivo.store?.storeName ?? "-"} />
      <InfoItem label="Status" value={arquivo.statusAnalise?.descricao ?? "-"} />
      <InfoItem label="Importação" value={formatDateTime(arquivo.dataImportacao)} />
      <InfoItem label="Referência" value={formatDateTime(arquivo.mesRef)} />
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className={fieldLabelClass}>{label}</label>
      <select
        className={`${fieldControlBaseClass} cursor-pointer`}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "border-pilar-green bg-pilar-green text-white"
          : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function InfoCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-neutral-200 bg-white/90 p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/30">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-300">
        {title}
      </h3>
      {children}
    </section>
  );
}

function InfoItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </div>
      <div className="mt-1 text-sm text-neutral-800 dark:text-neutral-100">{value}</div>
    </div>
  );
}

function DisabledPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800/40 dark:text-neutral-300">
      <p className="font-semibold text-neutral-800 dark:text-neutral-100">{title}</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}

function ReadonlyJson({ value }: { value: unknown }) {
  return (
    <pre className="max-h-96 overflow-auto rounded-xl bg-neutral-950 p-3 text-xs leading-relaxed text-emerald-100">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function ConditionSummary({ group }: { group: ItemPredicateConditionGroup }) {
  const operator = group.all ? "AND" : "OR";
  const nodes = group.all ?? group.any ?? EMPTY_ARRAY;

  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
        Lógica: {operator}
      </div>
      {nodes.map((node, index) =>
        isCondition(node) ? (
          <div
            key={`${node.field}-${node.operator}-${index}`}
            className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800/50"
          >
            {conditionToText(node)}
          </div>
        ) : (
          <div
            key={`group-${index}`}
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
          >
            Grupo aninhado
          </div>
        ),
      )}
    </div>
  );
}

const executionColumns: Column<SpedRuleDetail["recentShadowExecutions"][number]>[] = [
  {
    key: "startedAt",
    header: "Início",
    width: 170,
    cell: (row) => formatDateTime(row.startedAt),
  },
  {
    key: "status",
    header: "Status",
    width: 120,
    cell: (row) => (
      <Tag className={tagClassName(row.status === "SUCCESS" ? "success" : "danger")}>
        {row.status}
      </Tag>
    ),
  },
  {
    key: "issueCount",
    header: "Apontamentos",
    width: 120,
    align: "right",
    cell: (row) => row.issueCount ?? "-",
  },
  {
    key: "durationMs",
    header: "Duração",
    width: 120,
    align: "right",
    cell: (row) => (row.durationMs == null ? "-" : `${row.durationMs} ms`),
  },
  {
    key: "summary",
    header: "Resumo",
    width: 260,
    overflow: "wrap",
    cell: (row) => summarizeShadow(row.summary),
  },
];

const auditColumns: Column<SpedRuleAuditLog>[] = [
  {
    key: "createdAt",
    header: "Data",
    width: 180,
    cell: (row) => formatDateTime(row.createdAt),
  },
  {
    key: "action",
    header: "Ação",
    width: 160,
    cell: (row) => <Tag className={tagClassName("info")}>{row.action}</Tag>,
  },
  {
    key: "ruleVersionId",
    header: "Versão",
    width: 90,
    align: "center",
    cell: (row) => row.ruleVersionId ?? "-",
  },
  {
    key: "user",
    header: "Usuário",
    width: 220,
    cell: (row) => row.user?.name ?? row.userId ?? "-",
  },
  {
    key: "reason",
    header: "Motivo",
    width: 280,
    overflow: "wrap",
    cell: (row) => row.reason ?? "-",
  },
  {
    key: "after",
    header: "Depois",
    width: 260,
    overflow: "wrap",
    cell: (row) => JSON.stringify(row.after ?? {}),
    expandOnDblClick: true,
  },
];

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function exportCell(row: SpedRuleListItem, key: string) {
  switch (key) {
    case "source":
      return sourceLabel(row.source);
    case "kind":
      return ruleKindLabel(row.kind);
    case "active":
      return row.active ? "Sim" : "Não";
    case "shadowMode":
      return row.shadowMode ? (row.shadowModeActive ? "Rodando" : "Pausado") : "Não";
    case "operationalMode":
      return operationalModeLabel(row.operationalMode);
    case "signals":
      return [
        row.hasRecentDivergence ? "Divergência" : "",
        row.hasRecentShadowFailure ? "Falha" : "",
      ]
        .filter(Boolean)
        .join(", ") || "OK";
    case "publishedAt":
      return formatDateTime(row.publishedAt);
    case "status":
      return row.currentVersionStatus ?? "";
    case "actions":
      return "";
    default:
      return String((row as Record<string, unknown>)[key] ?? "");
  }
}

function getItemPredicateDefinition(
  value: SpedRuleVersion["definition"] | undefined,
): ItemPredicateDefinition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    record.kind === "ITEM_PREDICATE" &&
    record.root === "C170" &&
    record.dslVersion === 1 &&
    typeof record.message === "string"
  ) {
    return record as ItemPredicateDefinition;
  }
  return null;
}

function parseEditableConditions(definition: ItemPredicateDefinition | null) {
  if (!definition) return { supported: false, conditions: [] as EditableCondition[] };
  const nodes = definition.when.all;
  if (!nodes || !nodes.length || !nodes.every(isCondition)) {
    return { supported: false, conditions: [] as EditableCondition[] };
  }

  return {
    supported: true,
    conditions: nodes.map(conditionToEditable),
  };
}

function isCondition(value: unknown): value is ItemPredicateCondition {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "field" in value &&
    "operator" in value
  );
}

function conditionToEditable(condition: ItemPredicateCondition): EditableCondition {
  return {
    id: makeConditionId(),
    field: condition.field,
    operator: condition.operator,
    rawValue:
      condition.operator === "IS_ZERO"
        ? ""
        : Array.isArray(condition.values)
          ? condition.values.join(", ")
          : String(condition.value ?? ""),
  };
}

function buildConditionGroup(conditions: EditableCondition[]): ItemPredicateConditionGroup {
  return {
    all: conditions.map((condition) => {
      if (condition.operator === "IS_ZERO") {
        return {
          field: condition.field,
          operator: condition.operator,
        };
      }

      if (condition.operator === "IN" || condition.operator === "NOT_IN") {
        return {
          field: condition.field,
          operator: condition.operator,
          values: valuesFromRaw(condition),
        };
      }

      return {
        field: condition.field,
        operator: condition.operator,
        value: valueFromRaw(condition),
      };
    }),
  };
}

function buildDefaultItemPredicateResultDefinition(message: string) {
  return {
    fields: [
      { name: "chave", description: "Chave da nota", order: 1, dataType: "string" },
      { name: "numDoc", description: "Número documento", order: 2, dataType: "string" },
      { name: "codItem", description: "Código item", order: 3, dataType: "string" },
      { name: "descrItem", description: "Descrição item", order: 4, dataType: "string" },
      { name: "cfop", description: "CFOP", order: 5, dataType: "string" },
      { name: "cstICMS", description: "CST ICMS", order: 6, dataType: "string" },
      { name: "erro", description: "Erro", order: 7, dataType: "string" },
    ],
    issueFields: [
      { name: "chave", source: "NOTE.CHAVE" },
      { name: "numDoc", source: "C100.NUM_DOC" },
      { name: "codItem", source: "C170.COD_ITEM" },
      { name: "descrItem", source: "0200.DESCR_ITEM" },
      { name: "cfop", source: "C170.CFOP" },
      { name: "cstICMS", source: "C170.CST_ICMS" },
      { name: "erro", template: message },
    ],
  };
}

function valuesFromRaw(condition: EditableCondition) {
  const values = condition.rawValue
    .split(/[,;\n]/g)
    .map((item) => item.trim())
    .filter(Boolean);

  if (condition.field === "C170.VL_ICMS") {
    return values.map((value) => Number(value.replace(",", ".")));
  }

  return values;
}

function valueFromRaw(condition: EditableCondition) {
  if (condition.field === "C170.VL_ICMS") {
    return Number(condition.rawValue.replace(",", "."));
  }

  return condition.rawValue.trim();
}

function validateEditorState(conditions: EditableCondition[], message: string) {
  if (!message.trim()) return "Informe a mensagem da regra.";
  if (!conditions.length) return "Informe ao menos uma condição.";

  for (const condition of conditions) {
    if (condition.operator === "IS_ZERO") continue;

    if (condition.operator === "IN" || condition.operator === "NOT_IN") {
      const values = valuesFromRaw(condition);
      if (!values.length) return "Informe ao menos um valor nas condições IN/NOT_IN.";
      if (
        condition.field === "C170.VL_ICMS" &&
        values.some((value) => typeof value !== "number" || !Number.isFinite(value))
      ) {
        return "Valores numéricos devem ser números válidos.";
      }
      continue;
    }

    const value = valueFromRaw(condition);
    if (condition.field === "C170.VL_ICMS") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return "Informe um valor numérico válido.";
      }
    } else if (!String(value).trim()) {
      return "Informe o valor da condição.";
    }
  }

  return null;
}

function newEditableCondition(): EditableCondition {
  return {
    id: makeConditionId(),
    field: "C170.CFOP",
    operator: "EQ",
    rawValue: "",
  };
}

function makeConditionId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function defaultOperatorForField(field: ItemPredicateFieldPath): ItemPredicateOperator {
  return field === "C170.VL_ICMS" ? "GT" : "EQ";
}

function operatorsForField(field: ItemPredicateFieldPath) {
  return field === "C170.VL_ICMS" ? NUMBER_OPERATORS : STRING_OPERATORS;
}

function placeholderForCondition(condition: EditableCondition) {
  if (condition.operator === "IS_ZERO") return "Sem valor";
  if (condition.field === "C170.COD_ITEM") return "ITEM001";
  if (condition.field === "C170.COD_NAT") return "1101";
  if (condition.field === "C170.CFOP") return "1406 ou 1406, 1407";
  if (condition.field === "C170.CST_ICMS") return "060 ou 000, 020";
  return "0";
}

function conditionToText(condition: ItemPredicateCondition) {
  const value =
    condition.operator === "IS_ZERO"
      ? ""
      : Array.isArray(condition.values)
        ? condition.values.join(", ")
        : String(condition.value ?? "");
  return `${fieldLabel(condition.field)} ${operatorLabel(condition.operator)} ${value}`.trim();
}

function fieldLabel(field: ItemPredicateFieldPath) {
  return FIELD_OPTIONS.find((option) => option.value === field)?.label ?? field;
}

function operatorLabel(operator: ItemPredicateOperator) {
  return (
    [...STRING_OPERATORS, ...NUMBER_OPERATORS].find(
      (option) => option.value === operator,
    )?.label ?? operator
  );
}

function summarizeShadow(summary: Record<string, unknown> | null) {
  if (!summary) return "-";
  const fixed = summary.fixedIssueCount;
  const configurable = summary.configurableIssueCount;
  const countMatches = summary.countMatches;
  const contentMatches = summary.contentMatches;
  return `fixo=${fixed ?? "-"} configurável=${configurable ?? "-"} contagem=${
    countMatches === null || countMatches === undefined
      ? "-"
      : countMatches
        ? "OK"
        : "diverge"
  } conteúdo=${
    contentMatches === null || contentMatches === undefined
      ? "-"
      : contentMatches
        ? "OK"
        : "diverge"
  }`;
}
