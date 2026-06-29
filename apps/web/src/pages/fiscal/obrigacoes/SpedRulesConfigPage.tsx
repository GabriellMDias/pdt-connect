import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import AddIcon from "@mui/icons-material/Add";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditNoteIcon from "@mui/icons-material/EditNote";
import PublishedWithChangesIcon from "@mui/icons-material/PublishedWithChanges";
import RestoreIcon from "@mui/icons-material/Restore";
import SearchIcon from "@mui/icons-material/Search";
import TableRowsIcon from "@mui/icons-material/TableRows";
import ToggleOffIcon from "@mui/icons-material/ToggleOff";
import ToggleOnIcon from "@mui/icons-material/ToggleOn";
import { toast } from "react-toastify";

import Layout from "../../../components/Layout";
import ConfirmModal from "../../../components/modals/ConfirmModal";
import ContentLoader from "../../../components/loading/ContentLoader";
import { EmptyState, IconButton } from "../../../components/crud/primitives";
import DefaultButton from "../../../components/inputs/DefaultButton";
import DefaultInput from "../../../components/inputs/DefaultInput";
import {
  fieldControlBaseClass,
  fieldLabelClass,
} from "../../../components/inputs/styles";
import SimpleTable, {
  type Column,
  type SortState,
} from "../../../components/table/SimpleTable";
import ExportButtons from "../../../components/table/ExportButtons";
import PaginationBar from "../../../components/table/PaginationBar";
import Tag from "../../../components/Tag";
import { useAuth } from "../../../hooks/useAuth";
import {
  hasPermission,
  type PermissionBag,
} from "../../../services/permission";
import { exportToPDF, exportToXLSX } from "../../../services/tableExport";
import {
  spedRulesApi,
  type EditablePredicateFieldPath,
  type ItemPredicateCondition,
  type ItemPredicateConditionGroup,
  type ItemPredicateDefinition,
  type ItemPredicateOperator,
  type LookupPredicateDefinition,
  type CreateSpedRulePayload,
  type SpedAnalysisGroup,
  type SpedArquivoAnalise,
  type SpedFieldCatalogItem,
  type SpedRuleAuditLog,
  type SpedRuleDetail,
  type SpedRuleException,
  type SpedRuleExceptionOperator,
  type SpedRuleKind,
  type SpedRuleListItem,
  type SpedRuleOperationalMode,
  type SpedRuleTestRunResponse,
  type SpedRuleVersion,
} from "./spedRulesApi";

const EDIT_PERMISSION = "sped:editarRegras";
const REPORT_PERMISSION = "sped:consultarRelatorioSPED";
const RULE_KIND_OPTIONS = [
  "ITEM_PREDICATE",
  "LOOKUP_PREDICATE",
  "AGGREGATE_RECONCILIATION",
  "REPORT_PROJECTION",
  "FIXED_CODE",
];

type FormTab =
  | "details"
  | "edit"
  | "exceptions"
  | "test"
  | "versions"
  | "history";
type PageMode = "table" | "form";
type FormMode = "create" | "edit";

type ConfirmAction = {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  refreshDetailAfter?: boolean;
  run: () => Promise<void>;
};

type PendingEditorNavigation =
  | { kind: "close" }
  | { kind: "tab"; tab: FormTab };

type EditableCondition = {
  id: string;
  field: EditablePredicateFieldPath;
  operator: ItemPredicateOperator;
  rawValue: string;
};

type EditableException = {
  id?: number;
  name: string;
  description: string;
  field: EditablePredicateFieldPath;
  operator: SpedRuleExceptionOperator;
  rawValue: string;
  active: boolean;
  order: string;
};

type RuleFilters = {
  query: string;
  group: string;
  active: "ALL" | "ACTIVE" | "INACTIVE";
  kind: string;
};

const FIELD_OPTIONS: Array<{ value: EditablePredicateFieldPath; label: string }> = [
  { value: "C170.COD_ITEM", label: "Código item" },
  { value: "C170.COD_NAT", label: "Código natureza" },
  { value: "C170.CFOP", label: "CFOP" },
  { value: "C170.CST_ICMS", label: "CST ICMS" },
  { value: "C170.VL_ICMS", label: "Valor ICMS" },
];

const LOOKUP_FIELD_OPTIONS: Array<{
  value: EditablePredicateFieldPath;
  label: string;
}> = [
  { value: "0200.COD_ITEM", label: "Codigo item 0200" },
  { value: "0200.TIPO_ITEM", label: "Tipo item" },
  { value: "0200.DESCR_ITEM", label: "Descricao item" },
  { value: "0400.DESCR_NAT", label: "Descricao natureza" },
];

const ALL_EXCEPTION_FIELD_OPTIONS = [
  ...FIELD_OPTIONS,
  ...LOOKUP_FIELD_OPTIONS,
];

const STRING_OPERATORS: Array<{ value: ItemPredicateOperator; label: string }> =
  [
    { value: "EQ", label: "igual a" },
    { value: "NEQ", label: "diferente de" },
    { value: "IN", label: "está em" },
    { value: "NOT_IN", label: "não está em" },
  ];

const NUMBER_OPERATORS: Array<{ value: ItemPredicateOperator; label: string }> =
  [
    { value: "EQ", label: "igual a" },
    { value: "NEQ", label: "diferente de" },
    { value: "GT", label: "maior que" },
    { value: "GTE", label: "maior ou igual a" },
    { value: "LT", label: "menor que" },
    { value: "LTE", label: "menor ou igual a" },
    { value: "IS_ZERO", label: "é zero" },
  ];

const EXCEPTION_STRING_OPERATORS: Array<{
  value: SpedRuleExceptionOperator;
  label: string;
}> = [
  { value: "EQ", label: "igual a" },
  { value: "NEQ", label: "diferente de" },
  { value: "IN", label: "esta em" },
  { value: "NOT_IN", label: "nao esta em" },
  { value: "IS_EMPTY", label: "esta vazio" },
  { value: "IS_NOT_EMPTY", label: "nao esta vazio" },
  { value: "STARTS_WITH", label: "comeca com" },
  { value: "CONTAINS", label: "contem" },
];

const EXCEPTION_NUMBER_OPERATORS: Array<{
  value: SpedRuleExceptionOperator;
  label: string;
}> = [
  { value: "EQ", label: "igual a" },
  { value: "NEQ", label: "diferente de" },
  { value: "IN", label: "esta em" },
  { value: "NOT_IN", label: "nao esta em" },
  { value: "IS_EMPTY", label: "esta vazio" },
  { value: "IS_NOT_EMPTY", label: "nao esta vazio" },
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
  if (typeof value === "string" || typeof value === "number")
    return String(value);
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
    <Tag className={tagClassName(versionStatusTone(value))}>{value ?? "-"}</Tag>
  );
}

export default function SpedRulesConfigPage() {
  const { token, permissions, userId } = useAuth();
  const perms = useMemo(
    () => (permissions ?? []) as PermissionBag,
    [permissions],
  );
  const isAdmin = userId === 0;
  const canEdit = isAdmin || hasPermission(perms, EDIT_PERMISSION);
  const canRunTest =
    canEdit && (isAdmin || hasPermission(perms, REPORT_PERMISSION));

  const [rules, setRules] = useState<SpedRuleListItem[]>([]);
  const [analysisGroups, setAnalysisGroups] = useState<SpedAnalysisGroup[]>([]);
  const [fieldCatalog, setFieldCatalog] = useState<SpedFieldCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [hasConsulted, setHasConsulted] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE"
  >("ALL");
  const [kindFilter, setKindFilter] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<RuleFilters>({
    query: "",
    group: "",
    active: "ALL",
    kind: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortState, setSortState] = useState<SortState | null>({
    key: "name",
    direction: "asc",
  });
  const [pageMode, setPageMode] = useState<PageMode>("table");
  const [formMode, setFormMode] = useState<FormMode>("edit");
  const [selectedRuleId, setSelectedRuleId] = useState<number | null>(null);

  const [detail, setDetail] = useState<SpedRuleDetail | null>(null);
  const [versions, setVersions] = useState<SpedRuleVersion[]>([]);
  const [audit, setAudit] = useState<SpedRuleAuditLog[]>([]);
  const [formTab, setFormTab] = useState<FormTab>("details");
  const [detailLoading, setDetailLoading] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null,
  );
  const [pendingEditorNavigation, setPendingEditorNavigation] =
    useState<PendingEditorNavigation | null>(null);

  const currentFilters = useMemo<RuleFilters>(
    () => ({
      query,
      group: groupFilter,
      active: activeFilter,
      kind: kindFilter,
    }),
    [activeFilter, groupFilter, kindFilter, query],
  );

  const loadMetadata = useCallback(async () => {
    setMetadataLoading(true);
    try {
      const [nextGroups, nextFieldCatalog] = await Promise.all([
        spedRulesApi.listGroups(token),
        spedRulesApi.fieldCatalog(token),
      ]);
      setAnalysisGroups(nextGroups);
      setFieldCatalog(nextFieldCatalog);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os metadados SPED.",
      );
    } finally {
      setMetadataLoading(false);
    }
  }, [token]);

  const loadRules = useCallback(
    async (filters: RuleFilters) => {
      setLoading(true);
      try {
        const nextRules = await spedRulesApi.list(token);
        setRules(nextRules);
        setAppliedFilters(filters);
        setHasConsulted(true);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar as regras SPED.",
        );
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  function consultRules() {
    setPage(1);
    setSelectedRuleId(null);
    void loadRules(currentFilters);
  }

  const refreshConsultedRules = useCallback(async () => {
    if (!hasConsulted) return;
    await loadRules(appliedFilters);
  }, [appliedFilters, hasConsulted, loadRules]);

  const groups = useMemo(
    () =>
      analysisGroups
        .map((group) => group.name)
        .sort((a, b) => a.localeCompare(b)),
    [analysisGroups],
  );

  const kinds = useMemo(
    () =>
      Array.from(
        new Set([
          ...RULE_KIND_OPTIONS,
          ...rules.map((rule) => rule.kind).filter(Boolean),
        ]),
      ).sort(),
    [rules],
  );

  const filteredRules = useMemo(() => {
    if (!hasConsulted) return [];

    const normalizedQuery = normalizeSearch(appliedFilters.query);
    return rules.filter((rule) => {
      const matchesQuery =
        !normalizedQuery ||
        normalizeSearch(
          `${rule.code} ${rule.name} ${rule.description ?? ""}`,
        ).includes(normalizedQuery);
      const matchesGroup =
        !appliedFilters.group || rule.group === appliedFilters.group;
      const matchesKind =
        !appliedFilters.kind || rule.kind === appliedFilters.kind;
      const matchesActive =
        appliedFilters.active === "ALL" ||
        (appliedFilters.active === "ACTIVE" ? rule.active : !rule.active);

      return matchesQuery && matchesGroup && matchesKind && matchesActive;
    });
  }, [appliedFilters, hasConsulted, rules]);

  const selectedRule = useMemo(
    () => filteredRules.find((rule) => rule.id === selectedRuleId) ?? null,
    [filteredRules, selectedRuleId],
  );

  useEffect(() => {
    if (pageMode !== "table" || selectedRuleId === null) return;
    if (!filteredRules.some((rule) => rule.id === selectedRuleId)) {
      setSelectedRuleId(null);
    }
  }, [filteredRules, pageMode, selectedRuleId]);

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
    async (rule: SpedRuleListItem, tab: FormTab) => {
      setPageMode("form");
      setFormMode("edit");
      setSelectedRuleId(rule.id);
      setFormTab(tab);
      setEditorDirty(false);
      setDetail({
        ...rule,
        createdByUserId: null,
        createdAt: "",
        updatedAt: rule.updatedAt,
        currentVersionDetail: null,
        versions: [],
        recentShadowExecutions: [],
      });
      await refreshDetail(rule.id);
    },
    [refreshDetail],
  );

  function openSelectedRule() {
    if (!selectedRule) {
      toast.info("Selecione uma análise para abrir no modo formulário.");
      return;
    }

    void openRule(selectedRule, "details");
  }

  function openCreateRule() {
    if (!canEdit) return;
    setFormMode("create");
    setPageMode("form");
    setDetail(null);
    setVersions([]);
    setAudit([]);
    setEditorDirty(false);
    setFormTab("details");
  }

  function tryReturnToTable() {
    if (editorDirty) {
      setPendingEditorNavigation({ kind: "close" });
      return;
    }

    returnToTable();
  }

  function returnToTable() {
    setDetail(null);
    setVersions([]);
    setAudit([]);
    setEditorDirty(false);
    setPageMode("table");
    setFormMode("edit");
  }

  function tryChangeFormTab(nextTab: FormTab) {
    if (editorDirty && nextTab !== "edit") {
      setPendingEditorNavigation({ kind: "tab", tab: nextTab });
      return;
    }

    setFormTab(nextTab);
  }

  function confirmEditorNavigation() {
    if (!pendingEditorNavigation) return;

    const navigation = pendingEditorNavigation;
    setPendingEditorNavigation(null);
    setEditorDirty(false);

    if (navigation.kind === "close") {
      returnToTable();
      return;
    }

    setFormTab(navigation.tab);
  }

  async function runConfirmedAction() {
    if (!confirmAction || busyAction) return;

    setBusyAction(confirmAction.title);
    try {
      await confirmAction.run();
      setConfirmAction(null);
      await refreshConsultedRules();
      if (detail && confirmAction.refreshDetailAfter !== false) {
        await refreshDetail(detail.id);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "A ação não pôde ser concluída.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  const confirmPublish = useCallback(
    (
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
          "Publicar não torna a regra oficial automaticamente. Para aparecer em novos relatórios, ela também precisa estar ativa e no modo Configurável oficial.",
        confirmLabel: "Publicar",
        run: async () => {
          await spedRulesApi.publish(
            rule.id,
            versionId,
            "Publicado pela tela administrativa",
            token,
          );
          toast.success(
            "Versão publicada. Confira o modo operacional antes do próximo upload.",
          );
        },
      });
    },
    [token],
  );

  const confirmRollback = useCallback(
    (
      rule: Pick<SpedRuleListItem, "id" | "code">,
      versionId?: number,
      versionNumber?: number,
    ) => {
      setConfirmAction({
        title: "Executar rollback",
        message: `Deseja apontar a regra ${rule.code} para ${
          versionNumber
            ? `a versão ${versionNumber}`
            : "a versão publicada anterior"
        }?\n\nO histórico será preservado e as análises oficiais fixas não serão alteradas.`,
        confirmLabel: "Rollback",
        tone: "danger",
        run: async () => {
          await spedRulesApi.rollback(
            rule.id,
            versionId,
            "Rollback pela tela administrativa",
            token,
          );
          toast.success("Rollback registrado.");
        },
      });
    },
    [token],
  );

  const confirmToggleActive = useCallback(
    (rule: SpedRuleListItem) => {
      const nextActive = !rule.active;
      setConfirmAction({
        title: nextActive ? "Ativar regra" : "Desativar regra",
        message:
          `${nextActive ? "Ativar" : "Desativar"} a regra configurável ${rule.code}?\n\n` +
          (nextActive
            ? "Ativar coloca a regra em shadow mode. Ela ainda não aparecerá no relatório oficial."
            : "A regra configurável deixará de executar; a regra fixa equivalente, quando existir, permanece disponível."),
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
    },
    [token],
  );

  const confirmChangeMode = useCallback(
    (
      rule: Pick<
        SpedRuleListItem,
        "id" | "code" | "operationalMode" | "currentVersionStatus"
      >,
      mode: SpedRuleOperationalMode,
    ) => {
      if (rule.operationalMode === mode) return;

      const isOfficial = mode === "CONFIGURABLE_OFFICIAL";
      setConfirmAction({
        title: isOfficial ? "Tornar regra oficial" : "Alterar modo da regra",
        message:
          `Alterar a regra ${rule.code} de ${operationalModeLabel(rule.operationalMode)} para ${operationalModeLabel(mode)}?\n\n` +
          (isOfficial
            ? "A API exige versão publicada e shadow/dry-run recente com sucesso. Regras com equivalente fixa também precisam estar sem divergências. Depois desta mudança, a regra aparecerá nos novos relatórios; se houver equivalente fixa, ela continuará disponível como fallback."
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
    },
    [token],
  );

  const createRule = useCallback(
    async (payload: CreateSpedRulePayload) => {
      const created = await spedRulesApi.create(payload, token);
      toast.success(
        payload.publish
          ? "Análise criada em shadow mode. Execute um dry-run/upload e depois altere para Configurável oficial para aparecer no relatório."
          : "Análise criada como draft inativo. Publique e defina o modo antes de executar.",
      );
      await loadRules(currentFilters);
      await openRule(created, payload.publish ? "details" : "versions");
    },
    [currentFilters, loadRules, openRule, token],
  );

  const updateRuleMetadata = useCallback(
    async (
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
      await refreshConsultedRules();
      await refreshDetail(rule.id);
    },
    [refreshConsultedRules, refreshDetail, token],
  );

  const updateRuleGroup = useCallback(
    async (rule: SpedRuleDetail, groupId: number | null) => {
      await spedRulesApi.updateRuleGroup(
        rule.id,
        groupId,
        "Grupo alterado pela tela administrativa",
        token,
      );
      toast.success("Grupo da análise atualizado.");
      await refreshConsultedRules();
      await refreshDetail(rule.id);
    },
    [refreshConsultedRules, refreshDetail, token],
  );

  const confirmDeleteRule = useCallback(
    (rule: Pick<SpedRuleListItem, "id" | "code">) => {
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
          toast.success(
            result.archived ? "Análise arquivada." : "Análise excluída.",
          );
          if (selectedRuleId === rule.id) {
            setSelectedRuleId(null);
          }
          if (detail?.id === rule.id) {
            setDetail(null);
            setVersions([]);
            setAudit([]);
            setPageMode("table");
            setFormMode("edit");
          }
        },
      });
    },
    [detail?.id, selectedRuleId, token],
  );

  const columns: Column<SpedRuleListItem>[] = useMemo(
    () => [
      {
        key: "code",
        header: "Código",
        width: 180,
        minWidth: 140,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => row.code,
        cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
      },
      {
        key: "name",
        header: "Nome",
        width: 360,
        minWidth: 240,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => row.name,
        cell: (row) => (
          <span className="font-semibold text-neutral-800 dark:text-neutral-100">
            {row.name}
          </span>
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
        width: 190,
        minWidth: 140,
        resizable: true,
        sortable: true,
        sortAccessor: (row) => ruleKindLabel(row.kind),
        cell: (row) => (
          <Tag className={tagClassName("info")}>{ruleKindLabel(row.kind)}</Tag>
        ),
      },
      {
        key: "source",
        header: "Origem",
        width: 135,
        align: "center",
        sortable: true,
        sortAccessor: (row) => sourceLabel(row.source),
        cell: (row) => (
          <Tag
            className={tagClassName(
              row.source === "CONFIGURABLE" ? "purple" : "neutral",
            )}
          >
            {sourceLabel(row.source)}
          </Tag>
        ),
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
        key: "operationalMode",
        header: "Modo",
        width: 190,
        align: "center",
        sortable: true,
        sortAccessor: (row) => operationalModeLabel(row.operationalMode),
        cell: (row) => (
          <Tag
            className={tagClassName(operationalModeTone(row.operationalMode))}
          >
            {operationalModeLabel(row.operationalMode)}
          </Tag>
        ),
      },
      {
        key: "currentVersion",
        header: "Versão",
        width: 145,
        align: "center",
        sortable: true,
        sortAccessor: (row) => row.currentVersion ?? 0,
        cell: (row) => (
          <div className="flex items-center justify-center gap-2">
            <span>{row.currentVersion ?? "-"}</span>
            <StatusTag value={row.currentVersionStatus} />
          </div>
        ),
      },
      {
        key: "updatedAt",
        header: "Atualizado em",
        width: 165,
        sortable: true,
        sortAccessor: (row) => row.updatedAt,
        cell: (row) => formatDateTime(row.updatedAt),
      },
    ],
    [],
  );

  const sortedRules = useMemo(
    () => sortRuleRows(filteredRules, columns, sortState),
    [columns, filteredRules, sortState],
  );
  const pagedRules = useMemo(() => {
    if (pageSize === 0) return sortedRules;
    const start = (page - 1) * pageSize;
    return sortedRules.slice(start, start + pageSize);
  }, [page, pageSize, sortedRules]);
  const selectedRuleIndex = useMemo(
    () => sortedRules.findIndex((rule) => rule.id === selectedRuleId),
    [selectedRuleId, sortedRules],
  );
  const canMovePrevious = selectedRuleIndex > 0;
  const canMoveNext =
    selectedRuleIndex >= 0 && selectedRuleIndex < sortedRules.length - 1;
  const exportDisabled = !hasConsulted || loading || sortedRules.length === 0;

  useEffect(() => {
    setPage(1);
  }, [appliedFilters, pageSize, sortState]);

  useEffect(() => {
    const totalPages =
      pageSize === 0
        ? 1
        : Math.max(1, Math.ceil(sortedRules.length / pageSize));
    if (page > totalPages) setPage(totalPages);
  }, [page, pageSize, sortedRules.length]);

  useEffect(() => {
    if (pageMode !== "table" || selectedRuleId === null) return;
    if (!sortedRules.some((rule) => rule.id === selectedRuleId)) {
      setSelectedRuleId(null);
      return;
    }
    if (
      pageSize !== 0 &&
      !pagedRules.some((rule) => rule.id === selectedRuleId)
    ) {
      setSelectedRuleId(null);
    }
  }, [pageMode, pageSize, pagedRules, selectedRuleId, sortedRules]);

  function moveSelection(step: -1 | 1) {
    if (selectedRuleIndex < 0) {
      toast.info("Selecione uma análise para navegar.");
      return;
    }

    const nextIndex = Math.min(
      Math.max(selectedRuleIndex + step, 0),
      sortedRules.length - 1,
    );
    const nextRule = sortedRules[nextIndex];
    if (!nextRule) return;

    setSelectedRuleId(nextRule.id);
    if (pageSize !== 0) {
      setPage(Math.floor(nextIndex / pageSize) + 1);
    }
  }

  const handleExportExcel = useCallback(() => {
    exportToXLSX(columns, sortedRules, {
      filename: "regras-sped-configuraveis",
      sheetName: "Regras SPED",
      mapCell: (_value, row, col) => exportCell(row, col.key),
    });
  }, [columns, sortedRules]);

  const handleExportPdf = useCallback(() => {
    exportToPDF(columns, sortedRules, {
      filename: "regras-sped-configuraveis",
      mapCell: (_value, row, col) => exportCell(row, col.key),
      pdf: {
        title: "Regras SPED",
        orientation: "landscape",
        fontSize: 8,
      },
    });
  }, [columns, sortedRules]);

  return (
    <Layout title="Configurações SPED">
      <div className="flex h-full min-h-0 flex-col p-2 text-neutral-800 dark:text-neutral-100 md:p-3">
        {pageMode === "table" ? (
          <section className="flex min-h-[420px] flex-1 flex-col gap-3 overflow-hidden">
            <div className="flex flex-wrap items-end gap-2 rounded-xl border border-neutral-200 bg-white p-3 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/25">
              <div className="min-w-[240px] flex-1">
                <DefaultInput
                  label="Buscar"
                  iconLeft={<SearchIcon fontSize="small" />}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Nome, código ou descrição"
                />
              </div>
              <div className="w-full sm:w-52">
                <SelectField
                  label="Grupo"
                  value={groupFilter}
                  onChange={setGroupFilter}
                  options={[
                    { value: "", label: "Todos" },
                    ...groups.map((group) => ({ value: group, label: group })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-40">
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
              </div>
              <div className="w-full sm:w-52">
                <SelectField
                  label="Tipo"
                  value={kindFilter}
                  onChange={setKindFilter}
                  options={[
                    { value: "", label: "Todos" },
                    ...kinds.map((kind) => ({
                      value: kind,
                      label: ruleKindLabel(kind),
                    })),
                  ]}
                />
              </div>

              <DefaultButton
                type="button"
                onClick={consultRules}
                disabled={loading || metadataLoading}
              >
                <SearchIcon fontSize="small" />
                {loading ? "Consultando..." : "Consultar"}
              </DefaultButton>

              <span className="ml-auto pb-2 text-sm text-neutral-500 dark:text-neutral-400">
                {hasConsulted
                  ? `${sortedRules.length} registro(s)`
                  : "Sem consulta"}
              </span>
            </div>

            <div className="relative flex flex-col gap-2 rounded-xl border border-neutral-200 bg-white p-2 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/25 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <IconButton
                  title="Ir para o modo formulário"
                  onClick={openSelectedRule}
                  disabled={!selectedRule}
                >
                  <EditNoteIcon />
                  <span className="sr-only">Ir para o modo formulário</span>
                </IconButton>
                <IconButton
                  title="Incluir nova análise"
                  variant="green"
                  onClick={openCreateRule}
                  disabled={!canEdit}
                >
                  <AddIcon />
                  <span className="sr-only">Incluir</span>
                </IconButton>
                <IconButton
                  title="Remover"
                  variant="danger"
                  disabled={!canEdit || !selectedRule}
                  onClick={() => {
                    if (!selectedRule) {
                      toast.info("Selecione uma análise para remover.");
                      return;
                    }
                    confirmDeleteRule(selectedRule);
                  }}
                >
                  <DeleteIcon />
                  <span className="sr-only">Remover</span>
                </IconButton>
                <IconButton
                  title="Anterior"
                  onClick={() => moveSelection(-1)}
                  disabled={!canMovePrevious}
                >
                  <ChevronLeftIcon />
                </IconButton>
                <IconButton
                  title="Próximo"
                  onClick={() => moveSelection(1)}
                  disabled={!canMoveNext}
                >
                  <ChevronRightIcon />
                </IconButton>
              </div>

              <ExportButtons
                onExcel={handleExportExcel}
                onPDF={handleExportPdf}
                disabled={exportDisabled}
                className="sm:ml-auto"
                excelTitle="Exportar Excel"
                pdfTitle="Exportar PDF"
              />
            </div>

            <div className="relative flex min-h-[360px] flex-1 flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900/20">
              <ContentLoader open={loading} label="Consultando análises..." />

              {!hasConsulted && !loading ? (
                <div className="min-h-0 flex-1 overflow-auto p-4">
                  <EmptyState
                    title="Nenhuma consulta executada"
                    description="Informe os filtros e clique em Consultar."
                  />
                </div>
              ) : null}

              {hasConsulted && !loading && sortedRules.length === 0 ? (
                <div className="min-h-0 flex-1 overflow-auto p-4">
                  <EmptyState
                    title="Nenhuma análise encontrada"
                    description="Ajuste os filtros e consulte novamente."
                  />
                </div>
              ) : null}

              {hasConsulted && sortedRules.length > 0 ? (
                <SimpleTable<SpedRuleListItem>
                  columns={columns}
                  data={pagedRules}
                  loading={false}
                  emptyMessage="Nenhuma análise SPED encontrada."
                  getRowKey={(row) => row.id}
                  onRowClick={(row) => setSelectedRuleId(row.id)}
                  onRowDoubleClick={(row) => void openRule(row, "details")}
                  onRowKeyDown={(row, _index, event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    setSelectedRuleId(row.id);
                    void openRule(row, "details");
                  }}
                  rowTabIndex={() => 0}
                  rowAriaSelected={(row) => selectedRuleId === row.id}
                  rowClassName={(row) =>
                    selectedRuleId === row.id
                      ? "bg-pilar-green/10 ring-1 ring-inset ring-pilar-green/40 dark:bg-pilar-green/20 dark:ring-pilar-green/50"
                      : ""
                  }
                  wrapperClassName="min-h-0 flex-1 overflow-auto rounded-none"
                  tableClassName="min-w-[1640px] text-sm text-neutral-700 dark:text-neutral-200"
                  stickyHeader
                  sortState={sortState}
                  onSortChange={setSortState}
                  disableLocalSort
                  headerWrapperClassName="bg-neutral-100 text-left text-neutral-700 dark:bg-neutral-800/95 dark:text-neutral-200"
                  headerCellClassName="p-3"
                  cellBaseClassName="p-3"
                  rowBaseClassName="cursor-pointer border-t border-neutral-200 outline-none hover:bg-neutral-50 focus:bg-pilar-green/10 focus:ring-1 focus:ring-inset focus:ring-pilar-green/40 dark:border-neutral-700 dark:hover:bg-neutral-800/70 dark:focus:bg-pilar-green/20"
                />
              ) : null}

              {hasConsulted ? (
                <PaginationBar
                  total={sortedRules.length}
                  page={page}
                  pageSize={pageSize}
                  loading={loading}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  pageSizeOptions={[
                    10,
                    20,
                    50,
                    100,
                    { value: 0, label: "Tudo" },
                  ]}
                  className="border-t border-neutral-200 bg-neutral-50/90 dark:border-neutral-700 dark:bg-neutral-900/45"
                />
              ) : null}
            </div>
          </section>
        ) : formMode === "create" ? (
          <CreateItemPredicateRuleForm
            groups={analysisGroups}
            fieldCatalog={fieldCatalog}
            canEdit={canEdit}
            onCreate={createRule}
            onClose={tryReturnToTable}
          />
        ) : detail ? (
          <SpedAnalysisForm
            rule={detail}
            versions={versions}
            audit={audit}
            groups={analysisGroups}
            fieldCatalog={fieldCatalog}
            loading={detailLoading}
            tab={formTab}
            canEdit={canEdit}
            canRunTest={canRunTest}
            token={token}
            onTabChange={tryChangeFormTab}
            onClose={tryReturnToTable}
            onDirtyChange={setEditorDirty}
            onCreateDraft={async (payload) => {
              await spedRulesApi.createDraft(detail.id, payload, token);
              toast.success(
                "Draft criado. Publique a versão quando estiver validada.",
              );
              setEditorDirty(false);
              await refreshDetail(detail.id);
              await refreshConsultedRules();
              setFormTab("versions");
            }}
            onExceptionsChanged={async () => {
              await refreshDetail(detail.id);
              await refreshConsultedRules();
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
        ) : (
          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-neutral-200 bg-white p-3 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark">
            <div className="mb-3">
              <DefaultButton
                type="button"
                variant="secondary"
                onClick={tryReturnToTable}
              >
                <TableRowsIcon fontSize="small" />
                Voltar para tabela
              </DefaultButton>
            </div>
            <div className="rounded-xl border border-neutral-200 p-4 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-300">
              Selecione uma análise para abrir o formulário.
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title ?? ""}
        message={confirmAction?.message ?? ""}
        confirmLabel={
          busyAction ? "Processando..." : confirmAction?.confirmLabel
        }
        confirmTone={confirmAction?.tone}
        loading={Boolean(busyAction)}
        onCancel={() => {
          if (!busyAction) setConfirmAction(null);
        }}
        onConfirm={() => void runConfirmedAction()}
      />
      <ConfirmModal
        open={Boolean(pendingEditorNavigation)}
        title="Descartar alterações?"
        message={
          pendingEditorNavigation?.kind === "tab"
            ? "Existem alterações não salvas no editor. Deseja trocar de aba mesmo assim?"
            : "Existem alterações não salvas no editor. Deseja sair mesmo assim?"
        }
        confirmLabel="Descartar"
        confirmTone="danger"
        onCancel={() => setPendingEditorNavigation(null)}
        onConfirm={confirmEditorNavigation}
      />
    </Layout>
  );
}

function SpedAnalysisFormShell({
  title,
  subtitle,
  headerContent,
  children,
  onClose,
  maxWidthClass = "",
}: {
  title: string;
  subtitle?: string;
  headerContent?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  maxWidthClass?: string;
}) {
  return (
    <section
      className={`flex min-h-0 w-full flex-1 ${maxWidthClass} flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-sm dark:border-neutral-700 dark:bg-pilar-default-bg2-dark dark:text-neutral-100`}
    >
      <div className="flex flex-col gap-2 border-b border-neutral-200 p-2 dark:border-neutral-700 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold">{title}</h2>
            {headerContent}
          </div>
          {subtitle ? (
            <p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">
              {subtitle}
            </p>
          ) : null}
        </div>
        <DefaultButton type="button" variant="secondary" onClick={onClose}>
          <TableRowsIcon fontSize="small" />
          Voltar para tabela
        </DefaultButton>
      </div>

      {children}
    </section>
  );
}

function ItemPredicateRuleFormFields({
  conditions,
  message,
  canEdit,
  submitting,
  fieldOptions = FIELD_OPTIONS,
  messageLabel = "Mensagem exibida",
  messagePlaceholder,
  messageMinHeightClass = "min-h-20",
  onConditionsChange,
  onMessageChange,
  onDirty,
}: {
  conditions: EditableCondition[];
  message: string;
  canEdit: boolean;
  submitting: boolean;
  fieldOptions?: Array<{ value: EditablePredicateFieldPath; label: string }>;
  messageLabel?: string;
  messagePlaceholder?: string;
  messageMinHeightClass?: string;
  onConditionsChange: (conditions: EditableCondition[]) => void;
  onMessageChange: (message: string) => void;
  onDirty?: () => void;
}) {
  function commitConditions(nextConditions: EditableCondition[]) {
    onConditionsChange(nextConditions);
    onDirty?.();
  }

  function updateCondition(id: string, patch: Partial<EditableCondition>) {
    commitConditions(
      conditions.map((condition) => {
        if (condition.id !== id) return condition;
        const nextField = patch.field ?? condition.field;
        const fieldChanged = patch.field && patch.field !== condition.field;
        const nextOperator = fieldChanged
          ? defaultOperatorForField(nextField)
          : (patch.operator ?? condition.operator);
        return {
          ...condition,
          ...patch,
          field: nextField,
          operator: nextOperator,
          rawValue:
            isUnaryOperator(nextOperator)
              ? ""
              : fieldChanged
                ? ""
                : (patch.rawValue ?? condition.rawValue),
        };
      }),
    );
  }

  return (
    <>
      <div className="space-y-2">
        {conditions.map((condition) => (
          <div
            key={condition.id}
            className="grid gap-2 rounded-lg border border-neutral-200 p-2 dark:border-neutral-700 lg:grid-cols-[190px_170px_1fr_auto]"
          >
            <SelectField
              label="Campo"
              value={condition.field}
              onChange={(value) =>
                updateCondition(condition.id, {
                  field: value as EditablePredicateFieldPath,
                })
              }
              options={fieldOptions.length ? fieldOptions : FIELD_OPTIONS}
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
              disabled={!canEdit || submitting || isUnaryOperator(condition.operator)}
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
                onClick={() =>
                  commitConditions(
                    conditions.filter((item) => item.id !== condition.id),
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
          onClick={() =>
            commitConditions([...conditions, newEditableCondition()])
          }
        >
          Adicionar condição
        </DefaultButton>
      </div>

      <div className="mt-3">
        <label className={fieldLabelClass}>{messageLabel}</label>
        <textarea
          className={`${fieldControlBaseClass} ${messageMinHeightClass}`}
          value={message}
          disabled={!canEdit || submitting}
          placeholder={messagePlaceholder}
          onChange={(event) => {
            onMessageChange(event.target.value);
            onDirty?.();
          }}
        />
      </div>
    </>
  );
}

function CreateItemPredicateRuleForm({
  groups,
  fieldCatalog,
  canEdit,
  onCreate,
  onClose,
}: {
  groups: SpedAnalysisGroup[];
  fieldCatalog: SpedFieldCatalogItem[];
  canEdit: boolean;
  onCreate: (payload: CreateSpedRulePayload) => Promise<void>;
  onClose: () => void;
}) {
  const conditionFieldOptions = useMemo(
    () =>
      fieldCatalog
        .filter((field) => field.canUseInItemPredicateCondition)
        .map((field) => ({
          value: field.key as EditablePredicateFieldPath,
          label: field.label,
        })),
    [fieldCatalog],
  );
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupId, setGroupId] = useState("");
  const [executionOrder, setExecutionOrder] = useState("0");
  const [initialStatus, setInitialStatus] = useState<
    "DRAFT_DISABLED" | "PUBLISHED_SHADOW"
  >("DRAFT_DISABLED");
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

    const publishAndActivate = initialStatus === "PUBLISHED_SHADOW";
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
        active: publishAndActivate,
        operationalMode: publishAndActivate ? "SHADOW" : "DISABLED",
        definition: {
          when: buildConditionGroup(conditions),
          message: message.trim(),
        },
        resultDefinition: buildDefaultItemPredicateResultDefinition(
          message.trim(),
        ),
        publish: publishAndActivate,
        reason: "Análise criada pela tela administrativa",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível criar a análise SPED.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SpedAnalysisFormShell
      title="Nova análise SPED"
      subtitle="ITEM_PREDICATE"
      onClose={onClose}
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="space-y-3">
            <InfoCard title="Cadastro">
              <div className="grid gap-2 lg:grid-cols-2">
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
                      label: `${group.name}${group.active ? "" : " (inativo)"}`,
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

              <div className="mt-2">
                <label className={fieldLabelClass}>Descrição</label>
                <textarea
                  className={`${fieldControlBaseClass} min-h-20`}
                  value={description}
                  disabled={!canEdit || submitting}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>
            </InfoCard>

            <InfoCard title="Condição e mensagem">
              <ItemPredicateRuleFormFields
                conditions={conditions}
                message={message}
                canEdit={canEdit}
                submitting={submitting}
                fieldOptions={conditionFieldOptions}
                messageLabel="Mensagem exibida"
                messagePlaceholder="Ex.: CFOP {{C170.CFOP}} com CST inesperado {{C170.CST_ICMS}}"
                onConditionsChange={setConditions}
                onMessageChange={setMessage}
              />
            </InfoCard>
          </section>

          <aside className="space-y-3">
            <InfoCard title="Publicação inicial">
              <div className="space-y-2">
                <SelectField
                  label="Status inicial"
                  value={initialStatus}
                  disabled={!canEdit || submitting}
                  onChange={(value) =>
                    setInitialStatus(
                      value as "DRAFT_DISABLED" | "PUBLISHED_SHADOW",
                    )
                  }
                  options={[
                    {
                      value: "DRAFT_DISABLED",
                      label: "Rascunho inativo (não executa)",
                    },
                    {
                      value: "PUBLISHED_SHADOW",
                      label: "Publicada em shadow (não aparece no relatório)",
                    },
                  ]}
                />
                <DefaultButton
                  type="button"
                  disabled={!canEdit || submitting}
                  onClick={() => void submit()}
                  className="w-full"
                >
                  {submitting ? "Criando..." : "Salvar nova análise"}
                </DefaultButton>
                <DefaultButton
                  type="button"
                  variant="secondary"
                  disabled={submitting}
                  onClick={onClose}
                  className="w-full"
                >
                  Cancelar
                </DefaultButton>
              </div>
            </InfoCard>
          </aside>
        </div>
      </div>
    </SpedAnalysisFormShell>
  );
}

function SpedAnalysisForm({
  rule,
  versions,
  audit,
  groups,
  fieldCatalog,
  loading,
  tab,
  canEdit,
  canRunTest,
  token,
  onTabChange,
  onClose,
  onDirtyChange,
  onCreateDraft,
  onExceptionsChanged,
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
  fieldCatalog: SpedFieldCatalogItem[];
  loading: boolean;
  tab: FormTab;
  canEdit: boolean;
  canRunTest: boolean;
  token?: string | null;
  onTabChange: (tab: FormTab) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onCreateDraft: (payload: {
    when: ItemPredicateConditionGroup;
    message: string;
    reason?: string;
  }) => Promise<void>;
  onExceptionsChanged: () => Promise<void>;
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
  const currentVersion =
    rule.currentVersionDetail ??
    versions.find((version) => version.status === "DRAFT") ??
    versions[0] ??
    null;
  const isConfigurableItemPredicate =
    rule.source === "CONFIGURABLE" && rule.kind === "ITEM_PREDICATE";

  return (
    <SpedAnalysisFormShell
      title={rule.name}
      subtitle={rule.code}
      onClose={onClose}
      headerContent={
        <>
          <Tag className={tagClassName("purple")}>
            {sourceLabel(rule.source)}
          </Tag>
          <Tag
            className={tagClassName(operationalModeTone(rule.operationalMode))}
          >
            {operationalModeLabel(rule.operationalMode)}
          </Tag>
        </>
      }
    >
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 p-2 dark:border-neutral-700">
        <TabButton
          active={tab === "details"}
          onClick={() => onTabChange("details")}
        >
          Detalhes
        </TabButton>
        <TabButton active={tab === "edit"} onClick={() => onTabChange("edit")}>
          Editar / draft
        </TabButton>
        <TabButton
          active={tab === "exceptions"}
          onClick={() => onTabChange("exceptions")}
        >
          Exceções
        </TabButton>
        <TabButton active={tab === "test"} onClick={() => onTabChange("test")}>
          Teste dry-run
        </TabButton>
        <TabButton
          active={tab === "versions"}
          onClick={() => onTabChange("versions")}
        >
          Versões
        </TabButton>
        <TabButton
          active={tab === "history"}
          onClick={() => onTabChange("history")}
        >
          Histórico
        </TabButton>
        <div className="ml-auto flex gap-2">
          <DefaultButton
            type="button"
            variant="secondary"
            onClick={onToggleActive}
            disabled={!canEdit || loading || !isConfigurableItemPredicate}
          >
            {rule.active ? "Desativar configurável" : "Ativar shadow"}
          </DefaultButton>
          <DefaultButton
            type="button"
            onClick={() => onPublish()}
            disabled={!canEdit || loading || !isConfigurableItemPredicate}
          >
            Publicar draft
          </DefaultButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {loading ? (
          <div className="rounded-xl border border-neutral-200 p-4 text-center text-sm text-neutral-500 dark:border-neutral-700 dark:text-neutral-300">
            Carregando detalhes da regra...
          </div>
        ) : null}

        {!loading && tab === "details" ? (
          <RuleDetails
            rule={rule}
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
            fieldCatalog={fieldCatalog}
            canEdit={canEdit}
            onDirtyChange={onDirtyChange}
            onCreateDraft={onCreateDraft}
          />
        ) : null}

        {!loading && tab === "exceptions" ? (
          <ExceptionsPanel
            rule={rule}
            currentVersion={currentVersion}
            fieldCatalog={fieldCatalog}
            token={token}
            canEdit={canEdit}
            onChanged={onExceptionsChanged}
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
    </SpedAnalysisFormShell>
  );
}

function RuleDetails({
  rule,
  groups,
  canEdit,
  onChangeMode,
  onUpdateMetadata,
  onUpdateGroup,
  onDelete,
}: {
  rule: SpedRuleDetail;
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
  const [metadataName, setMetadataName] = useState(rule.name);
  const [metadataDescription, setMetadataDescription] = useState(
    rule.description ?? "",
  );
  const [metadataOrder, setMetadataOrder] = useState(
    String(rule.executionOrder ?? 0),
  );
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
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="space-y-3">
        <InfoCard title="Cadastro">
          <div className="grid gap-2 lg:grid-cols-2">
            <DefaultInput
              label="Nome"
              value={metadataName}
              disabled={!canEdit || savingMetadata}
              onChange={(event) => setMetadataName(event.target.value)}
            />
            <DefaultInput
              label="Ordem"
              type="number"
              min={0}
              value={metadataOrder}
              disabled={!canEdit || savingMetadata}
              onChange={(event) => setMetadataOrder(event.target.value)}
            />
            <SelectField
              label="Grupo"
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
            <div className="lg:col-span-2">
              <label className={fieldLabelClass}>Descrição</label>
              <textarea
                className={`${fieldControlBaseClass} min-h-20`}
                value={metadataDescription}
                disabled={!canEdit || savingMetadata}
                onChange={(event) => setMetadataDescription(event.target.value)}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <DefaultButton
              type="button"
              disabled={!canEdit || savingMetadata}
              onClick={() => void saveMetadata()}
            >
              Salvar cadastro
            </DefaultButton>
            <DefaultButton
              type="button"
              variant="secondary"
              disabled={!canEdit || savingMetadata}
              onClick={() => void saveGroup()}
            >
              Mover grupo
            </DefaultButton>
          </div>
        </InfoCard>
      </section>

      <aside className="space-y-3">
        <InfoCard title="Status e modo">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <InfoItem label="Tipo" value={ruleKindLabel(rule.kind)} />
              <InfoItem label="Ativo" value={rule.active ? "Sim" : "Não"} />
              <InfoItem
                label="Versão"
                value={String(rule.currentVersion ?? "-")}
              />
              <InfoItem
                label="Status"
                value={rule.currentVersionStatus ?? "-"}
              />
              <InfoItem
                label="Atualizado"
                value={formatDateTime(rule.updatedAt)}
              />
              <InfoItem label="Origem" value={sourceLabel(rule.source)} />
              <InfoItem
                label="No relatório oficial"
                value={
                  rule.active &&
                  rule.currentVersionStatus === "PUBLISHED" &&
                  rule.operationalMode === "CONFIGURABLE_OFFICIAL"
                    ? "Sim"
                    : "Não"
                }
              />
            </div>
            <SelectField
              label="Modo operacional"
              value={rule.operationalMode}
              disabled={
                !canEdit ||
                rule.source !== "CONFIGURABLE" ||
                rule.kind !== "ITEM_PREDICATE"
              }
              onChange={(value) =>
                onChangeMode(value as SpedRuleOperationalMode)
              }
              options={[
                { value: "FIXED_ONLY", label: "Somente regra fixa" },
                { value: "SHADOW", label: "Fixa + shadow mode" },
                {
                  value: "CONFIGURABLE_OFFICIAL",
                  label: "Configurável oficial",
                },
                { value: "DISABLED", label: "Configurável desativada" },
              ]}
            />
          </div>
        </InfoCard>

        <InfoCard title="Remoção">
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
  fieldCatalog,
  canEdit,
  onDirtyChange,
  onCreateDraft,
}: {
  rule: SpedRuleDetail;
  currentVersion: SpedRuleVersion | null;
  fieldCatalog: SpedFieldCatalogItem[];
  canEdit: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onCreateDraft: (payload: {
    when: ItemPredicateConditionGroup;
    message: string;
    reason?: string;
  }) => Promise<void>;
}) {
  const definition = getEditablePredicateDefinition(
    currentVersion?.definition,
    rule.kind,
  );
  const conditionFieldOptions = useMemo(
    () =>
      fieldCatalog
        .filter((field) =>
          rule.kind === "LOOKUP_PREDICATE"
            ? field.canUseInLookupPredicateCondition
            : field.canUseInItemPredicateCondition,
        )
        .map((field) => ({
          value: field.key as EditablePredicateFieldPath,
          label: field.label,
        })),
    [fieldCatalog, rule.kind],
  );
  const parsed = useMemo(
    () => parseEditableConditions(definition),
    [definition],
  );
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

  const generatedWhen = useMemo(
    () => buildConditionGroup(conditions),
    [conditions],
  );
  const markDirty = () => onDirtyChange(true);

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
        error instanceof Error
          ? error.message
          : "Não foi possível criar o draft.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (
    (rule.kind !== "ITEM_PREDICATE" && rule.kind !== "LOOKUP_PREDICATE") ||
    !definition
  ) {
    return (
      <DisabledPanel title="Editor indisponível">
        Nesta etapa, a edição guiada está limitada a regras configuráveis do
        tipo ITEM_PREDICATE ou LOOKUP_PREDICATE.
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
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="space-y-3">
        <InfoCard title={`Editor guiado ${rule.kind}`}>
          <ItemPredicateRuleFormFields
            conditions={conditions}
            message={message}
            canEdit={canEdit}
            submitting={submitting}
            fieldOptions={conditionFieldOptions}
            messageLabel="Mensagem exibida no apontamento"
            messageMinHeightClass="min-h-24"
            onConditionsChange={setConditions}
            onMessageChange={setMessage}
            onDirty={markDirty}
          />
        </InfoCard>
      </section>

      <aside className="space-y-3">
        <InfoCard title="Publicação">
          <div className="space-y-2">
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
      </aside>
    </div>
  );
}

function ExceptionsPanel({
  rule,
  currentVersion,
  fieldCatalog,
  token,
  canEdit,
  onChanged,
}: {
  rule: SpedRuleDetail;
  currentVersion: SpedRuleVersion | null;
  fieldCatalog: SpedFieldCatalogItem[];
  token?: string | null;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const [exceptions, setExceptions] = useState<SpedRuleException[]>(
    currentVersion?.exceptions ?? [],
  );
  const [form, setForm] = useState<EditableException>(newEditableException());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SpedRuleException | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const operatorOptions = exceptionOperatorOptionsForField(form.field);
  const editing = form.id !== undefined;
  const supportsExceptions =
    rule.source === "CONFIGURABLE" &&
    (rule.kind === "ITEM_PREDICATE" || rule.kind === "LOOKUP_PREDICATE");
  const exceptionFieldOptions = useMemo(
    () =>
      fieldCatalog
        .filter((field) =>
          rule.kind === "LOOKUP_PREDICATE"
            ? field.canUseInLookupPredicateCondition
            : field.canUseInItemPredicateCondition,
        )
        .map((field) => ({
          value: field.key as EditablePredicateFieldPath,
          label: field.label,
        })),
    [fieldCatalog, rule.kind],
  );

  const loadExceptions = useCallback(async () => {
    if (!supportsExceptions || !currentVersion) {
      setExceptions([]);
      return;
    }

    setLoading(true);
    try {
      const nextExceptions = await spedRulesApi.listExceptions(rule.id, token);
      setExceptions(nextExceptions);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nao foi possivel carregar as excecoes.",
      );
    } finally {
      setLoading(false);
    }
  }, [currentVersion, rule.id, supportsExceptions, token]);

  useEffect(() => {
    setExceptions(currentVersion?.exceptions ?? []);
    setForm(newEditableException());
    void loadExceptions();
  }, [currentVersion?.exceptions, currentVersion?.id, loadExceptions]);

  function updateForm<K extends keyof EditableException>(
    key: K,
    value: EditableException[K],
  ) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === "field") {
        const validOperators = exceptionOperatorOptionsForField(
          value as EditablePredicateFieldPath,
        ).map((option) => option.value);
        if (!validOperators.includes(next.operator)) {
          next.operator = validOperators[0] ?? "EQ";
        }
      }
      if (key === "operator" && isExceptionUnaryOperator(value as SpedRuleExceptionOperator)) {
        next.rawValue = "";
      }

      return next;
    });
  }

  async function saveException() {
    if (!currentVersion) {
      toast.error("Crie ou publique uma versao antes de cadastrar excecoes.");
      return;
    }

    const payload = buildExceptionPayload(form);
    if (typeof payload === "string") {
      toast.error(payload);
      return;
    }

    setSaving(true);
    try {
      if (editing && form.id) {
        await spedRulesApi.updateException(rule.id, form.id, payload, token);
        toast.success("Excecao atualizada.");
      } else {
        await spedRulesApi.createException(rule.id, payload, token);
        toast.success("Excecao criada.");
      }

      setForm(newEditableException());
      await loadExceptions();
      await onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nao foi possivel salvar a excecao.",
      );
    } finally {
      setSaving(false);
    }
  }

  const toggleException = useCallback(
    async (exception: SpedRuleException) => {
      setSaving(true);
      try {
        await spedRulesApi.updateExceptionActive(
          rule.id,
          exception.id,
          !exception.active,
          token,
        );
        toast.success(
          exception.active ? "Excecao inativada." : "Excecao ativada.",
        );
        await loadExceptions();
        await onChanged();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Nao foi possivel alterar o status da excecao.",
        );
      } finally {
        setSaving(false);
      }
    },
    [loadExceptions, onChanged, rule.id, token],
  );

  async function confirmDeleteException() {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await spedRulesApi.deleteException(rule.id, deleteTarget.id, token);
      toast.success("Excecao excluida.");
      setDeleteTarget(null);
      if (form.id === deleteTarget.id) {
        setForm(newEditableException());
      }
      await loadExceptions();
      await onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Nao foi possivel excluir a excecao.",
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<Column<SpedRuleException>[]>(
    () => [
      {
        key: "name",
        header: "Excecao",
        cell: (exception) => (
          <div>
            <p className="font-medium text-neutral-800 dark:text-neutral-100">
              {exception.name}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {exception.description || "-"}
            </p>
          </div>
        ),
      },
      {
        key: "condition",
        header: "Condicao",
        cell: (exception) => formatExceptionCondition(exception),
      },
      {
        key: "active",
        header: "Ativa",
        cell: (exception) => <BooleanTag value={exception.active} />,
      },
      {
        key: "actions",
        header: "Acoes",
        tdClassName: "text-right",
        cell: (exception) => (
          <div className="flex justify-end gap-2">
            <IconButton
              title="Editar excecao"
              onClick={() => setForm(editableExceptionFromApi(exception))}
              disabled={!canEdit || saving}
            >
              <EditNoteIcon fontSize="small" />
            </IconButton>
            <IconButton
              title={exception.active ? "Inativar excecao" : "Ativar excecao"}
              onClick={() => void toggleException(exception)}
              disabled={!canEdit || saving}
              variant={exception.active ? "default" : "green"}
            >
              {exception.active ? (
                <ToggleOffIcon fontSize="small" />
              ) : (
                <ToggleOnIcon fontSize="small" />
              )}
            </IconButton>
            <IconButton
              title="Excluir excecao"
              onClick={() => setDeleteTarget(exception)}
              disabled={!canEdit || saving}
              variant="danger"
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </div>
        ),
      },
    ],
    [canEdit, saving, toggleException],
  );

  if (!supportsExceptions) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-3 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
        Excecoes ainda nao estao disponiveis para este tipo de analise.
      </div>
    );
  }

  if (!currentVersion) {
    return (
      <InfoCard title="Excecoes">
        <DisabledPanel title="Versao necessaria">
          Salve uma versao draft ou publique a regra antes de cadastrar
          excecoes.
        </DisabledPanel>
      </InfoCard>
    );
  }

  return (
    <InfoCard title="Excecoes">
      <div className="mb-3 grid gap-2 lg:grid-cols-2">
        <DefaultInput
          label="Descricao curta"
          value={form.name}
          disabled={!canEdit || saving}
          onChange={(event) => updateForm("name", event.target.value)}
        />
        <DefaultInput
          label="Ordem"
          type="number"
          min={0}
          value={form.order}
          disabled={!canEdit || saving}
          onChange={(event) => updateForm("order", event.target.value)}
        />
        <SelectField
          label="Campo"
          value={form.field}
          disabled={!canEdit || saving}
          onChange={(value) =>
            updateForm("field", value as EditablePredicateFieldPath)
          }
          options={
            exceptionFieldOptions.length
              ? exceptionFieldOptions
              : rule.kind === "LOOKUP_PREDICATE"
                ? ALL_EXCEPTION_FIELD_OPTIONS
                : FIELD_OPTIONS
          }
        />
        <SelectField
          label="Operador"
          value={form.operator}
          disabled={!canEdit || saving}
          onChange={(value) =>
            updateForm("operator", value as SpedRuleExceptionOperator)
          }
          options={operatorOptions}
        />
        <div className="lg:col-span-2">
          <DefaultInput
            label={
              isExceptionUnaryOperator(form.operator)
                ? "Valor (nao utilizado)"
                : form.operator === "IN" || form.operator === "NOT_IN"
                  ? "Valores separados por virgula"
                  : "Valor"
            }
            value={form.rawValue}
            disabled={
              !canEdit || saving || isExceptionUnaryOperator(form.operator)
            }
            onChange={(event) => updateForm("rawValue", event.target.value)}
          />
        </div>
        <div className="lg:col-span-2">
          <label className={fieldLabelClass}>Descrição</label>
          <textarea
            className={`${fieldControlBaseClass} min-h-20`}
            value={form.description}
            disabled={!canEdit || saving}
            onChange={(event) => updateForm("description", event.target.value)}
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200">
          <input
            type="checkbox"
            className="h-4 w-4 cursor-pointer"
            checked={form.active}
            disabled={!canEdit || saving}
            onChange={(event) => updateForm("active", event.target.checked)}
          />
          Excecao ativa
        </label>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <DefaultButton
          type="button"
          disabled={!canEdit || saving}
          onClick={() => void saveException()}
        >
          {saving
            ? "Salvando..."
            : editing
              ? "Salvar excecao"
              : "Adicionar excecao"}
        </DefaultButton>
        {editing ? (
          <DefaultButton
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => setForm(newEditableException())}
          >
            Cancelar edicao
          </DefaultButton>
        ) : null}
      </div>

      <SimpleTable<SpedRuleException>
        columns={columns}
        data={exceptions}
        getRowKey={(exception) => exception.id}
        emptyMessage={
          loading ? "Carregando excecoes..." : "Nenhuma excecao cadastrada."
        }
        wrapperClassName="max-h-72 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-700"
        tableClassName="w-full min-w-[760px] text-sm"
        stickyHeader
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir excecao?"
        message={
          deleteTarget
            ? `Excluir a excecao "${deleteTarget.name}" desta versao da regra?`
            : ""
        }
        confirmLabel={deleting ? "Excluindo..." : "Excluir"}
        confirmTone="danger"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDeleteException()}
      />
    </InfoCard>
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
        (version) =>
          version.status === "DRAFT" || version.status === "PUBLISHED",
      ),
    [versions],
  );
  const defaultVersionId = useMemo(() => {
    const draft = runnableVersions.find(
      (version) => version.status === "DRAFT",
    );
    return String(
      draft?.id ?? rule.currentVersionId ?? runnableVersions[0]?.id ?? "",
    );
  }, [runnableVersions, rule.currentVersionId]);

  const [arquivos, setArquivos] = useState<SpedArquivoAnalise[]>([]);
  const [loadingArquivos, setLoadingArquivos] = useState(false);
  const [initialDate, setInitialDate] = useState("");
  const [finalDate, setFinalDate] = useState("");
  const [selectedArquivoId, setSelectedArquivoId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState(defaultVersionId);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SpedRuleTestRunResponse | null>(null);

  useEffect(() => {
    setSelectedVersionId(defaultVersionId);
  }, [defaultVersionId]);

  useEffect(() => {
    if (!canRunTest) {
      setArquivos([]);
      setSelectedArquivoId("");
      setLoadingArquivos(false);
    }
  }, [canRunTest]);

  function changeInitialDate(value: string) {
    setInitialDate(value);
    setArquivos([]);
    setSelectedArquivoId("");
    setResult(null);
  }

  function changeFinalDate(value: string) {
    setFinalDate(value);
    setArquivos([]);
    setSelectedArquivoId("");
    setResult(null);
  }

  async function loadArquivos() {
    const period = buildDryRunPeriodPayload(initialDate, finalDate);
    if (typeof period === "string") {
      toast.error(period);
      return;
    }

    setLoadingArquivos(true);
    try {
      const response = await spedRulesApi.listArquivos(period, token);
      setArquivos(response.items);
      setSelectedArquivoId(String(response.items[0]?.id ?? ""));
      if (!response.items.length) {
        toast.info("Nenhum arquivo SPED encontrado no período informado.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar arquivos SPED enviados.",
      );
    } finally {
      setLoadingArquivos(false);
    }
  }

  async function runTest() {
    const period = buildDryRunPeriodPayload(initialDate, finalDate);
    if (typeof period === "string") {
      toast.error(period);
      return;
    }

    const arquivoAnaliseId = Number(selectedArquivoId);
    const versionId = Number(selectedVersionId);

    if (!arquivoAnaliseId) {
      toast.error("Busque e selecione um arquivo SPED do período informado.");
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
      toast.success(
        "Teste da regra concluído. Nenhum resultado oficial foi alterado.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível executar o teste.",
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="space-y-3">
        <InfoCard title="Teste de regra em arquivo SPED">
          {!canRunTest ? (
            <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2 text-sm text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100">
              Você precisa das permissões de edição de regras e consulta de
              relatório SPED para executar um dry-run.
            </div>
          ) : null}

          <div className="grid gap-3 lg:grid-cols-[180px_180px_auto]">
            <DefaultInput
              label="Data inicial"
              type="date"
              value={initialDate}
              disabled={!canRunTest || running || loadingArquivos}
              onChange={(event) => changeInitialDate(event.target.value)}
            />
            <DefaultInput
              label="Data final"
              type="date"
              value={finalDate}
              disabled={!canRunTest || running || loadingArquivos}
              onChange={(event) => changeFinalDate(event.target.value)}
            />
            <div className="flex items-end">
              <DefaultButton
                type="button"
                variant="secondary"
                disabled={!canRunTest || running || loadingArquivos}
                onClick={() => void loadArquivos()}
                className="w-full"
              >
                {loadingArquivos ? "Buscando..." : "Buscar arquivos"}
              </DefaultButton>
            </div>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px_auto]">
            <SelectField
              label="Arquivo SPED enviado"
              value={selectedArquivoId}
              disabled={!canRunTest || running || loadingArquivos}
              onChange={(value) => setSelectedArquivoId(value)}
              options={[
                {
                  value: "",
                  label: loadingArquivos ? "Carregando..." : "Selecione",
                },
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
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                <InfoItem label="Status" value={result.status} />
                <InfoItem label="Duração" value={`${result.durationMs} ms`} />
                <InfoItem label="Fixo" value={result.fixedCount ?? "-"} />
                <InfoItem
                  label="Configurável"
                  value={result.configurableCount}
                />
                <InfoItem label="Diferença" value={result.difference ?? "-"} />
                <InfoItem
                  label="Divergências"
                  value={result.divergenceCount ?? "-"}
                />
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
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                  Comparação com a regra fixa indisponível:{" "}
                  {result.fixedErrorMessage}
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

      <aside className="space-y-3">
        <InfoCard title="Arquivo selecionado">
          {selectedArquivoId ? (
            <ArquivoSummary
              arquivo={arquivos.find(
                (item) => String(item.id) === selectedArquivoId,
              )}
            />
          ) : (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              Selecione um arquivo já enviado.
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
        cell: (row) => (
          <span className="font-mono text-xs">{row.checksum}</span>
        ),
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
      <InfoItem
        label="Status"
        value={arquivo.statusAnalise?.descricao ?? "-"}
      />
      <InfoItem
        label="Importação"
        value={formatDateTime(arquivo.dataImportacao)}
      />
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

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white/90 p-3 shadow-sm dark:border-neutral-700 dark:bg-neutral-900/30">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-300">
        {title}
      </h3>
      {children}
    </section>
  );
}

function InfoItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </div>
      <div className="mt-0.5 text-sm text-neutral-800 dark:text-neutral-100">
        {value}
      </div>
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
    <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800/40 dark:text-neutral-300">
      <p className="font-semibold text-neutral-800 dark:text-neutral-100">
        {title}
      </p>
      <p className="mt-1">{children}</p>
    </div>
  );
}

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

function sortRuleRows(
  rows: SpedRuleListItem[],
  columns: Column<SpedRuleListItem>[],
  sortState: SortState | null,
) {
  if (!sortState) return rows;

  const column = columns.find((item) => item.key === sortState.key);
  if (!column) return rows;

  const direction = sortState.direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((current, next) => {
      const currentValue = column.sortAccessor
        ? column.sortAccessor(current.row)
        : (current.row as Record<string, unknown>)[column.key];
      const nextValue = column.sortAccessor
        ? column.sortAccessor(next.row)
        : (next.row as Record<string, unknown>)[column.key];

      if (column.sortCompare) {
        return (
          column.sortCompare(currentValue, nextValue, sortState.direction) ||
          current.index - next.index
        );
      }

      return (
        compareSortValues(currentValue, nextValue) * direction ||
        current.index - next.index
      );
    })
    .map((item) => item.row);
}

function compareSortValues(current: unknown, next: unknown) {
  if (typeof current === "number" && typeof next === "number") {
    return current - next;
  }

  const currentTime = toSortTime(current);
  const nextTime = toSortTime(next);
  if (currentTime != null && nextTime != null) {
    return currentTime - nextTime;
  }

  return String(current ?? "").localeCompare(String(next ?? ""), "pt-BR", {
    numeric: true,
    sensitivity: "base",
  });
}

function toSortTime(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.getTime();
  }

  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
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
      return row.shadowMode
        ? row.shadowModeActive
          ? "Rodando"
          : "Pausado"
        : "Não";
    case "currentVersion":
      return [row.currentVersion ?? "-", row.currentVersionStatus ?? ""]
        .filter(Boolean)
        .join(" ");
    case "operationalMode":
      return operationalModeLabel(row.operationalMode);
    case "signals":
      return (
        [
          row.hasRecentDivergence ? "Divergência" : "",
          row.hasRecentShadowFailure ? "Falha" : "",
        ]
          .filter(Boolean)
          .join(", ") || "OK"
      );
    case "publishedAt":
      return formatDateTime(row.publishedAt);
    case "updatedAt":
      return formatDateTime(row.updatedAt);
    case "status":
      return row.currentVersionStatus ?? "";
    case "actions":
      return "";
    default:
      return String((row as Record<string, unknown>)[key] ?? "");
  }
}

type EditablePredicateDefinition =
  | ItemPredicateDefinition
  | LookupPredicateDefinition;

function getEditablePredicateDefinition(
  value: SpedRuleVersion["definition"] | undefined,
  kind: SpedRuleKind,
): EditablePredicateDefinition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    (record.kind === "ITEM_PREDICATE" || record.kind === "LOOKUP_PREDICATE") &&
    record.kind === kind &&
    record.root === "C170" &&
    record.dslVersion === 1 &&
    typeof record.message === "string"
  ) {
    return record as EditablePredicateDefinition;
  }
  return null;
}

function parseEditableConditions(definition: EditablePredicateDefinition | null) {
  if (!definition)
    return { supported: false, conditions: [] as EditableCondition[] };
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

function conditionToEditable(
  condition: ItemPredicateCondition,
): EditableCondition {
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

function buildConditionGroup(
  conditions: EditableCondition[],
): ItemPredicateConditionGroup {
  return {
    all: conditions.map((condition) => {
      if (isUnaryOperator(condition.operator)) {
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
      {
        name: "chave",
        description: "Chave da nota",
        order: 1,
        dataType: "string",
      },
      {
        name: "numDoc",
        description: "Número documento",
        order: 2,
        dataType: "string",
      },
      {
        name: "codItem",
        description: "Código item",
        order: 3,
        dataType: "string",
      },
      {
        name: "descrItem",
        description: "Descrição item",
        order: 4,
        dataType: "string",
      },
      { name: "cfop", description: "CFOP", order: 5, dataType: "string" },
      {
        name: "cstICMS",
        description: "CST ICMS",
        order: 6,
        dataType: "string",
      },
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

  if (isNumberConditionField(condition.field)) {
    return values.map((value) => Number(value.replace(",", ".")));
  }

  return values;
}

function valueFromRaw(condition: EditableCondition) {
  if (isNumberConditionField(condition.field)) {
    return Number(condition.rawValue.replace(",", "."));
  }

  return condition.rawValue.trim();
}

function validateEditorState(conditions: EditableCondition[], message: string) {
  if (!message.trim()) return "Informe a mensagem da regra.";
  if (!conditions.length) return "Informe ao menos uma condição.";

  for (const condition of conditions) {
    if (isUnaryOperator(condition.operator)) continue;

    if (condition.operator === "IN" || condition.operator === "NOT_IN") {
      const values = valuesFromRaw(condition);
      if (!values.length)
        return "Informe ao menos um valor nas condições IN/NOT_IN.";
      if (
        isNumberConditionField(condition.field) &&
        values.some(
          (value) => typeof value !== "number" || !Number.isFinite(value),
        )
      ) {
        return "Valores numéricos devem ser números válidos.";
      }
      continue;
    }

    const value = valueFromRaw(condition);
    if (isNumberConditionField(condition.field)) {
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

function newEditableException(): EditableException {
  return {
    name: "",
    description: "",
    field: "C170.COD_ITEM",
    operator: "EQ",
    rawValue: "",
    active: true,
    order: "0",
  };
}

function editableExceptionFromApi(
  exception: SpedRuleException,
): EditableException {
  return {
    id: exception.id,
    name: exception.name,
    description: exception.description ?? "",
    field: exception.field ?? "C170.COD_ITEM",
    operator: exception.operator ?? "EQ",
    rawValue: Array.isArray(exception.values)
      ? exception.values.join(", ")
      : String(exception.value ?? ""),
    active: exception.active,
    order: String(exception.order ?? 0),
  };
}

function buildExceptionPayload(exception: EditableException) {
  if (!exception.name.trim()) return "Informe a descricao curta da excecao.";

  const base = {
    name: exception.name.trim(),
    description: exception.description.trim() || undefined,
    field: exception.field,
    operator: exception.operator,
    active: exception.active,
    order: Number(exception.order) || 0,
  };

  if (isExceptionUnaryOperator(exception.operator)) {
    return base;
  }

  if (!exception.rawValue.trim()) return "Informe o valor da excecao.";

  if (exception.operator === "IN" || exception.operator === "NOT_IN") {
    const values = exceptionValuesFromRaw(exception);
    if (!values.length) return "Informe ao menos um valor para IN/NOT_IN.";
    if (
      isNumberConditionField(exception.field) &&
      values.some(
        (value) => typeof value !== "number" || !Number.isFinite(value),
      )
    ) {
      return "Valores numericos devem ser numeros validos.";
    }

    return {
      ...base,
      values,
    };
  }

  const value = exceptionValueFromRaw(exception);
  if (
    isNumberConditionField(exception.field) &&
    (typeof value !== "number" || !Number.isFinite(value))
  ) {
    return "Informe um valor numerico valido.";
  }

  return {
    ...base,
    value,
  };
}

function exceptionValuesFromRaw(exception: EditableException) {
  const values = exception.rawValue
    .split(/[,;\n]/g)
    .map((item) => item.trim())
    .filter(Boolean);

  if (isNumberConditionField(exception.field)) {
    return values.map((value) => Number(value.replace(",", ".")));
  }

  return values;
}

function exceptionValueFromRaw(exception: EditableException) {
  if (isNumberConditionField(exception.field)) {
    return Number(exception.rawValue.replace(",", "."));
  }

  return exception.rawValue.trim();
}

function exceptionOperatorOptionsForField(field: EditablePredicateFieldPath) {
  return isNumberConditionField(field)
    ? EXCEPTION_NUMBER_OPERATORS
    : EXCEPTION_STRING_OPERATORS;
}

function isExceptionUnaryOperator(operator: SpedRuleExceptionOperator) {
  return operator === "IS_EMPTY" || operator === "IS_NOT_EMPTY";
}

function formatExceptionCondition(exception: SpedRuleException) {
  const field = ALL_EXCEPTION_FIELD_OPTIONS.find(
    (option) => option.value === exception.field,
  );
  const operator = [
    ...EXCEPTION_STRING_OPERATORS,
    ...EXCEPTION_NUMBER_OPERATORS,
  ].find((option) => option.value === exception.operator);
  const value = Array.isArray(exception.values)
    ? exception.values.join(", ")
    : String(exception.value ?? "");

  const label = `${field?.label ?? exception.field ?? "-"} ${
    operator?.label ?? exception.operator ?? "-"
  }`;
  return value ? `${label} ${value}` : label;
}

function buildDryRunPeriodPayload(initialDate: string, finalDate: string) {
  if (!initialDate || !finalDate) {
    return "Informe a data inicial e a data final para executar o teste dry-run.";
  }

  const start = parseDateInputAsUtc(initialDate, false);
  const end = parseDateInputAsUtc(finalDate, true);

  if (!start || !end) {
    return "Informe datas válidas para executar o teste dry-run.";
  }

  if (start.getTime() > end.getTime()) {
    return "A data inicial não pode ser maior que a data final.";
  }

  return {
    initialDate: start.toISOString(),
    finalDate: end.toISOString(),
  };
}

function parseDateInputAsUtc(value: string, endOfDay: boolean) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      endOfDay ? 23 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 59 : 0,
      endOfDay ? 999 : 0,
    ),
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
}

function makeConditionId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function defaultOperatorForField(
  field: EditablePredicateFieldPath,
): ItemPredicateOperator {
  return isNumberConditionField(field) ? "GT" : "EQ";
}

function operatorsForField(field: EditablePredicateFieldPath) {
  return isNumberConditionField(field) ? NUMBER_OPERATORS : STRING_OPERATORS;
}

function placeholderForCondition(condition: EditableCondition) {
  if (isUnaryOperator(condition.operator)) return "Sem valor";
  if (condition.field === "C170.COD_ITEM") return "ITEM001";
  if (condition.field === "C170.COD_NAT") return "1101";
  if (condition.field === "C170.CFOP") return "1406 ou 1406, 1407";
  if (condition.field === "C170.CST_ICMS") return "060 ou 000, 020";
  if (condition.field === "0200.COD_ITEM") return "ITEM001";
  if (condition.field === "0200.TIPO_ITEM") return "07 ou 01, 02";
  if (condition.field === "0200.DESCR_ITEM") return "Descricao";
  if (condition.field === "0400.DESCR_NAT") return "Natureza";
  return "0";
}

function isNumberConditionField(field: EditablePredicateFieldPath) {
  return field === "C170.VL_ICMS";
}

function isUnaryOperator(operator: ItemPredicateOperator) {
  return (
    operator === "IS_EMPTY" ||
    operator === "IS_NOT_EMPTY" ||
    operator === "IS_ZERO" ||
    operator === "IS_NOT_ZERO"
  );
}
