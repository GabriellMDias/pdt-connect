import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent as ReactMouseEvent
} from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  AlertTriangle,
  BarChart3,
  Barcode,
  Bold,
  Braces,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Calculator,
  Columns3,
  Copy,
  Database,
  Eye,
  EyeOff,
  FileStack,
  FileText,
  Folder,
  FolderTree,
  Grid3X3,
  Hash,
  Image,
  List as ListIcon,
  Lock,
  MoreVertical,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  RectangleHorizontal,
  Redo2,
  Save,
  ScanSearch,
  Settings2,
  Slash,
  Rows3,
  Sigma,
  Table2,
  Trash2,
  ChevronsDown,
  ChevronsUp,
  Type,
  Undo2
} from "lucide-react";
import { Rnd } from "react-rnd";
import { useNavigate, useParams } from "react-router-dom";
import {
  DEFAULT_REPORT_BANDS,
  DEFAULT_REPORT_PAGE_CONFIG,
  REPORT_MM_TO_PX,
  REPORT_POSITION_BOTTOM,
  REPORT_POSITION_TOP,
  REPORT_STRETCH_BAND_HEIGHT,
  REPORT_STRETCH_NONE,
  alignReportComponents,
  areReportSelectionsAlignable,
  extractNamedParameters,
  reportPageDimensions,
  resizeReportBand,
  sanitizeReportImageUrl,
  validatePrintWhenExpression,
  type JsonObject,
  type Report,
  type ReportComponentGroupDefinition,
  type ReportAlignmentAction,
  type ReportBandDefinition,
  type ReportBandType,
  type ReportComponentDefinition,
  type ReportComponentSelection,
  type ReportComponentType,
  type ReportField,
  type ReportFieldType,
  type ReportGroup,
  type ReportLayout,
  type ReportPageConfig,
  type ReportPageSize,
  type ReportPageUnit,
  type ReportParameter,
  type ReportParameterType,
  type ReportParameterValue,
  type ReportSqlSampleResult,
  type ReportVariable
} from "@poc-report-builder/shared";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { Button, Field, Input, Panel, Select, Textarea } from "../components/ui";
import { api } from "../lib/api";
import { cn } from "../lib/cn";

type ComponentSelection = ReportComponentSelection;
type ResourceSelectionType = "parameter" | "field" | "variable";
type ResourceSelection = { kind: "resource"; resourceType: ResourceSelectionType; name: string };
type Selection =
  | { kind: "page" }
  | { kind: "components"; items: ComponentSelection[] }
  | { kind: "band"; bandId: string }
  | ResourceSelection
  | null;
type AlignmentAction = ReportAlignmentAction;
type LayerAction = "front" | "back" | "forward" | "backward";
type LeftSidebarTab = "palette" | "inspector";
type SizeAction = "sameWidth" | "sameHeight" | "sameSize";
type CenterAction = "horizontal" | "vertical";
type MonacoEditor = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

interface DesignerLayout {
  pageConfig: ReportPageConfig;
  bands: ReportBandDefinition[];
  groups: ReportGroup[];
  componentGroups: ReportComponentGroupDefinition[];
}

interface TableColumn {
  fieldName: string;
  label: string;
  width: number;
}

interface ResolvedComponent {
  band: ReportBandDefinition;
  component: ReportComponentDefinition;
}

interface HistoryState {
  past: DesignerLayout[];
  future: DesignerLayout[];
}

interface AlignmentGuide {
  bandId: string;
  orientation: "vertical" | "horizontal";
  position: number;
}

interface SelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ClipboardItem {
  bandId: string;
  component: ReportComponentDefinition;
}

interface SelectedResourceDetails {
  resourceType: ResourceSelectionType;
  name: string;
  title: string;
  label?: string;
  type?: string;
  format?: string;
  expression: string;
  extra?: Array<{ label: string; value: string }>;
}

interface MessageState {
  type: "success" | "error" | "info";
  text: string;
}

interface SqlParameterAnalysis {
  registered: string[];
  missing: string[];
  unused: string[];
}

interface ReportQuerySaveInput {
  sqlText: string;
  parameters: ReportParameter[];
  fields: ReportField[];
}

type ContextMenuState =
  | {
      kind: "component" | "multi";
      x: number;
      y: number;
      bandId: string;
      componentId: string;
      items: ComponentSelection[];
    }
  | {
      kind: "band" | "canvas";
      x: number;
      y: number;
      bandId: string;
      localX: number;
      localY: number;
    };

interface VersionResources {
  parameters: ReportParameter[];
  fields: ReportField[];
  variables: ReportVariable[];
}

type InspectorSectionKind = "parameters" | "fields" | "variables" | "bands" | "groups";

type InspectorContextMenuState =
  | { kind: "section"; section: InspectorSectionKind; x: number; y: number }
  | { kind: "parameter"; name: string; x: number; y: number }
  | { kind: "field"; name: string; x: number; y: number }
  | { kind: "variable"; name: string; x: number; y: number }
  | { kind: "band"; bandId: string; x: number; y: number }
  | { kind: "group"; groupId: string; x: number; y: number }
  | { kind: "componentGroup"; groupId: string; x: number; y: number }
  | { kind: "component"; bandId: string; componentId: string; x: number; y: number };

type InspectorContextMenuDraft =
  | { kind: "section"; section: InspectorSectionKind }
  | { kind: "parameter"; name: string }
  | { kind: "field"; name: string }
  | { kind: "variable"; name: string }
  | { kind: "band"; bandId: string }
  | { kind: "group"; groupId: string }
  | { kind: "componentGroup"; groupId: string }
  | { kind: "component"; bandId: string; componentId: string };

type ResourceEditorState =
  | { kind: "parameter"; mode: "add" | "edit" | "duplicate"; parameter: ReportParameter; originalName?: string }
  | { kind: "field"; field: ReportField }
  | { kind: "variable"; mode: "add" | "edit" | "duplicate"; variable: ReportVariable; originalName?: string }
  | { kind: "group"; mode: "add" | "edit"; group: ReportGroup; originalName?: string }
  | null;

const standardBandLabels: Record<string, string> = {
  title: "Title Band",
  pageHeader: "Page Header Band",
  columnHeader: "Column Header Band",
  detail: "Detail Band",
  columnFooter: "Column Footer Band",
  pageFooter: "Page Footer Band",
  summary: "Summary Band"
};

const palette: Array<{ type: ReportComponentType; label: string; icon: typeof Type }> = [
  { type: "staticText", label: "Texto estático", icon: Type },
  { type: "richText", label: "Texto rico", icon: Bold },
  { type: "fieldText", label: "Campo", icon: Type },
  { type: "parameterText", label: "Parâmetro", icon: Type },
  { type: "variableText", label: "Variável", icon: Type },
  { type: "pageNumber", label: "Número da página", icon: Hash },
  { type: "dateTime", label: "Data e hora", icon: CalendarClock },
  { type: "image", label: "Imagem", icon: Image },
  { type: "line", label: "Linha", icon: Slash },
  { type: "rectangle", label: "Retângulo", icon: RectangleHorizontal },
  { type: "table", label: "Tabela", icon: Table2 },
  { type: "barcode", label: "Código de barras", icon: Barcode },
  { type: "list", label: "Lista", icon: ListIcon },
  { type: "subreport", label: "Sub-relatório", icon: FileStack },
  { type: "chart", label: "Gráfico", icon: BarChart3 }
];

const componentLabels = Object.fromEntries(palette.map((item) => [item.type, item.label])) as Record<ReportComponentType, string>;
const inspectorComponentLabels: Record<ReportComponentType, string> = {
  staticText: "Static Text",
  richText: "Rich Text",
  fieldText: "Field Text",
  parameterText: "Parameter Text",
  variableText: "Variable Text",
  pageNumber: "Page Number",
  dateTime: "Date/Time",
  image: "Image",
  line: "Line",
  rectangle: "Rectangle",
  table: "Table",
  barcode: "Barcode",
  list: "List",
  subreport: "Subreport",
  chart: "Chart"
};
const inspectorComponentIcons: Record<ReportComponentType, typeof Type> = {
  staticText: Type,
  richText: Bold,
  fieldText: Database,
  parameterText: Braces,
  variableText: Sigma,
  pageNumber: Hash,
  dateTime: CalendarClock,
  image: Image,
  line: Minus,
  rectangle: RectangleHorizontal,
  table: Table2,
  barcode: Barcode,
  list: ListIcon,
  subreport: FileStack,
  chart: BarChart3
};
const contextComponentTypes: ReportComponentType[] = [
  "staticText",
  "fieldText",
  "parameterText",
  "variableText",
  "image",
  "line",
  "rectangle",
  "table"
];
const textComponentTypes: ReportComponentType[] = ["staticText", "fieldText", "parameterText", "variableText", "richText"];
const textFieldComponentTypes: ReportComponentType[] = ["fieldText", "parameterText", "variableText"];
const inspectorAddComponentTypes: ReportComponentType[] = [
  "staticText",
  "fieldText",
  "parameterText",
  "variableText",
  "image",
  "line",
  "rectangle",
  "table"
];
const parameterTypes: ReportParameterType[] = [
  "text",
  "integer",
  "decimal",
  "boolean",
  "date",
  "datetime",
  "time",
  "uuid",
  "select",
  "multiSelect"
];
const variableTypes: ReportFieldType[] = ["integer", "decimal", "text", "date", "datetime", "boolean"];
const variableCalculations: Array<NonNullable<ReportVariable["calculation"]>> = ["count", "sum", "avg", "min", "max"];
const variableResetTypes: Array<NonNullable<ReportVariable["resetType"]>> = ["report", "page", "group"];
const fontFamilies = [
  "Arial",
  "Helvetica",
  "Times New Roman",
  "Georgia",
  "Verdana",
  "Tahoma",
  "Courier New",
  "Roboto",
  "Open Sans",
  "Inter",
  "Montserrat"
];

const historyLimit = 80;
const guideThreshold = 6;
const bandMinHeight = 16;
const bandSnapTolerance = 8;
const contextMenuViewportMargin = 8;
const contextMenuDefaultWidth = 280;
const makeId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);

export function DesignerPage() {
  const { id } = useParams();
  const reportId = id ?? "";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLElement | null>(null);
  const spaceDownRef = useRef(false);
  const panRef = useRef({ active: false, x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const interactionStartRef = useRef<DesignerLayout | null>(null);
  const [designer, setDesigner] = useState<DesignerLayout>({
    pageConfig: DEFAULT_REPORT_PAGE_CONFIG,
    bands: cloneBands(DEFAULT_REPORT_BANDS),
    groups: [],
    componentGroups: []
  });
  const [versionResources, setVersionResources] = useState<VersionResources>({
    parameters: [],
    fields: [],
    variables: []
  });
  const [history, setHistory] = useState<HistoryState>({ past: [], future: [] });
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [savedResourceSnapshot, setSavedResourceSnapshot] = useState("");
  const [selection, setSelection] = useState<Selection>(null);
  const [clipboard, setClipboard] = useState<ClipboardItem[]>([]);
  const [styleClipboard, setStyleClipboard] = useState<JsonObject | null>(null);
  const [zoom, setZoom] = useState(0.85);
  const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<
    | { kind: "band"; id: string; label: string }
    | { kind: "group"; id: string; label: string }
    | { kind: "componentGroup"; id: string; label: string; deleteComponents: boolean }
    | null
  >(null);
  const [paletteCollapsed, setPaletteCollapsed] = usePersistentBoolean("report-designer:palette-collapsed", false);
  const [propertiesCollapsed, setPropertiesCollapsed] = usePersistentBoolean("report-designer:properties-collapsed", false);
  const [topbarCollapsed, setTopbarCollapsed] = usePersistentBoolean("report-designer:topbar-collapsed", false);
  const [leftSidebarTab, setLeftSidebarTab] = usePersistentChoice<LeftSidebarTab>(
    "report-designer:left-sidebar-tab",
    "palette",
    ["palette", "inspector"]
  );
  const [queryModalOpen, setQueryModalOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [resourceEditor, setResourceEditor] = useState<ResourceEditorState>(null);

  const reportQuery = useQuery({
    queryKey: ["reports", reportId],
    queryFn: () => api.reports.get(reportId),
    enabled: Boolean(reportId)
  });

  const versionQuery = useQuery({
    queryKey: ["reports", reportId, "current-version"],
    queryFn: () => api.reports.getCurrentVersion(reportId),
    enabled: Boolean(reportId)
  });

  useEffect(() => {
    const report = reportQuery.data;
    const version = versionQuery.data ?? report?.currentVersion;
    if (!report || !version) return;

    const groups = version.groups ?? report.groups ?? [];
    const normalized = normalizeDesignerLayout(version.layout ?? report.layout, version.pageConfig ?? report.layout?.pageConfig, groups);
    const resources = {
      parameters: version.parameters ?? report.parameters ?? [],
      fields: version.fields ?? report.fields ?? [],
      variables: version.variables ?? report.variables ?? []
    };
    setDesigner(normalized);
    setVersionResources(resources);
    setSavedSnapshot(serializeDesigner(normalized));
    setSavedResourceSnapshot(serializeVersionResources(resources));
    setHistory({ past: [], future: [] });
    setSelection(null);
    setIsDirty(false);
    setFeedback(null);
  }, [reportQuery.data, versionQuery.data]);

  const saveLayout = useMutation({
    mutationFn: () => {
      const invalidGroup = designer.groups.find((group) => !isValidGroupName(group.name) || !group.fieldName);
      if (invalidGroup) {
        throw new Error("Revise o nome e o campo dos grupos antes de salvar.");
      }
      return api.reports.updateCurrentVersion(reportId, {
        pageConfig: designer.pageConfig,
        layout: toPersistedLayout(designer),
        groups: syncGroupsWithDesigner(designer.groups, designer),
        parameters: versionResources.parameters,
        fields: versionResources.fields,
        variables: versionResources.variables
      });
    },
    onSuccess: async (version) => {
      const resources = {
        parameters: version.parameters,
        fields: version.fields,
        variables: version.variables
      };
      setVersionResources(resources);
      setSavedSnapshot(serializeDesigner(designer));
      setSavedResourceSnapshot(serializeVersionResources(resources));
      setIsDirty(false);
      setFeedback("Layout salvo com sucesso.");
      queryClient.setQueryData(["reports", reportId, "current-version"], version);
      await queryClient.invalidateQueries({ queryKey: ["reports", reportId] });
      await queryClient.invalidateQueries({ queryKey: ["reports", reportId, "current-version"] });
    }
  });

  const saveReportQuery = useMutation({
    mutationFn: (input: ReportQuerySaveInput) =>
      api.reports.updateCurrentVersion(reportId, {
        sqlText: input.sqlText,
        parameters: input.parameters,
        fields: input.fields,
        variables: versionResources.variables,
        pageConfig: designer.pageConfig,
        layout: toPersistedLayout(designer),
        groups: syncGroupsWithDesigner(designer.groups, designer)
      }),
    onSuccess: async (version) => {
      queryClient.setQueryData(["reports", reportId, "current-version"], version);
      const resources = {
        parameters: version.parameters,
        fields: version.fields,
        variables: version.variables
      };
      setVersionResources(resources);
      queryClient.setQueryData<Report | undefined>(["reports", reportId], (current) =>
        current
          ? {
              ...current,
              currentVersion: version,
              sql: version.sqlText,
              parameters: version.parameters,
              fields: version.fields,
              variables: version.variables,
              groups: version.groups,
              layout: version.layout
            }
          : current
      );
      setSavedSnapshot(serializeDesigner(designer));
      setSavedResourceSnapshot(serializeVersionResources(resources));
      setIsDirty(false);
      setQueryModalOpen(false);
      setFeedback("Query do relatório salva com sucesso.");
      await queryClient.invalidateQueries({ queryKey: ["reports", reportId] });
      await queryClient.invalidateQueries({ queryKey: ["reports", reportId, "current-version"] });
    }
  });

  const refreshFieldsFromInspector = useMutation({
    mutationFn: () => {
      const report = reportQuery.data;
      const version = versionQuery.data ?? report?.currentVersion;
      const sqlText = version?.sqlText ?? report?.sql ?? "";
      if (!report?.connectionId) throw new Error("Selecione uma conexão antes de detectar fields.");
      if (!sqlText.trim()) throw new Error("Informe a SQL do relatório antes de detectar fields.");
      return api.reports.discoverFields(buildSqlPayload(report.connectionId, sqlText, versionResources.parameters, 50));
    },
    onSuccess: (result) => {
      updateVersionResources((current) => ({
        ...current,
        fields: mergeDiscoveredFields(current.fields, result.fields)
      }));
      setFeedback(`${result.fields.length} field(s) atualizado(s) a partir da query.`);
    },
    onError: (error) => {
      setFeedback(friendlyError(error));
    }
  });

  const report = reportQuery.data;
  const fields = versionResources.fields;
  const parameters = versionResources.parameters;
  const variables = versionResources.variables;
  const showGrid = designer.pageConfig.showGrid !== false;
  const snapToGrid = designer.pageConfig.snapToGrid !== false;
  const showGuides = designer.pageConfig.showGuides !== false;
  const showRulers = designer.pageConfig.showRulers !== false;
  const selectedItems = selection?.kind === "components" ? selection.items : [];
  const selectedComponents = resolveSelectedComponents(designer.bands, selectedItems);
  const selectedComponent = selectedComponents.length === 1 ? selectedComponents[0].component : null;
  const selectedResource = selection?.kind === "resource" ? resolveSelectedResource(selection, fields, parameters, variables) : null;
  const selectedBand =
    selection?.kind === "band"
      ? designer.bands.find((band) => band.id === selection.bandId) ?? null
      : selectedComponents[0]?.band ?? null;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const commitDesigner = (updater: (current: DesignerLayout) => DesignerLayout) => {
    setDesigner((current) => {
      const next = cleanupComponentGroups(updater(current));
      if (serializeDesigner(current) === serializeDesigner(next)) {
        return current;
      }

      setHistory((value) => ({
        past: [...value.past, current].slice(-historyLimit),
        future: []
      }));
      setIsDirty(isDesignerDirty(next, versionResources, savedSnapshot, savedResourceSnapshot));
      setFeedback(null);
      return next;
    });
  };

  const beginDesignerInteraction = () => {
    interactionStartRef.current = designer;
  };

  const updateDesignerLive = (updater: (current: DesignerLayout) => DesignerLayout) => {
    setDesigner((current) => {
      const next = cleanupComponentGroups(updater(current));
      setIsDirty(isDesignerDirty(next, versionResources, savedSnapshot, savedResourceSnapshot));
      return next;
    });
  };

  const finishDesignerInteraction = (updater: (current: DesignerLayout) => DesignerLayout) => {
    setDesigner((current) => {
      const next = cleanupComponentGroups(updater(current));
      const start = interactionStartRef.current ?? current;
      interactionStartRef.current = null;
      if (serializeDesigner(start) !== serializeDesigner(next)) {
        setHistory((value) => ({
          past: [...value.past, start].slice(-historyLimit),
          future: []
        }));
      }
      setIsDirty(isDesignerDirty(next, versionResources, savedSnapshot, savedResourceSnapshot));
      setFeedback(null);
      return next;
    });
  };

  const requestNavigation = (to: string) => {
    if (isDirty) {
      setPendingNavigation(to);
      return;
    }
    navigate(to);
  };

  const undo = () => {
    setHistory((value) => {
      const previous = value.past[value.past.length - 1];
      if (!previous) return value;
      setIsDirty(isDesignerDirty(previous, versionResources, savedSnapshot, savedResourceSnapshot));
      setDesigner(previous);
      setActiveGuides([]);
      return {
        past: value.past.slice(0, -1),
        future: [designer, ...value.future].slice(0, historyLimit)
      };
    });
  };

  const redo = () => {
    setHistory((value) => {
      const next = value.future[0];
      if (!next) return value;
      setIsDirty(isDesignerDirty(next, versionResources, savedSnapshot, savedResourceSnapshot));
      setDesigner(next);
      setActiveGuides([]);
      return {
        past: [...value.past, designer].slice(-historyLimit),
        future: value.future.slice(1)
      };
    });
  };

  const updateVersionResources = (updater: (current: VersionResources) => VersionResources) => {
    setVersionResources((current) => {
      const next = updater(current);
      setIsDirty(isDesignerDirty(designer, next, savedSnapshot, savedResourceSnapshot));
      setFeedback(null);
      return next;
    });
  };

  const openAddParameter = () => {
    setResourceEditor({ kind: "parameter", mode: "add", parameter: createDefaultParameter(parameters) });
  };

  const openEditParameter = (name: string, mode: "edit" | "duplicate" = "edit") => {
    const parameter = parameters.find((candidate) => candidate.name === name);
    if (!parameter) return;
    setResourceEditor({
      kind: "parameter",
      mode,
      originalName: parameter.name,
      parameter: mode === "duplicate" ? duplicateParameter(parameter, parameters) : { ...parameter }
    });
  };

  const saveParameterFromEditor = (parameter: ReportParameter, originalName?: string) => {
    const validation = validateParameterDraft(parameter, parameters, originalName);
    if (validation) {
      setFeedback(validation);
      return;
    }
    updateVersionResources((current) => ({
      ...current,
      parameters: upsertByOriginalName(current.parameters, parameter, originalName)
    }));
    setSelection({ kind: "resource", resourceType: "parameter", name: parameter.name });
    setResourceEditor(null);
    setFeedback(`Parâmetro "${parameter.name}" atualizado.`);
  };

  const deleteParameter = (name: string) => {
    updateVersionResources((current) => ({
      ...current,
      parameters: current.parameters.filter((parameter) => parameter.name !== name)
    }));
    if (selection?.kind === "resource" && selection.resourceType === "parameter" && selection.name === name) setSelection(null);
    setFeedback(`Parâmetro "${name}" removido.`);
  };

  const openEditField = (name: string) => {
    const field = fields.find((candidate) => candidate.name === name);
    if (field) setResourceEditor({ kind: "field", field: { ...field } });
  };

  const saveFieldFromEditor = (field: ReportField) => {
    updateVersionResources((current) => ({
      ...current,
      fields: current.fields.map((candidate) => (candidate.name === field.name ? field : candidate))
    }));
    setSelection({ kind: "resource", resourceType: "field", name: field.name });
    setResourceEditor(null);
    setFeedback(`Field "${field.name}" atualizado.`);
  };

  const openAddVariable = () => {
    setResourceEditor({ kind: "variable", mode: "add", variable: createDefaultVariable(variables, fields) });
  };

  const openEditVariable = (name: string, mode: "edit" | "duplicate" = "edit") => {
    const variable = variables.find((candidate) => candidate.name === name);
    if (!variable) return;
    setResourceEditor({
      kind: "variable",
      mode,
      originalName: variable.name,
      variable: mode === "duplicate" ? duplicateVariable(variable, variables) : { ...variable }
    });
  };

  const saveVariableFromEditor = (variable: ReportVariable, originalName?: string) => {
    const validation = validateVariableDraft(variable, variables, fields, designer.groups, originalName);
    if (validation) {
      setFeedback(validation);
      return;
    }
    const normalizedVariable = { ...variable, expression: variableExpression(variable) };
    updateVersionResources((current) => ({
      ...current,
      variables: upsertByOriginalName(current.variables, normalizedVariable, originalName)
    }));
    setSelection({ kind: "resource", resourceType: "variable", name: normalizedVariable.name });
    setResourceEditor(null);
    setFeedback(`Variável "${normalizedVariable.name}" atualizada.`);
  };

  const deleteVariable = (name: string) => {
    updateVersionResources((current) => ({
      ...current,
      variables: current.variables.filter((variable) => variable.name !== name)
    }));
    if (selection?.kind === "resource" && selection.resourceType === "variable" && selection.name === name) setSelection(null);
    setFeedback(`Variável "${name}" removida.`);
  };

  const selectComponent = (bandId: string, componentId: string, additive: boolean) => {
    setSelection((current) => {
      if (!additive) {
        return { kind: "components", items: [{ bandId, componentId }] };
      }

      const currentItems = current?.kind === "components" ? current.items : [];
      const exists = currentItems.some((item) => item.bandId === bandId && item.componentId === componentId);
      const nextItems = exists
        ? currentItems.filter((item) => !(item.bandId === bandId && item.componentId === componentId))
        : [...currentItems, { bandId, componentId }];

      return nextItems.length > 0 ? { kind: "components", items: nextItems } : null;
    });
  };

  const selectComponentsInBand = (bandId: string, componentIds: string[], additive: boolean) => {
    if (componentIds.length === 0) {
      setSelection(additive ? selection : { kind: "band", bandId });
      return;
    }

    setSelection((current) => {
      const newItems = componentIds.map((componentId) => ({ bandId, componentId }));
      if (!additive || current?.kind !== "components") {
        return { kind: "components", items: newItems };
      }

      return { kind: "components", items: uniqueSelectionItems([...current.items, ...newItems]) };
    });
  };

  const scrollToCanvasItem = (target: { bandId: string; componentId?: string }) => {
    globalThis.requestAnimationFrame?.(() => {
      const root = scrollRef.current;
      if (!root) return;
      const candidates = Array.from(
        root.querySelectorAll<HTMLElement>(target.componentId ? "[data-report-component-id]" : "[data-report-band-id]")
      );
      const element = candidates.find((candidate) => {
        if (candidate.dataset.reportBandId !== target.bandId) return false;
        return target.componentId ? candidate.dataset.reportComponentId === target.componentId : true;
      });
      element?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
    });
  };

  const selectBandFromInspector = (bandId: string) => {
    setSelection({ kind: "band", bandId });
    scrollToCanvasItem({ bandId });
  };

  const selectComponentFromInspector = (bandId: string, componentId: string, additive: boolean) => {
    if (additive) {
      selectComponent(bandId, componentId, true);
    } else {
      setSelection({ kind: "components", items: [{ bandId, componentId }] });
    }
    scrollToCanvasItem({ bandId, componentId });
  };

  const selectComponentGroup = (groupId: string) => {
    const group = designer.componentGroups.find((candidate) => candidate.id === groupId);
    if (!group) return;
    const items = group.componentIds.map((componentId) => ({ bandId: group.bandId, componentId }));
    setSelection({ kind: "components", items });
    scrollToCanvasItem({ bandId: group.bandId, componentId: group.componentIds[0] });
  };

  const selectResourceFromInspector = (resourceType: ResourceSelectionType, name: string) => {
    setSelection({ kind: "resource", resourceType, name });
  };

  const updateComponent = (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => {
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) =>
        band.id === bandId
          ? {
              ...band,
              components: band.components.map((component) =>
                component.id === componentId ? { ...component, ...patch } : component
              )
            }
          : band
      )
    }));
  };

  const updateComponentProps = (patch: JsonObject) => {
    if (!selectedComponent || selectedItems.length !== 1) return;
    const item = selectedItems[0];
    updateComponent(item.bandId, selectedComponent.id, {
      props: { ...selectedComponent.props, ...patch }
    });
  };

  const updateComponentPropsById = (bandId: string, componentId: string, patch: JsonObject) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    const component = band?.components.find((candidate) => candidate.id === componentId);
    if (!component) return;
    updateComponent(bandId, componentId, {
      props: { ...component.props, ...patch }
    });
  };

  const renameComponent = (bandId: string, componentId: string, value: string) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    const component = band?.components.find((candidate) => candidate.id === componentId);
    const patch = component ? componentRenamePatch(component, value) : null;
    if (!patch) return;
    updateComponentPropsById(bandId, componentId, patch);
  };

  const copyExpression = (expression: string) => {
    void copyTextToClipboard(expression)
      .then(() => setFeedback(`Expressão ${expression} copiada.`))
      .catch(() => setFeedback(`Não foi possível copiar automaticamente. Expressão: ${expression}`));
  };

  const updateComponentStyle = (patch: JsonObject) => {
    if (!selectedComponent || selectedItems.length !== 1) return;
    const item = selectedItems[0];
    updateComponent(item.bandId, selectedComponent.id, {
      style: { ...selectedComponent.style, ...patch }
    });
  };

  const patchSelectedComponents = (patch: Partial<ReportComponentDefinition>) => {
    if (selectedItems.length === 0) return;
    commitDesigner((current) => updateSelectedComponents(current, selectedItems, (component) => ({ ...component, ...patch })));
  };

  const patchSelectionItems = (items: ComponentSelection[], patch: Partial<ReportComponentDefinition>) => {
    if (items.length === 0) return;
    commitDesigner((current) => updateSelectedComponents(current, items, (component) => ({ ...component, ...patch })));
  };

  const groupSelectionItems = (items: ComponentSelection[]) => {
    if (items.length < 2) return;
    if (!areReportSelectionsAlignable(items)) {
      setFeedback("Só é possível agrupar componentes da mesma Band.");
      return;
    }

    const bandId = items[0].bandId;
    const componentIds = uniqueSelectionItems(items).map((item) => item.componentId);
    if (componentIds.length < 2) return;

    const name = nextComponentGroupName(designer.componentGroups);
    const group: ReportComponentGroupDefinition = {
      id: makeId(),
      name,
      bandId,
      componentIds,
      locked: false,
      visible: true
    };

    commitDesigner((current) => ({
      ...current,
      componentGroups: [...current.componentGroups.filter((candidate) => !sameComponentSet(candidate.componentIds, componentIds)), group]
    }));
    setSelection({ kind: "components", items: componentIds.map((componentId) => ({ bandId, componentId })) });
    setFeedback(`Grupo "${name}" criado.`);
  };

  const ungroupComponentGroup = (groupId: string) => {
    const group = designer.componentGroups.find((candidate) => candidate.id === groupId);
    commitDesigner((current) => ({
      ...current,
      componentGroups: current.componentGroups.filter((candidate) => candidate.id !== groupId)
    }));
    if (group) {
      setSelection({ kind: "components", items: group.componentIds.map((componentId) => ({ bandId: group.bandId, componentId })) });
      setFeedback(`Grupo "${group.name}" desagrupado.`);
    }
  };

  const patchComponentGroup = (groupId: string, patch: Partial<ReportComponentGroupDefinition>) => {
    const group = designer.componentGroups.find((candidate) => candidate.id === groupId);
    if (!group) return;
    const itemSet = new Set(group.componentIds);
    commitDesigner((current) => ({
      ...current,
      componentGroups: current.componentGroups.map((candidate) => (candidate.id === groupId ? { ...candidate, ...patch } : candidate)),
      bands: current.bands.map((band) =>
        band.id === group.bandId
          ? {
              ...band,
              components: band.components.map((component) =>
                itemSet.has(component.id)
                  ? {
                      ...component,
                      ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
                      ...(patch.visible !== undefined ? { visible: patch.visible } : {})
                    }
                  : component
              )
            }
          : band
      )
    }));
  };

  const deleteComponentGroup = (groupId: string) => {
    const group = designer.componentGroups.find((candidate) => candidate.id === groupId);
    commitDesigner((current) => ({
      ...current,
      componentGroups: current.componentGroups.filter((candidate) => candidate.id !== groupId)
    }));
    if (group) setFeedback(`Grupo "${group.name}" removido. Componentes mantidos.`);
  };

  const deleteComponentGroupAndComponents = (groupId: string) => {
    const group = designer.componentGroups.find((candidate) => candidate.id === groupId);
    if (!group) return;
    setPendingRemoval({ kind: "componentGroup", id: groupId, label: `Grupo "${group.name}"`, deleteComponents: true });
  };

  const patchSelectedComponentStyles = (patch: JsonObject) => {
    if (selectedItems.length === 0) return;
    commitDesigner((current) =>
      updateSelectedComponents(current, selectedItems, (component) => ({
        ...component,
        style: { ...component.style, ...patch }
      }))
    );
  };

  const patchBand = (bandId: string, patch: Partial<ReportBandDefinition>) => {
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => (band.id === bandId ? { ...band, ...patch } : band))
    }));
  };

  const deleteSelected = () => {
    deleteSelectionItems(selectedItems);
  };

  const deleteSelectionItems = (items: ComponentSelection[]) => {
    if (items.length === 0) return;
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => ({
        ...band,
        components: band.components.filter(
          (component) => !items.some((item) => item.bandId === band.id && item.componentId === component.id)
        )
      }))
    }));
    setSelection(null);
  };

  const duplicateSelected = () => {
    duplicateSelectionItems(selectedItems);
  };

  const duplicateSelectionItems = (items: ComponentSelection[]) => {
    const componentsToDuplicate = resolveSelectedComponents(designer.bands, items);
    if (componentsToDuplicate.length === 0) return;
    const nextSelection: ComponentSelection[] = [];

    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => {
        const selectedInBand = componentsToDuplicate.filter((item) => item.band.id === band.id);
        if (selectedInBand.length === 0) return band;

        const maxZ = nextZIndex(band.components);
        const duplicates = selectedInBand.map(({ component }, index) => {
          const duplicate = clampComponentToBand(
            {
              ...component,
              id: makeId(),
              x: component.x + current.pageConfig.gridSize * 2,
              y: component.y + current.pageConfig.gridSize * 2,
              zIndex: maxZ + index
            },
            band.height,
            contentWidth(current.pageConfig)
          );
          nextSelection.push({ bandId: band.id, componentId: duplicate.id });
          return duplicate;
        });

        return { ...band, components: [...band.components, ...duplicates] };
      })
    }));
    setSelection({ kind: "components", items: nextSelection });
  };

  const copySelected = () => {
    copySelectionItems(selectedItems);
  };

  const copySelectionItems = (items: ComponentSelection[]) => {
    const componentsToCopy = resolveSelectedComponents(designer.bands, items);
    if (componentsToCopy.length === 0) return;
    setClipboard(componentsToCopy.map(({ band, component }) => ({ bandId: band.id, component: cloneComponent(component) })));
    setFeedback(`${componentsToCopy.length} componente(s) copiado(s).`);
  };

  const pasteClipboard = () => {
    if (clipboard.length === 0) return;
    const pastedSelection: ComponentSelection[] = [];

    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => {
        const items = clipboard.filter((item) => item.bandId === band.id);
        if (items.length === 0) return band;

        const maxZ = nextZIndex(band.components);
        const pasted = items.map((item, index) => {
          const component = clampComponentToBand(
            {
              ...cloneComponent(item.component),
              id: makeId(),
              x: item.component.x + current.pageConfig.gridSize * 2,
              y: item.component.y + current.pageConfig.gridSize * 2,
              zIndex: maxZ + index
            },
            band.height,
            contentWidth(current.pageConfig)
          );
          pastedSelection.push({ bandId: band.id, componentId: component.id });
          return component;
        });

        return { ...band, components: [...band.components, ...pasted] };
      })
    }));
    setSelection({ kind: "components", items: pastedSelection });
  };

  const moveSelected = (deltaX: number, deltaY: number) => {
    if (selectedItems.length === 0) return;
    commitDesigner((current) =>
      updateSelectedComponents(current, selectedItems, (component, band) =>
        component.locked
          ? component
          : clampComponentToBand(
              { ...component, x: component.x + deltaX, y: component.y + deltaY },
              band.height,
              contentWidth(current.pageConfig)
            )
      )
    );
  };

  const moveComponentLive = (bandId: string, componentId: string, x: number, y: number) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    const component = band?.components.find((candidate) => candidate.id === componentId);
    if (!band || !component || component.locked) return;

    const guideResult = guideSnapBox(
      band,
      componentId,
      { x, y, width: component.width, height: component.height },
      false
    );
    setActiveGuides(showGuides ? guideResult.guides : []);
    if (selectedItems.length > 1) return;

    updateDesignerLive((current) =>
      patchComponentInDesigner(current, bandId, componentId, (candidate, candidateBand) =>
        clampComponentToBand(
          { ...candidate, x, y },
          candidateBand.height,
          contentWidth(current.pageConfig)
        )
      )
    );
  };

  const moveComponentFromDrag = (bandId: string, componentId: string, x: number, y: number) => {
    finishDesignerInteraction((current) => {
      const band = current.bands.find((candidate) => candidate.id === bandId);
      const component = band?.components.find((candidate) => candidate.id === componentId);
      if (!band || !component || component.locked) return current;
      const snappedX = snap(x, current.pageConfig.gridSize, snapToGrid);
      const snappedY = snap(y, current.pageConfig.gridSize, snapToGrid);
      const guideResult = guideSnapBox(
        band,
        componentId,
        { x: snappedX, y: snappedY, width: component.width, height: component.height },
        showGuides
      );
      const targetItems = selectedItems.some((item) => item.bandId === bandId && item.componentId === componentId)
        ? selectedItems.filter((item) => item.bandId === bandId)
        : [{ bandId, componentId }];

      if (targetItems.length === 1) {
        return patchComponentInDesigner(current, bandId, componentId, (candidate, candidateBand) =>
          clampComponentToBand(
            { ...candidate, x: guideResult.box.x, y: guideResult.box.y },
            candidateBand.height,
            contentWidth(current.pageConfig)
          )
        );
      }

      const start = interactionStartRef.current ?? current;
      const startBand = start.bands.find((candidate) => candidate.id === bandId);
      const startComponent = startBand?.components.find((candidate) => candidate.id === componentId);
      if (!startComponent) return current;
      const deltaX = guideResult.box.x - startComponent.x;
      const deltaY = guideResult.box.y - startComponent.y;
      return updateSelectedComponents(start, targetItems, (candidate, candidateBand) =>
        candidate.locked
          ? candidate
          : clampComponentToBand(
              { ...candidate, x: candidate.x + deltaX, y: candidate.y + deltaY },
              candidateBand.height,
              contentWidth(start.pageConfig)
            )
      );
    });
    setActiveGuides([]);
  };

  const resizeComponentLive = (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => {
    updateDesignerLive((current) =>
      patchComponentInDesigner(current, bandId, componentId, (component, band) =>
        clampComponentToBand(
          { ...component, ...patch },
          band.height,
          contentWidth(current.pageConfig)
        )
      )
    );
  };

  const resizeComponent = (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => {
    finishDesignerInteraction((current) =>
      patchComponentInDesigner(current, bandId, componentId, (component, band) => {
        const next = { ...component, ...patch };
        return clampComponentToBand(
          {
            ...next,
            x: snap(next.x, current.pageConfig.gridSize, snapToGrid),
            y: snap(next.y, current.pageConfig.gridSize, snapToGrid),
            width: snap(next.width, current.pageConfig.gridSize, snapToGrid),
            height: snap(next.height, current.pageConfig.gridSize, snapToGrid)
          },
          band.height,
          contentWidth(current.pageConfig)
        );
      })
    );
    setActiveGuides([]);
  };

  const alignSelectionItems = (items: ComponentSelection[], action: AlignmentAction) => {
    if (items.length === 0) return;
    if (!areReportSelectionsAlignable(items)) {
      setFeedback("Selecione componentes da mesma Band para alinhar.");
      return;
    }

    let skippedLockedCount = 0;
    commitDesigner((current) => {
      const result = alignReportComponents(current, items, action);
      skippedLockedCount = result.skippedLockedCount;
      return result.layout;
    });

    if (skippedLockedCount > 0) {
      setFeedback(`${skippedLockedCount} componente(s) bloqueado(s) foram ignorados no alinhamento.`);
    }
  };

  const changeLayer = (action: LayerAction) => {
    changeLayerForItems(selectedItems, action);
  };

  const changeLayerForItems = (items: ComponentSelection[], action: LayerAction) => {
    if (items.length === 0) return;
    commitDesigner((current) => applyLayerAction(current, items, action));
  };

  const updateBandHeight = (bandId: string, height: number) => {
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => (band.id === bandId ? resizeReportBand(band, height, bandMinHeight) : band))
    }));
  };

  const adjustBandHeightToContent = (bandId: string) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    if (!band) return;
    const contentBottom = bandContentBottom(band);
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) =>
        band.id === bandId ? { ...band, height: Math.max(bandMinHeight, bandContentBottom(band) || band.height) } : band
      )
    }));
    setFeedback(
      contentBottom > 0
        ? `${bandLabel(band)} ajustada para ${Math.max(bandMinHeight, contentBottom)}px.`
        : `${bandLabel(band)} não possui componentes; a altura foi mantida.`
    );
  };

  const setBandEnabled = (bandId: string, enabled: boolean) => {
    if (bandId === "detail" && !enabled) return;
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((band) => (band.id === bandId ? { ...band, enabled } : band))
    }));
    if (!enabled && selection && "bandId" in selection && selection.bandId === bandId) {
      setSelection(null);
    }
  };

  const restoreBand = (bandId: string) => {
    const defaultBand = DEFAULT_REPORT_BANDS.find((band) => band.id === bandId);
    if (!defaultBand) return;
    commitDesigner((current) => ({
      ...current,
      bands: current.bands.some((band) => band.id === bandId)
        ? current.bands.map((band) => (band.id === bandId ? { ...band, enabled: true } : band))
        : orderBands([...current.bands, { ...defaultBand, enabled: true, components: [] }], current.groups)
    }));
    setFeedback(`${bandLabel(defaultBand)} restaurada.`);
  };

  const restoreDefaultBands = () => {
    const existingIds = new Set(designer.bands.map((band) => band.id));
    const missingBands = DEFAULT_REPORT_BANDS.filter((band) => !existingIds.has(band.id));
    if (missingBands.length === 0) {
      setFeedback("Todas as Bands padrão já estão presentes.");
      return;
    }
    commitDesigner((current) => ({
      ...current,
      bands: orderBands([...current.bands, ...missingBands.map((band) => ({ ...band, enabled: true, components: [] }))], current.groups)
    }));
    setFeedback(`${missingBands.length} Band(s) restaurada(s).`);
  };

  const addGroup = () => {
    if (fields.length === 0) {
      setFeedback("Detecte os campos da SQL antes de criar um grupo.");
      return;
    }
    setResourceEditor({ kind: "group", mode: "add", group: createDefaultGroup(designer.groups, fields) });
  };

  const openEditGroup = (groupId: string) => {
    const group = designer.groups.find((candidate) => candidate.id === groupId);
    if (!group) return;
    setResourceEditor({ kind: "group", mode: "edit", group: { ...group }, originalName: group.name });
  };

  const saveGroupFromEditor = (group: ReportGroup, originalName?: string) => {
    const validation = validateGroupDraft(group, designer.groups, fields, originalName);
    if (validation) {
      setFeedback(validation);
      return;
    }
    commitDesigner((current) => upsertReportGroup(current, group, originalName));
    setResourceEditor(null);
    setFeedback(`Grupo "${group.name}" atualizado.`);
  };

  const moveGroup = (groupId: string, direction: -1 | 1) => {
    commitDesigner((current) => {
      const index = current.groups.findIndex((group) => group.id === groupId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.groups.length) return current;
      const groups = [...current.groups];
      [groups[index], groups[target]] = [groups[target], groups[index]];
      return { ...current, groups, bands: orderBands(current.bands, groups) };
    });
  };

  const updatePageConfig = (nextPageConfig: ReportPageConfig) => {
    const normalized = normalizePageConfig(nextPageConfig);
    commitDesigner((current) => ({ ...current, pageConfig: normalized }));
    const outsideCount = countComponentsOutsidePage(designer.bands, normalized);
    if (outsideCount > 0) {
      setFeedback(
        `${outsideCount} componente${outsideCount === 1 ? "" : "s"} ultrapassa${outsideCount === 1 ? "" : "m"} a nova largura útil da página.`
      );
    }
  };

  const confirmRemoval = () => {
    if (!pendingRemoval) return;
    if (pendingRemoval.kind === "band") {
      commitDesigner((current) => ({
        ...current,
        bands: current.bands.filter((band) => band.id !== pendingRemoval.id)
      }));
    } else if (pendingRemoval.kind === "group") {
      commitDesigner((current) => {
        const group = current.groups.find((candidate) => candidate.id === pendingRemoval.id);
        if (!group) return current;
        const removedBandIds = new Set([groupHeaderBandId(group.name), groupFooterBandId(group.name)]);
        const groups = current.groups.filter((candidate) => candidate.id !== pendingRemoval.id);
        return {
          ...current,
          groups,
          bands: orderBands(current.bands.filter((band) => !removedBandIds.has(band.id)), groups)
        };
      });
    } else {
      commitDesigner((current) => {
        const group = current.componentGroups.find((candidate) => candidate.id === pendingRemoval.id);
        if (!group) return current;
        const removeIds = new Set(group.componentIds);
        return {
          ...current,
          componentGroups: current.componentGroups.filter((candidate) => candidate.id !== pendingRemoval.id),
          bands: current.bands.map((band) =>
            band.id === group.bandId
              ? { ...band, components: band.components.filter((component) => !removeIds.has(component.id)) }
              : band
          )
        };
      });
    }
    setSelection(null);
    setFeedback(`${pendingRemoval.label} removido${pendingRemoval.kind === "band" ? "a" : ""}.`);
    setPendingRemoval(null);
  };

  const setGroupBandPresence = (groupId: string, kind: "header" | "footer", present: boolean) => {
    const group = designer.groups.find((candidate) => candidate.id === groupId);
    if (!group) return;
    const bandId = kind === "header" ? groupHeaderBandId(group.name) : groupFooterBandId(group.name);
    if (!present) {
      const band = designer.bands.find((candidate) => candidate.id === bandId);
      if (band) setPendingRemoval({ kind: "band", id: band.id, label: bandLabel(band) });
      return;
    }
    commitDesigner((current) => {
      if (current.bands.some((band) => band.id === bandId)) return current;
      const band = makeDefaultGroupBand(bandId, kind === "header" ? group.headerBand?.height : group.footerBand?.height);
      return { ...current, bands: orderBands([...current.bands, band], current.groups) };
    });
  };

  const handleDropComponent = (bandId: string, type: ReportComponentType, x: number, y: number) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    if (!band) return;
    const component = {
      ...createComponent(type, x, y, fields, parameters, variables),
      zIndex: nextZIndex(band.components)
    };

    commitDesigner((current) => ({
      ...current,
      bands: current.bands.map((candidate) =>
        candidate.id === bandId
          ? {
              ...candidate,
              components: [
                ...candidate.components,
                clampComponentToBand(component, candidate.height, contentWidth(current.pageConfig))
              ]
            }
          : candidate
      )
    }));
    setSelection({ kind: "components", items: [{ bandId, componentId: component.id }] });
    scrollToCanvasItem({ bandId, componentId: component.id });
  };

  const openComponentContextMenu = (event: ReactMouseEvent<HTMLElement>, bandId: string, componentId: string) => {
    event.preventDefault();
    event.stopPropagation();
    const alreadySelected = selectedItems.some((item) => item.bandId === bandId && item.componentId === componentId);
    const items = alreadySelected ? selectedItems : [{ bandId, componentId }];
    if (!alreadySelected) {
      setSelection({ kind: "components", items });
    }
    setContextMenu({
      kind: items.length > 1 ? "multi" : "component",
      x: event.clientX,
      y: event.clientY,
      bandId,
      componentId,
      items
    });
  };

  const openBandContextMenu = (
    event: ReactMouseEvent<HTMLElement>,
    kind: "band" | "canvas",
    bandId: string,
    localX: number,
    localY: number
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelection({ kind: "band", bandId });
    setContextMenu({
      kind,
      x: event.clientX,
      y: event.clientY,
      bandId,
      localX,
      localY
    });
  };

  const openPageContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setSelection({ kind: "page" });
    const targetBandId = selectedBand?.id ?? designer.bands.find((band) => band.enabled !== false)?.id ?? "detail";
    setContextMenu({
      kind: "canvas",
      x: event.clientX,
      y: event.clientY,
      bandId: targetBandId,
      localX: designer.pageConfig.gridSize,
      localY: designer.pageConfig.gridSize
    });
  };

  const openComponentProperties = (items: ComponentSelection[]) => {
    if (items.length > 0) {
      setSelection({ kind: "components", items });
    }
    setPropertiesCollapsed(false);
  };

  const openBandProperties = (bandId: string) => {
    setSelection({ kind: "band", bandId });
    setPropertiesCollapsed(false);
  };

  const copyStyleFromItems = (items: ComponentSelection[]) => {
    const resolved = resolveSelectedComponents(designer.bands, items)[0];
    if (!resolved) return;
    setStyleClipboard({ ...resolved.component.style });
    setFeedback("Estilo copiado.");
  };

  const pasteStyleToItems = (items: ComponentSelection[]) => {
    if (!styleClipboard) return;
    commitDesigner((current) =>
      updateSelectedComponents(current, items, (component) => ({
        ...component,
        style: { ...styleClipboard }
      }))
    );
    setFeedback("Estilo aplicado.");
  };

  const resizeSelectionItems = (items: ComponentSelection[], action: SizeAction) => {
    const reference = resolveSelectedComponents(designer.bands, items)[0]?.component;
    if (!reference || items.length < 2) return;
    commitDesigner((current) =>
      updateSelectedComponents(current, items, (component, band) => {
        if (component.locked) return component;
        const patch: Partial<ReportComponentDefinition> = {};
        if (action === "sameWidth" || action === "sameSize") patch.width = reference.width;
        if (action === "sameHeight" || action === "sameSize") patch.height = reference.height;
        return clampComponentToBand({ ...component, ...patch }, band.height, contentWidth(current.pageConfig));
      })
    );
  };

  const centerSelectionItems = (items: ComponentSelection[], axis: CenterAction) => {
    if (items.length === 0) return;
    commitDesigner((current) =>
      updateSelectedComponents(current, items, (component, band) => {
        if (component.locked) return component;
        const patch: Partial<ReportComponentDefinition> = {};
        if (axis === "horizontal") patch.x = (contentWidth(current.pageConfig) - component.width) / 2;
        if (axis === "vertical") patch.y = (band.height - component.height) / 2;
        return clampComponentToBand({ ...component, ...patch }, band.height, contentWidth(current.pageConfig));
      })
    );
  };

  const moveSelectionItemsToBand = (items: ComponentSelection[], targetBandId: string) => {
    if (items.length === 0) return;
    const nextSelection: ComponentSelection[] = [];
    commitDesigner((current) => {
      const targetBand = current.bands.find((band) => band.id === targetBandId);
      if (!targetBand) return current;
      const selectedKeys = new Set(items.map((item) => `${item.bandId}:${item.componentId}`));
      const moving = current.bands.flatMap((band) =>
        band.components
          .filter((component) => selectedKeys.has(`${band.id}:${component.id}`))
          .map((component) => cloneComponent(component))
      );
      if (moving.length === 0) return current;

      const bandsWithoutMoving = current.bands.map((band) => ({
        ...band,
        components: band.components.filter((component) => !selectedKeys.has(`${band.id}:${component.id}`))
      }));
      const targetAfterRemoval = bandsWithoutMoving.find((band) => band.id === targetBandId) ?? targetBand;
      const maxZ = nextZIndex(targetAfterRemoval.components);
      const movedComponents = moving.map((component, index) => {
        const moved = clampComponentToBand(
          { ...component, zIndex: maxZ + index },
          targetAfterRemoval.height,
          contentWidth(current.pageConfig)
        );
        nextSelection.push({ bandId: targetBandId, componentId: moved.id });
        return moved;
      });

      return {
        ...current,
        bands: bandsWithoutMoving.map((band) =>
          band.id === targetBandId ? { ...band, components: [...band.components, ...movedComponents] } : band
        )
      };
    });
    if (nextSelection.length > 0) {
      setSelection({ kind: "components", items: nextSelection });
    }
  };

  const pasteClipboardIntoBand = (targetBandId?: string) => {
    if (!targetBandId) {
      pasteClipboard();
      return;
    }
    if (clipboard.length === 0) return;
    const pastedSelection: ComponentSelection[] = [];
    commitDesigner((current) => {
      const targetBand = current.bands.find((band) => band.id === targetBandId);
      if (!targetBand) return current;
      const maxZ = nextZIndex(targetBand.components);
      const pasted = clipboard.map((item, index) => {
        const component = clampComponentToBand(
          {
            ...cloneComponent(item.component),
            id: makeId(),
            x: item.component.x + current.pageConfig.gridSize * 2,
            y: item.component.y + current.pageConfig.gridSize * 2,
            zIndex: maxZ + index
          },
          targetBand.height,
          contentWidth(current.pageConfig)
        );
        pastedSelection.push({ bandId: targetBandId, componentId: component.id });
        return component;
      });
      return {
        ...current,
        bands: current.bands.map((band) =>
          band.id === targetBandId ? { ...band, components: [...band.components, ...pasted] } : band
        )
      };
    });
    if (pastedSelection.length > 0) {
      setSelection({ kind: "components", items: pastedSelection });
    }
  };

  const selectAllComponentsInBand = (bandId: string) => {
    const band = designer.bands.find((candidate) => candidate.id === bandId);
    if (!band || band.components.length === 0) {
      setSelection({ kind: "band", bandId });
      return;
    }
    setSelection({ kind: "components", items: band.components.map((component) => ({ bandId, componentId: component.id })) });
  };

  const confirmDiscardNavigation = () => {
    if (!pendingNavigation) return;
    setIsDirty(false);
    navigate(pendingNavigation);
    setPendingNavigation(null);
  };

  const previewReport = () => {
    if (hasBandOverflowWarnings(designer)) {
      setFeedback("Há componentes ultrapassando o limite de uma ou mais Bands. O relatório será gerado mesmo assim.");
    }
    requestNavigation(`/reports/${reportId}/preview`);
  };

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.code === "Space" && !isEditingText(event.target as EventTarget)) {
        spaceDownRef.current = true;
        setIsSpaceDown(true);
      }

      if (event.target && isEditingText(event.target)) return;
      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && key === "s") {
        event.preventDefault();
        if (!saveLayout.isPending) saveLayout.mutate();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        setSelection({ kind: "page" });
        setActiveGuides([]);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && (key === "y" || (event.shiftKey && key === "z"))) {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === "c") {
        event.preventDefault();
        copySelected();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === "v") {
        event.preventDefault();
        pasteClipboard();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === "d") {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        deleteSelected();
        return;
      }

      const step = event.shiftKey ? designer.pageConfig.gridSize * 4 : designer.pageConfig.gridSize;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveSelected(-step, 0);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveSelected(step, 0);
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveSelected(0, -step);
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveSelected(0, step);
      }
    };

    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.code === "Space") {
        spaceDownRef.current = false;
        setIsSpaceDown(false);
        setIsPanning(false);
        panRef.current.active = false;
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  });

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      if (!panRef.current.active || !scrollRef.current) return;
      scrollRef.current.scrollLeft = panRef.current.scrollLeft - (event.clientX - panRef.current.x);
      scrollRef.current.scrollTop = panRef.current.scrollTop - (event.clientY - panRef.current.y);
    };
    const onMouseUp = () => {
      panRef.current.active = false;
      setIsPanning(false);
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const startPan = (event: ReactMouseEvent<HTMLElement>) => {
    if (!scrollRef.current || (!spaceDownRef.current && event.button !== 1)) {
      if (event.button === 0 && event.target === event.currentTarget) {
        setSelection({ kind: "page" });
      }
      return;
    }
    event.preventDefault();
    panRef.current = {
      active: true,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: scrollRef.current.scrollLeft,
      scrollTop: scrollRef.current.scrollTop
    };
    setIsPanning(true);
  };

  if (reportQuery.isLoading || versionQuery.isLoading) {
    return <LoadingState label="Carregando designer" />;
  }

  if (reportQuery.error || !report) {
    return <ErrorState error={reportQuery.error} title="Não foi possível carregar o designer" />;
  }

  return (
    <div
      className="fixed inset-0 z-40 grid overflow-hidden bg-canvas text-ink"
      style={{ gridTemplateRows: `${topbarCollapsed ? 44 : 64}px minmax(0, 1fr)` }}
    >
      <DesignerTopbar
        zoom={zoom}
        showGrid={showGrid}
        showGuides={showGuides}
        isDirty={isDirty}
        canUndo={canUndo}
        canRedo={canRedo}
        isSaving={saveLayout.isPending}
        collapsed={topbarCollapsed}
        onToggleCollapsed={() => setTopbarCollapsed((value) => !value)}
        onBack={() => requestNavigation(`/reports/${reportId}/edit`)}
        onPreview={previewReport}
        onReportQuery={() => setQueryModalOpen(true)}
        onSave={() => saveLayout.mutate()}
        onUndo={undo}
        onRedo={redo}
        onZoomIn={() => setZoom((value) => Math.min(2, Number((value + 0.1).toFixed(2))))}
        onZoomOut={() => setZoom((value) => Math.max(0.35, Number((value - 0.1).toFixed(2))))}
        onToggleGrid={() => updatePageConfig({ ...designer.pageConfig, showGrid: !showGrid })}
        onToggleGuides={() => {
          setActiveGuides([]);
          updatePageConfig({ ...designer.pageConfig, showGuides: !showGuides });
        }}
      />

      <div
        className="grid min-h-0 min-w-0 overflow-hidden"
        style={{
          gridTemplateColumns: `${paletteCollapsed ? 52 : 260}px minmax(0, 1fr) ${propertiesCollapsed ? 52 : 340}px`
        }}
      >
        <PaletteSidebar
          reportId={reportId}
          fields={fields}
          parameters={parameters}
          variables={variables}
          bands={designer.bands}
          groups={designer.groups}
          componentGroups={designer.componentGroups}
          selection={selection}
          activeTab={leftSidebarTab}
          onActiveTabChange={setLeftSidebarTab}
          onSelectPage={() => setSelection({ kind: "page" })}
          onSelectBand={selectBandFromInspector}
          onSelectComponent={selectComponentFromInspector}
          onSelectResource={selectResourceFromInspector}
          onCopyExpression={copyExpression}
          onDuplicateComponent={(bandId, componentId) => duplicateSelectionItems([{ bandId, componentId }])}
          onDeleteComponent={(bandId, componentId) => deleteSelectionItems([{ bandId, componentId }])}
          onPatchComponent={(bandId, componentId, patch) => patchSelectionItems([{ bandId, componentId }], patch)}
          onRenameComponent={renameComponent}
          onLayerComponent={(bandId, componentId, action) => changeLayerForItems([{ bandId, componentId }], action)}
          onCopyComponent={(bandId, componentId) => copySelectionItems([{ bandId, componentId }])}
          onCopyStyleComponent={(bandId, componentId) => copyStyleFromItems([{ bandId, componentId }])}
          onPasteStyleComponent={(bandId, componentId) => pasteStyleToItems([{ bandId, componentId }])}
          canPasteStyle={Boolean(styleClipboard)}
          onOpenComponentProperties={(bandId, componentId) => openComponentProperties([{ bandId, componentId }])}
          onAddParameter={openAddParameter}
          onEditParameter={(name) => openEditParameter(name, "edit")}
          onDuplicateParameter={(name) => openEditParameter(name, "duplicate")}
          onDeleteParameter={deleteParameter}
          onRefreshFields={() => refreshFieldsFromInspector.mutate()}
          onOpenReportQuery={() => setQueryModalOpen(true)}
          onEditField={openEditField}
          onAddVariable={openAddVariable}
          onEditVariable={(name) => openEditVariable(name, "edit")}
          onDuplicateVariable={(name) => openEditVariable(name, "duplicate")}
          onDeleteVariable={deleteVariable}
          onAddBand={(bandId) => restoreBand(bandId)}
          onRestoreDefaultBands={() => restoreDefaultBands()}
          onEditGroup={openEditGroup}
          onAddGroup={addGroup}
          onMoveGroup={moveGroup}
          onRemoveGroup={(group) =>
            setPendingRemoval({ kind: "group", id: group.id, label: `Grupo "${group.name}"` })
          }
          onSetGroupBandPresence={setGroupBandPresence}
          onSelectComponentGroup={selectComponentGroup}
          onUngroupComponentGroup={ungroupComponentGroup}
          onPatchComponentGroup={patchComponentGroup}
          onDeleteComponentGroup={deleteComponentGroup}
          onDeleteComponentGroupAndComponents={deleteComponentGroupAndComponents}
          onGroupComponentItems={groupSelectionItems}
          onAddComponentToBand={(bandId, type) => handleDropComponent(bandId, type, designer.pageConfig.gridSize, designer.pageConfig.gridSize)}
          onBandHeightChange={updateBandHeight}
          onFitBandHeightToContent={adjustBandHeightToContent}
          onBandEnabledChange={setBandEnabled}
          onRemoveBand={(band) =>
            setPendingRemoval({ kind: "band", id: band.id, label: bandLabel(band) })
          }
          collapsed={paletteCollapsed}
          onToggleCollapsed={() => setPaletteCollapsed((value) => !value)}
        />

        <main
          ref={scrollRef}
          className={cn(
            "min-w-0 overflow-auto bg-slate-200 p-8",
            isSpaceDown && "cursor-grab",
            isPanning && "cursor-grabbing"
          )}
          onMouseDown={startPan}
        >
          {feedback ? (
            <div className="mx-auto mb-4 max-w-xl rounded-md border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">
              {feedback}
            </div>
          ) : null}
          {saveLayout.error ? (
            <div className="mx-auto mb-4 max-w-xl">
              <ErrorState error={saveLayout.error} />
            </div>
          ) : null}
          <ReportCanvas
            designer={designer}
            zoom={zoom}
            showGrid={showGrid}
            showRulers={showRulers}
            snapToGrid={snapToGrid}
            selection={selection}
            activeGuides={activeGuides}
            onSelectBand={(bandId) => setSelection(bandId ? { kind: "band", bandId } : { kind: "page" })}
            onSelectComponent={selectComponent}
            onSelectionBox={selectComponentsInBand}
            onDropComponent={handleDropComponent}
            onComponentInteractionStart={beginDesignerInteraction}
            onComponentDrag={moveComponentLive}
            onComponentMoveStop={moveComponentFromDrag}
            onComponentResize={resizeComponentLive}
            onComponentResizeStop={resizeComponent}
            onBandHeightChange={updateBandHeight}
            onFitBandHeightToContent={adjustBandHeightToContent}
            onClearGuides={() => setActiveGuides([])}
            onComponentContextMenu={openComponentContextMenu}
            onBandContextMenu={(event, bandId, localX, localY) => openBandContextMenu(event, "band", bandId, localX, localY)}
            onCanvasContextMenu={(event, bandId, localX, localY) => openBandContextMenu(event, "canvas", bandId, localX, localY)}
            onPageContextMenu={openPageContextMenu}
          />
        </main>

        <PropertiesSidebar
          selectedBand={selectedBand}
          selectedComponent={selectedComponent}
          selectedComponents={selectedComponents}
          selectedResource={selectedResource}
          selectedCount={selectedComponents.length}
          selection={selection}
          fields={fields}
          parameters={parameters}
          variables={variables}
          pageConfig={designer.pageConfig}
          onPageConfigChange={updatePageConfig}
          onBandHeightChange={updateBandHeight}
          onFitBandHeightToContent={adjustBandHeightToContent}
          onBandEnabledChange={setBandEnabled}
          onBandPatch={patchBand}
          onRemoveBand={(band) =>
            setPendingRemoval({ kind: "band", id: band.id, label: bandLabel(band) })
          }
          onComponentPatch={(patch) => {
            if (!selectedComponent || selectedItems.length !== 1 || !selectedBand) return;
            patchSelectedComponents(clampComponentToBand({ ...selectedComponent, ...patch }, selectedBand.height, contentWidth(designer.pageConfig)));
          }}
          onMultiPatch={patchSelectedComponents}
          onMultiStylePatch={patchSelectedComponentStyles}
          onComponentPropsPatch={updateComponentProps}
          onComponentStylePatch={updateComponentStyle}
          canPaste={clipboard.length > 0}
          canPasteStyle={Boolean(styleClipboard)}
          onStyleReset={() => {
            if (!selectedComponent) return;
            patchSelectedComponents({ style: defaultStyle(selectedComponent.type) });
            setFeedback("Estilo restaurado.");
          }}
          onStyleCopy={() => {
            if (!selectedComponent) return;
            setStyleClipboard({ ...selectedComponent.style });
            setFeedback("Estilo copiado.");
          }}
          onStylePaste={() => {
            if (!styleClipboard) return;
            patchSelectedComponents({ style: { ...styleClipboard } });
            setFeedback("Estilo aplicado.");
          }}
          onDelete={deleteSelected}
          onDuplicate={duplicateSelected}
          onCopy={copySelected}
          onPaste={pasteClipboard}
          onLayer={changeLayer}
          onCopyExpression={copyExpression}
          collapsed={propertiesCollapsed}
          onToggleCollapsed={() => setPropertiesCollapsed((value) => !value)}
        />
      </div>

      {pendingNavigation ? (
        <UnsavedChangesModal
          onCancel={() => setPendingNavigation(null)}
          onDiscard={confirmDiscardNavigation}
        />
      ) : null}
      {pendingRemoval ? (
        <RemovalConfirmationModal
          target={pendingRemoval.label}
          detail={
            pendingRemoval.kind === "band"
              ? "Todos os componentes desta Band também serão removidos."
              : pendingRemoval.kind === "group"
                ? "As Bands de cabeçalho e rodapé do grupo, com seus componentes, também serão removidas."
                : "Os componentes agrupados também serão removidos da Band."
          }
          onCancel={() => setPendingRemoval(null)}
          onConfirm={confirmRemoval}
        />
      ) : null}
      {queryModalOpen ? (
        <ReportQueryModal
          report={report}
          sqlText={versionQuery.data?.sqlText ?? report.currentVersion?.sqlText ?? report.sql ?? ""}
          parameters={parameters}
          fields={fields}
          variables={variables}
          isSaving={saveReportQuery.isPending}
          saveError={saveReportQuery.error}
          onCancel={() => setQueryModalOpen(false)}
          onSave={(input) => saveReportQuery.mutateAsync(input)}
        />
      ) : null}
      {resourceEditor?.kind === "parameter" ? (
        <ParameterEditorModal
          state={resourceEditor}
          parameters={parameters}
          sqlText={versionQuery.data?.sqlText ?? report.currentVersion?.sqlText ?? report.sql ?? ""}
          onCancel={() => setResourceEditor(null)}
          onSave={saveParameterFromEditor}
        />
      ) : null}
      {resourceEditor?.kind === "field" ? (
        <FieldEditorModal
          field={resourceEditor.field}
          onCancel={() => setResourceEditor(null)}
          onSave={saveFieldFromEditor}
        />
      ) : null}
      {resourceEditor?.kind === "variable" ? (
        <VariableEditorModal
          state={resourceEditor}
          variables={variables}
          fields={fields}
          groups={designer.groups}
          onCancel={() => setResourceEditor(null)}
          onSave={saveVariableFromEditor}
        />
      ) : null}
      {resourceEditor?.kind === "group" ? (
        <GroupEditorModal
          state={resourceEditor}
          groups={designer.groups}
          fields={fields}
          onCancel={() => setResourceEditor(null)}
          onSave={saveGroupFromEditor}
        />
      ) : null}
      {contextMenu ? (
        <DesignerContextMenu
          menu={contextMenu}
          designer={designer}
          clipboardCount={clipboard.length}
          canPasteStyle={Boolean(styleClipboard)}
          onClose={() => setContextMenu(null)}
          onEditProperties={openComponentProperties}
          onBandProperties={openBandProperties}
          onDuplicate={duplicateSelectionItems}
          onDelete={deleteSelectionItems}
          onCopy={copySelectionItems}
          onPatchItems={patchSelectionItems}
          onCopyStyle={copyStyleFromItems}
          onPasteStyle={pasteStyleToItems}
          onLayer={changeLayerForItems}
          onAlign={alignSelectionItems}
          onSize={resizeSelectionItems}
          onCenter={centerSelectionItems}
          onMoveToBand={moveSelectionItemsToBand}
          onGroupItems={groupSelectionItems}
          onUngroupComponentGroup={ungroupComponentGroup}
          onAddComponent={(bandId, type, x, y) => handleDropComponent(bandId, type, x, y)}
          onPasteToBand={pasteClipboardIntoBand}
          onSelectAllInBand={selectAllComponentsInBand}
          onBandHeight={openBandProperties}
          onFitBandHeightToContent={adjustBandHeightToContent}
          onBandEnabledChange={setBandEnabled}
          onRemoveBand={(band) => setPendingRemoval({ kind: "band", id: band.id, label: bandLabel(band) })}
          onRestoreBand={restoreBand}
        />
      ) : null}
    </div>
  );
}

function DesignerTopbar({
  zoom,
  showGrid,
  showGuides,
  isDirty,
  canUndo,
  canRedo,
  isSaving,
  collapsed,
  onToggleCollapsed,
  onBack,
  onPreview,
  onReportQuery,
  onSave,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onToggleGrid,
  onToggleGuides,
}: {
  zoom: number;
  showGrid: boolean;
  showGuides: boolean;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isSaving: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onBack: () => void;
  onPreview: () => void;
  onReportQuery: () => void;
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleGrid: () => void;
  onToggleGuides: () => void;
}) {
  if (collapsed) {
    return (
      <header className="flex min-w-0 items-center justify-between border-b border-line bg-white px-3">
        <div className="flex items-center gap-2">
          <Button type="button" className="h-8 px-3" onClick={onSave} disabled={isSaving}>
            <Save size={15} />
            {isSaving ? "Salvando..." : "Salvar"}
          </Button>
          <Button type="button" variant="secondary" className="h-8 px-3" onClick={onPreview}>
            <Eye size={15} />
            Preview
          </Button>
          <Button type="button" variant="secondary" className="h-8 px-3" onClick={onReportQuery}>
            <Braces size={15} />
            Query
          </Button>
          {isDirty ? <span className="text-xs font-semibold text-amber-700">Alterações não salvas</span> : null}
        </div>
        <Button type="button" variant="ghost" className="h-8 px-2" onClick={onToggleCollapsed} title="Expandir menu superior">
          <ChevronsDown size={17} />
        </Button>
      </header>
    );
  }

  return (
    <header className="flex min-w-0 items-stretch border-b border-line bg-white">
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3 overflow-x-auto px-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" className="h-9 px-3" onClick={onBack}>
            <ArrowLeft size={16} />
            Voltar
          </Button>
          <Button type="button" className="h-9 px-3" onClick={onSave} disabled={isSaving}>
            <Save size={16} />
            {isSaving ? "Salvando..." : "Salvar"}
          </Button>
          <Button type="button" variant="secondary" className="h-9 px-3" onClick={onPreview}>
            <Eye size={16} />
            Preview
          </Button>
          <Button type="button" variant="secondary" className="h-9 px-3" onClick={onReportQuery}>
            <Braces size={16} />
            Report Query
          </Button>
          {isDirty ? <span className="whitespace-nowrap rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">Alterações não salvas</span> : null}
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" className="h-9 px-2" onClick={onUndo} disabled={!canUndo} title="Desfazer">
            <Undo2 size={16} />
          </Button>
          <Button type="button" variant="ghost" className="h-9 px-2" onClick={onRedo} disabled={!canRedo} title="Refazer">
            <Redo2 size={16} />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" className="h-9 px-2" onClick={onZoomOut} title="Zoom -">
            <Minus size={16} />
          </Button>
          <span className="w-14 text-center text-sm font-semibold text-muted">{Math.round(zoom * 100)}%</span>
          <Button type="button" variant="secondary" className="h-9 px-2" onClick={onZoomIn} title="Zoom +">
            <Plus size={16} />
          </Button>
          <Button
            type="button"
            className="h-9 px-3"
            variant={showGrid ? "primary" : "secondary"}
            onClick={onToggleGrid}
            title="Mostrar grade"
            aria-pressed={showGrid}
          >
            <Grid3X3 size={16} />
            Grid
          </Button>
          <Button
            type="button"
            className="h-9 px-3"
            variant={showGuides ? "primary" : "secondary"}
            onClick={onToggleGuides}
            title="Mostrar guias de alinhamento"
            aria-pressed={showGuides}
          >
            Guias
          </Button>
        </div>
      </div>
      <Button type="button" variant="ghost" className="m-2 h-9 shrink-0 border border-line px-2" onClick={onToggleCollapsed} title="Minimizar menu superior">
        <ChevronsUp size={17} />
      </Button>
    </header>
  );
}

function DesignerContextMenu({
  menu,
  designer,
  clipboardCount,
  canPasteStyle,
  onClose,
  onEditProperties,
  onBandProperties,
  onDuplicate,
  onDelete,
  onCopy,
  onPatchItems,
  onCopyStyle,
  onPasteStyle,
  onLayer,
  onAlign,
  onSize,
  onCenter,
  onMoveToBand,
  onGroupItems,
  onUngroupComponentGroup,
  onAddComponent,
  onPasteToBand,
  onSelectAllInBand,
  onBandHeight,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onRemoveBand,
  onRestoreBand
}: {
  menu: ContextMenuState;
  designer: DesignerLayout;
  clipboardCount: number;
  canPasteStyle: boolean;
  onClose: () => void;
  onEditProperties: (items: ComponentSelection[]) => void;
  onBandProperties: (bandId: string) => void;
  onDuplicate: (items: ComponentSelection[]) => void;
  onDelete: (items: ComponentSelection[]) => void;
  onCopy: (items: ComponentSelection[]) => void;
  onPatchItems: (items: ComponentSelection[], patch: Partial<ReportComponentDefinition>) => void;
  onCopyStyle: (items: ComponentSelection[]) => void;
  onPasteStyle: (items: ComponentSelection[]) => void;
  onLayer: (items: ComponentSelection[], action: LayerAction) => void;
  onAlign: (items: ComponentSelection[], action: AlignmentAction) => void;
  onSize: (items: ComponentSelection[], action: SizeAction) => void;
  onCenter: (items: ComponentSelection[], axis: CenterAction) => void;
  onMoveToBand: (items: ComponentSelection[], bandId: string) => void;
  onGroupItems: (items: ComponentSelection[]) => void;
  onUngroupComponentGroup: (groupId: string) => void;
  onAddComponent: (bandId: string, type: ReportComponentType, x: number, y: number) => void;
  onPasteToBand: (bandId?: string) => void;
  onSelectAllInBand: (bandId: string) => void;
  onBandHeight: (bandId: string) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
  onRestoreBand: (bandId: string) => void;
}) {
  const menuPositionKey = `${menu.kind}:${menu.x}:${menu.y}:${clipboardCount}:${designer.bands.length}`;
  const { ref: menuRef, position, ready } = useMeasuredContextMenuPosition(menu.x, menu.y, menuPositionKey);
  const band = designer.bands.find((candidate) => candidate.id === menu.bandId);
  const visibleBands = designer.bands.filter((candidate) => candidate.enabled !== false && isBandVisibleForGroups(candidate, designer.groups));
  const componentItems = menu.kind === "component" || menu.kind === "multi" ? menu.items : [];
  const resolvedComponents = resolveSelectedComponents(designer.bands, componentItems);
  const firstComponent = resolvedComponents[0]?.component;
  const allLocked = resolvedComponents.length > 0 && resolvedComponents.every(({ component }) => component.locked);
  const anyLocked = resolvedComponents.some(({ component }) => component.locked);
  const allHidden = resolvedComponents.length > 0 && resolvedComponents.every(({ component }) => component.visible === false);
  const anyHidden = resolvedComponents.some(({ component }) => component.visible === false);
  const alignmentDisabled = componentItems.length === 0 || !areReportSelectionsAlignable(componentItems);
  const alignmentDisabledReason = !areReportSelectionsAlignable(componentItems)
    ? "Selecione componentes da mesma Band para alinhar."
    : undefined;
  const selectedComponentGroup = findComponentGroupForSelection(designer.componentGroups, componentItems);
  const canGroupItems = componentItems.length > 1 && areReportSelectionsAlignable(componentItems);
  const groupDisabledReason = !areReportSelectionsAlignable(componentItems)
    ? "Só é possível agrupar componentes da mesma Band."
    : componentItems.length < 2
      ? "Selecione pelo menos dois componentes."
      : undefined;
  const canSizeSelection = componentItems.length > 1;
  const run = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-[9997]" onMouseDown={onClose} onContextMenu={(event) => event.preventDefault()} />
      <div
        ref={menuRef}
        className="fixed z-[9998] max-h-[calc(100vh-16px)] w-[280px] overflow-auto rounded-md border border-slate-300 bg-white py-2 text-sm shadow-2xl"
        style={{ left: position.left, top: position.top, visibility: ready ? "visible" : "hidden" }}
        onMouseDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
      >
        {menu.kind === "component" ? (
          <>
            <ContextMenuTitle>{componentMenuTitle(firstComponent)}</ContextMenuTitle>
            <ContextMenuButton label="Edit Properties" onSelect={() => run(() => onEditProperties(componentItems))} />
            <ContextMenuButton label="Duplicate" onSelect={() => run(() => onDuplicate(componentItems))} />
            <ContextMenuButton label="Delete" danger onSelect={() => run(() => onDelete(componentItems))} />
            <ContextMenuButton label="Copy" onSelect={() => run(() => onCopy(componentItems))} />
            <ContextMenuButton
              label={`Paste${clipboardCount ? ` (${clipboardCount})` : ""}`}
              disabled={clipboardCount === 0}
              title={clipboardCount === 0 ? "Copie um componente antes de colar." : undefined}
              onSelect={() => run(() => onPasteToBand(menu.bandId))}
            />
            <ContextMenuButton label="Copy Style" onSelect={() => run(() => onCopyStyle(componentItems))} />
            <ContextMenuButton label="Paste Style" disabled={!canPasteStyle} title={!canPasteStyle ? "Copie o estilo de um componente antes de colar." : undefined} onSelect={() => run(() => onPasteStyle(componentItems))} />
            <ContextMenuSubmenu title="Layers">
              <ContextMenuButton label="Bring to Front" onSelect={() => run(() => onLayer(componentItems, "front"))} />
              <ContextMenuButton label="Send to Back" onSelect={() => run(() => onLayer(componentItems, "back"))} />
              <ContextMenuButton label="Bring Forward" onSelect={() => run(() => onLayer(componentItems, "forward"))} />
              <ContextMenuButton label="Send Backward" onSelect={() => run(() => onLayer(componentItems, "backward"))} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="State">
              <ContextMenuButton label="Lock" disabled={allLocked} title={allLocked ? "O componente já está bloqueado." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { locked: true }))} />
              <ContextMenuButton label="Unlock" disabled={!anyLocked} title={!anyLocked ? "O componente já está desbloqueado." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { locked: false }))} />
              <ContextMenuButton label="Hide" disabled={allHidden} title={allHidden ? "O componente já está oculto." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { visible: false }))} />
              <ContextMenuButton label="Show" disabled={!anyHidden} title={!anyHidden ? "O componente já está visível." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { visible: true }))} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="Align">
              <AlignmentMenuItems disabled={alignmentDisabled} disabledReason={alignmentDisabledReason} items={componentItems} onRun={run} onAlign={onAlign} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="Size">
              <SizeMenuItems disabled={!canSizeSelection} disabledReason="Selecione ao menos dois componentes." items={componentItems} onRun={run} onSize={onSize} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="Position">
              <ContextMenuButton label="Center in Band Horizontally" onSelect={() => run(() => onCenter(componentItems, "horizontal"))} />
              <ContextMenuButton label="Center in Band Vertically" onSelect={() => run(() => onCenter(componentItems, "vertical"))} />
              <ContextMenuSubmenu title="Move to Band...">
                {visibleBands.map((targetBand) => (
                  <ContextMenuButton
                    key={targetBand.id}
                    label={bandLabel(targetBand)}
                    disabled={targetBand.id === menu.bandId}
                    title={targetBand.id === menu.bandId ? "O componente já está nesta Band." : undefined}
                    onSelect={() => run(() => onMoveToBand(componentItems, targetBand.id))}
                  />
                ))}
              </ContextMenuSubmenu>
            </ContextMenuSubmenu>
          </>
        ) : null}

        {menu.kind === "multi" ? (
          <>
            <ContextMenuTitle>{componentItems.length} componentes selecionados</ContextMenuTitle>
            <ContextMenuSubmenu title="Align">
              <AlignmentMenuItems disabled={alignmentDisabled} disabledReason={alignmentDisabledReason} items={componentItems} onRun={run} onAlign={onAlign} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="Size">
              <SizeMenuItems items={componentItems} onRun={run} onSize={onSize} />
            </ContextMenuSubmenu>
            {selectedComponentGroup ? (
              <ContextMenuButton label="Ungroup" onSelect={() => run(() => onUngroupComponentGroup(selectedComponentGroup.id))} />
            ) : (
              <ContextMenuButton
                label="Group"
                disabled={!canGroupItems}
                title={groupDisabledReason}
                onSelect={() => run(() => onGroupItems(componentItems))}
              />
            )}
            <ContextMenuButton label="Duplicate" onSelect={() => run(() => onDuplicate(componentItems))} />
            <ContextMenuButton label="Delete" danger onSelect={() => run(() => onDelete(componentItems))} />
            <ContextMenuButton label="Copy" onSelect={() => run(() => onCopy(componentItems))} />
            <ContextMenuButton
              label={`Paste${clipboardCount ? ` (${clipboardCount})` : ""}`}
              disabled={clipboardCount === 0}
              title={clipboardCount === 0 ? "Copie um componente antes de colar." : undefined}
              onSelect={() => run(() => onPasteToBand(menu.bandId))}
            />
            <ContextMenuButton label="Copy Style" onSelect={() => run(() => onCopyStyle(componentItems))} />
            <ContextMenuButton label="Paste Style" disabled={!canPasteStyle} title={!canPasteStyle ? "Copie o estilo de um componente antes de colar." : undefined} onSelect={() => run(() => onPasteStyle(componentItems))} />
            <ContextMenuButton label="Lock" disabled={allLocked} title={allLocked ? "Todos os componentes selecionados já estão bloqueados." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { locked: true }))} />
            <ContextMenuButton label="Unlock" disabled={!anyLocked} title={!anyLocked ? "Nenhum componente selecionado está bloqueado." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { locked: false }))} />
            <ContextMenuButton label="Hide" disabled={allHidden} title={allHidden ? "Todos os componentes selecionados já estão ocultos." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { visible: false }))} />
            <ContextMenuButton label="Show" disabled={!anyHidden} title={!anyHidden ? "Nenhum componente selecionado está oculto." : undefined} onSelect={() => run(() => onPatchItems(componentItems, { visible: true }))} />
            <ContextMenuSubmenu title="Layers">
              <ContextMenuButton label="Bring to Front" onSelect={() => run(() => onLayer(componentItems, "front"))} />
              <ContextMenuButton label="Send to Back" onSelect={() => run(() => onLayer(componentItems, "back"))} />
              <ContextMenuButton label="Bring Forward" onSelect={() => run(() => onLayer(componentItems, "forward"))} />
              <ContextMenuButton label="Send Backward" onSelect={() => run(() => onLayer(componentItems, "backward"))} />
            </ContextMenuSubmenu>
            <ContextMenuSubmenu title="Position">
              <ContextMenuButton label="Center in Band Horizontally" onSelect={() => run(() => onCenter(componentItems, "horizontal"))} />
              <ContextMenuButton label="Center in Band Vertically" onSelect={() => run(() => onCenter(componentItems, "vertical"))} />
              <ContextMenuSubmenu title="Move to Band...">
                {visibleBands.map((targetBand) => (
                  <ContextMenuButton
                    key={targetBand.id}
                    label={bandLabel(targetBand)}
                    disabled={targetBand.id === menu.bandId}
                    title={targetBand.id === menu.bandId ? "Os componentes já estão nesta Band." : undefined}
                    onSelect={() => run(() => onMoveToBand(componentItems, targetBand.id))}
                  />
                ))}
              </ContextMenuSubmenu>
            </ContextMenuSubmenu>
          </>
        ) : null}

        {menu.kind === "band" && band ? (
          <>
            <ContextMenuTitle>{bandLabel(band)}</ContextMenuTitle>
            <ContextMenuButton label="Band Properties" onSelect={() => run(() => onBandProperties(band.id))} />
            <ContextMenuSubmenu title="Add Component">
              {contextComponentTypes.map((type) => (
                <ContextMenuButton
                  key={type}
                  label={componentLabels[type] ?? type}
                  onSelect={() => run(() => onAddComponent(band.id, type, menu.localX, menu.localY))}
                />
              ))}
            </ContextMenuSubmenu>
            <ContextMenuButton label={`Paste${clipboardCount ? ` (${clipboardCount})` : ""}`} disabled={clipboardCount === 0} title={clipboardCount === 0 ? "Copie um componente antes de colar." : undefined} onSelect={() => run(() => onPasteToBand(band.id))} />
            <ContextMenuButton label="Band Height" onSelect={() => run(() => onBandHeight(band.id))} />
            <ContextMenuButton label="Adjust Height to Content" onSelect={() => run(() => onFitBandHeightToContent(band.id))} />
            <ContextMenuButton label="Hide Band" disabled={band.id === "detail" || band.enabled === false} title={band.id === "detail" ? "A Detail Band é obrigatória." : band.enabled === false ? "A Band já está oculta." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, false))} />
            <ContextMenuButton label="Show Band" disabled={band.enabled !== false} title={band.enabled !== false ? "A Band já está visível." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, true))} />
            <ContextMenuButton label="Remove Band" danger disabled={!isRemovableBand(band)} title={!isRemovableBand(band) ? "Esta Band não pode ser removida." : undefined} onSelect={() => run(() => onRemoveBand(band))} />
            <ContextMenuButton
              label="Restore Default Band"
              disabled={band.enabled !== false || !DEFAULT_REPORT_BANDS.some((candidate) => candidate.id === band.id)}
              title={
                !DEFAULT_REPORT_BANDS.some((candidate) => candidate.id === band.id)
                  ? "Bands de grupo são restauradas pelo menu do grupo."
                  : band.enabled !== false
                    ? "A Band já está ativa."
                    : undefined
              }
              onSelect={() => run(() => onRestoreBand(band.id))}
            />
          </>
        ) : null}

        {menu.kind === "canvas" && band ? (
          <>
            <ContextMenuTitle>Área vazia - {bandLabel(band)}</ContextMenuTitle>
            <ContextMenuButton label={`Paste${clipboardCount ? ` (${clipboardCount})` : ""}`} disabled={clipboardCount === 0} title={clipboardCount === 0 ? "Copie um componente antes de colar." : undefined} onSelect={() => run(() => onPasteToBand(band.id))} />
            <ContextMenuSubmenu title="Add Component">
              {contextComponentTypes.map((type) => (
                <ContextMenuButton
                  key={type}
                  label={componentLabels[type] ?? type}
                  onSelect={() => run(() => onAddComponent(band.id, type, menu.localX, menu.localY))}
                />
              ))}
            </ContextMenuSubmenu>
            <ContextMenuButton label="Select All Components in Band" disabled={band.components.length === 0} title={band.components.length === 0 ? "A Band não possui componentes." : undefined} onSelect={() => run(() => onSelectAllInBand(band.id))} />
            <ContextMenuButton label="Band Properties" onSelect={() => run(() => onBandProperties(band.id))} />
            <ContextMenuButton label="Band Height" onSelect={() => run(() => onBandHeight(band.id))} />
            <ContextMenuButton label="Adjust Height to Content" onSelect={() => run(() => onFitBandHeightToContent(band.id))} />
            <ContextMenuButton label="Hide Band" disabled={band.id === "detail" || band.enabled === false} title={band.id === "detail" ? "A Detail Band é obrigatória." : band.enabled === false ? "A Band já está oculta." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, false))} />
            <ContextMenuButton label="Show Band" disabled={band.enabled !== false} title={band.enabled !== false ? "A Band já está visível." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, true))} />
            <ContextMenuButton label="Remove Band" danger disabled={!isRemovableBand(band)} title={!isRemovableBand(band) ? "Esta Band não pode ser removida." : undefined} onSelect={() => run(() => onRemoveBand(band))} />
          </>
        ) : null}
      </div>
    </>
  );
}

function AlignmentMenuItems({
  items,
  disabled = false,
  disabledReason,
  onRun,
  onAlign
}: {
  items: ComponentSelection[];
  disabled?: boolean;
  disabledReason?: string;
  onRun: (action: () => void) => void;
  onAlign: (items: ComponentSelection[], action: AlignmentAction) => void;
}) {
  const title = disabled ? disabledReason : undefined;
  return (
    <>
      <ContextMenuButton label="Align Left" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "left"))} />
      <ContextMenuButton label="Align Center" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "centerH"))} />
      <ContextMenuButton label="Align Right" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "right"))} />
      <ContextMenuButton label="Align Top" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "top"))} />
      <ContextMenuButton label="Align Middle" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "centerV"))} />
      <ContextMenuButton label="Align Bottom" disabled={disabled} title={title} onSelect={() => onRun(() => onAlign(items, "bottom"))} />
      <ContextMenuButton label="Distribute Horizontally" disabled={disabled || items.length < 3} title={title ?? (items.length < 3 ? "Selecione ao menos três componentes." : undefined)} onSelect={() => onRun(() => onAlign(items, "distributeH"))} />
      <ContextMenuButton label="Distribute Vertically" disabled={disabled || items.length < 3} title={title ?? (items.length < 3 ? "Selecione ao menos três componentes." : undefined)} onSelect={() => onRun(() => onAlign(items, "distributeV"))} />
    </>
  );
}

function SizeMenuItems({
  items,
  disabled = false,
  disabledReason,
  onRun,
  onSize
}: {
  items: ComponentSelection[];
  disabled?: boolean;
  disabledReason?: string;
  onRun: (action: () => void) => void;
  onSize: (items: ComponentSelection[], action: SizeAction) => void;
}) {
  return (
    <>
      <ContextMenuButton label="Same Width" disabled={disabled} title={disabledReason} onSelect={() => onRun(() => onSize(items, "sameWidth"))} />
      <ContextMenuButton label="Same Height" disabled={disabled} title={disabledReason} onSelect={() => onRun(() => onSize(items, "sameHeight"))} />
      <ContextMenuButton label="Same Size" disabled={disabled} title={disabledReason} onSelect={() => onRun(() => onSize(items, "sameSize"))} />
    </>
  );
}

function ContextMenuTitle({ children }: { children: React.ReactNode }) {
  return <div className="border-b border-line px-3 pb-2 text-xs font-bold uppercase tracking-wide text-muted">{children}</div>;
}

function ContextMenuSubmenu({ title, children }: { title: string; children: React.ReactNode }) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const triggerRect = triggerRef.current?.getBoundingClientRect();
      const panelRect = panelRef.current?.getBoundingClientRect();
      if (!triggerRect || !panelRect) return;
      setPosition(contextSubmenuPosition(triggerRect, panelRect.width, panelRect.height));
      setReady(true);
    };

    setReady(false);
    const frame = globalThis.requestAnimationFrame?.(updatePosition) ?? window.setTimeout(updatePosition, 0);
    globalThis.addEventListener?.("resize", updatePosition);
    return () => {
      if (typeof frame === "number") {
        globalThis.cancelAnimationFrame?.(frame);
        globalThis.clearTimeout?.(frame);
      }
      globalThis.removeEventListener?.("resize", updatePosition);
    };
  }, [open]);

  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        ref={triggerRef}
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-ink transition hover:bg-slate-100"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
      >
        <span className="truncate">{title}</span>
        <ChevronDown size={14} className="-rotate-90 text-slate-400" />
      </button>
      {open ? (
        <div
          ref={panelRef}
          className="fixed z-[9999] min-w-[220px] max-w-[320px] overflow-y-auto rounded-md border border-slate-300 bg-white py-2 text-sm shadow-2xl"
          style={{
            left: position.left,
            top: position.top,
            maxHeight: `calc(100vh - ${contextMenuViewportMargin * 2}px)`,
            visibility: ready ? "visible" : "hidden"
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

function ContextMenuButton({
  label,
  disabled = false,
  danger = false,
  title,
  onSelect
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  title?: string;
  onSelect?: () => void;
}) {
  const button = (
    <button
      type="button"
      title={disabled ? undefined : title}
      disabled={disabled}
      className={cn(
        "flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition",
        disabled && "cursor-not-allowed text-slate-300",
        !disabled && danger && "text-red-700 hover:bg-red-50",
        !disabled && !danger && "text-ink hover:bg-slate-100"
      )}
      onClick={() => {
        if (!disabled) onSelect?.();
      }}
    >
      <span className="truncate">{label}</span>
    </button>
  );

  return disabled && title ? <div title={title}>{button}</div> : button;
}

function PaletteSidebar({
  reportId,
  fields,
  parameters,
  variables,
  bands,
  groups,
  componentGroups,
  selection,
  activeTab,
  onActiveTabChange,
  onSelectPage,
  onSelectBand,
  onSelectComponent,
  onSelectResource,
  onCopyExpression,
  onDuplicateComponent,
  onDeleteComponent,
  onPatchComponent,
  onRenameComponent,
  onLayerComponent,
  onCopyComponent,
  onCopyStyleComponent,
  onPasteStyleComponent,
  canPasteStyle,
  onOpenComponentProperties,
  onAddParameter,
  onEditParameter,
  onDuplicateParameter,
  onDeleteParameter,
  onRefreshFields,
  onOpenReportQuery,
  onEditField,
  onAddVariable,
  onEditVariable,
  onDuplicateVariable,
  onDeleteVariable,
  onAddBand,
  onRestoreDefaultBands,
  onEditGroup,
  onAddGroup,
  onMoveGroup,
  onRemoveGroup,
  onSetGroupBandPresence,
  onSelectComponentGroup,
  onUngroupComponentGroup,
  onPatchComponentGroup,
  onDeleteComponentGroup,
  onDeleteComponentGroupAndComponents,
  onGroupComponentItems,
  onAddComponentToBand,
  onBandHeightChange,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onRemoveBand,
  collapsed,
  onToggleCollapsed
}: {
  reportId: string;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  bands: ReportBandDefinition[];
  groups: ReportGroup[];
  componentGroups: ReportComponentGroupDefinition[];
  selection: Selection;
  activeTab: LeftSidebarTab;
  onActiveTabChange: (tab: LeftSidebarTab) => void;
  onSelectPage: () => void;
  onSelectBand: (bandId: string) => void;
  onSelectComponent: (bandId: string, componentId: string, additive: boolean) => void;
  onSelectResource: (resourceType: ResourceSelectionType, name: string) => void;
  onCopyExpression: (expression: string) => void;
  onDuplicateComponent: (bandId: string, componentId: string) => void;
  onDeleteComponent: (bandId: string, componentId: string) => void;
  onPatchComponent: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onRenameComponent: (bandId: string, componentId: string, value: string) => void;
  onLayerComponent: (bandId: string, componentId: string, action: LayerAction) => void;
  onCopyComponent: (bandId: string, componentId: string) => void;
  onCopyStyleComponent: (bandId: string, componentId: string) => void;
  onPasteStyleComponent: (bandId: string, componentId: string) => void;
  canPasteStyle: boolean;
  onOpenComponentProperties: (bandId: string, componentId: string) => void;
  onAddParameter: () => void;
  onEditParameter: (name: string) => void;
  onDuplicateParameter: (name: string) => void;
  onDeleteParameter: (name: string) => void;
  onRefreshFields: () => void;
  onOpenReportQuery: () => void;
  onEditField: (name: string) => void;
  onAddVariable: () => void;
  onEditVariable: (name: string) => void;
  onDuplicateVariable: (name: string) => void;
  onDeleteVariable: (name: string) => void;
  onAddBand: (bandId: string) => void;
  onRestoreDefaultBands: () => void;
  onEditGroup: (groupId: string) => void;
  onAddGroup: () => void;
  onMoveGroup: (groupId: string, direction: -1 | 1) => void;
  onRemoveGroup: (group: ReportGroup) => void;
  onSetGroupBandPresence: (groupId: string, kind: "header" | "footer", present: boolean) => void;
  onSelectComponentGroup: (groupId: string) => void;
  onUngroupComponentGroup: (groupId: string) => void;
  onPatchComponentGroup: (groupId: string, patch: Partial<ReportComponentGroupDefinition>) => void;
  onDeleteComponentGroup: (groupId: string) => void;
  onDeleteComponentGroupAndComponents: (groupId: string) => void;
  onGroupComponentItems: (items: ComponentSelection[]) => void;
  onAddComponentToBand: (bandId: string, type: ReportComponentType) => void;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const [expandedInspectorNodes, setExpandedInspectorNodes] = useState<Set<string>>(() => loadInspectorExpandedNodes(reportId));

  useEffect(() => {
    saveInspectorExpandedNodes(reportId, expandedInspectorNodes);
  }, [reportId, expandedInspectorNodes]);

  useEffect(() => {
    setExpandedInspectorNodes(loadInspectorExpandedNodes(reportId));
  }, [reportId]);

  useEffect(() => {
    const path = inspectorPathForSelection(selection, groups, componentGroups);
    if (path.length === 0) return;
    setExpandedInspectorNodes((current) => {
      const next = new Set(current);
      for (const nodeId of path) next.add(nodeId);
      return next;
    });
  }, [selection, groups, componentGroups]);

  const toggleInspectorNode = (nodeId: string) => {
    setExpandedInspectorNodes((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  if (collapsed) {
    return (
      <aside className="min-h-0 overflow-y-auto overflow-x-hidden border-r border-line bg-white px-1.5 py-3">
        <Button type="button" variant="ghost" className="mb-3 h-9 w-9 px-0" onClick={onToggleCollapsed} title="Expandir Paleta">
          <PanelLeftOpen size={17} />
        </Button>
        <div className="mb-3 grid gap-1.5">
          <Button
            type="button"
            variant={activeTab === "palette" ? "primary" : "secondary"}
            className="h-9 w-9 px-0"
            onClick={() => onActiveTabChange("palette")}
            title="Palette"
          >
            <Grid3X3 size={15} />
          </Button>
          <Button
            type="button"
            variant={activeTab === "inspector" ? "primary" : "secondary"}
            className="h-9 w-9 px-0"
            onClick={() => onActiveTabChange("inspector")}
            title="Report Inspector"
          >
            <FileStack size={15} />
          </Button>
        </div>
        {activeTab === "palette" ? (
          <div className="grid gap-1.5">
            {palette.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.type}
                  draggable
                  title={item.label}
                  onDragStart={(event) => event.dataTransfer.setData("application/x-report-component", item.type)}
                  className="grid h-9 w-9 cursor-grab place-items-center rounded-md border border-line text-accent hover:bg-slate-50"
                >
                  <Icon size={16} />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid h-9 w-9 place-items-center rounded-md border border-line text-muted" title="Report Inspector">
            <FileStack size={16} />
          </div>
        )}
      </aside>
    );
  }

  return (
    <aside className="min-h-0 min-w-0 overflow-y-auto overflow-x-hidden border-r border-line bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase text-muted">{activeTab === "palette" ? "Palette" : "Report Inspector"}</span>
        <Button type="button" variant="ghost" className="h-8 px-2" onClick={onToggleCollapsed} title="Minimizar Paleta">
          <PanelLeftClose size={16} />
        </Button>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-md bg-slate-100 p-1">
        <Button
          type="button"
          variant={activeTab === "palette" ? "primary" : "ghost"}
          className="h-8 px-2 text-xs"
          onClick={() => onActiveTabChange("palette")}
        >
          Palette
        </Button>
        <Button
          type="button"
          variant={activeTab === "inspector" ? "primary" : "ghost"}
          className="h-8 px-2 text-xs"
          onClick={() => onActiveTabChange("inspector")}
        >
          Inspector
        </Button>
      </div>
      {activeTab === "inspector" ? (
        <ReportInspector
          fields={fields}
          parameters={parameters}
          variables={variables}
          bands={bands}
          groups={groups}
          componentGroups={componentGroups}
          selection={selection}
          expandedNodes={expandedInspectorNodes}
          onToggleNode={toggleInspectorNode}
          onSelectPage={onSelectPage}
          onSelectBand={onSelectBand}
          onSelectComponent={onSelectComponent}
          onSelectResource={onSelectResource}
          onCopyExpression={onCopyExpression}
          onDuplicateComponent={onDuplicateComponent}
          onDeleteComponent={onDeleteComponent}
          onPatchComponent={onPatchComponent}
          onRenameComponent={onRenameComponent}
          onLayerComponent={onLayerComponent}
          onCopyComponent={onCopyComponent}
          onCopyStyleComponent={onCopyStyleComponent}
          onPasteStyleComponent={onPasteStyleComponent}
          canPasteStyle={canPasteStyle}
          onOpenComponentProperties={onOpenComponentProperties}
          onAddParameter={onAddParameter}
          onEditParameter={onEditParameter}
          onDuplicateParameter={onDuplicateParameter}
          onDeleteParameter={onDeleteParameter}
          onRefreshFields={onRefreshFields}
          onOpenReportQuery={onOpenReportQuery}
          onEditField={onEditField}
          onAddVariable={onAddVariable}
          onEditVariable={onEditVariable}
          onDuplicateVariable={onDuplicateVariable}
          onDeleteVariable={onDeleteVariable}
          onAddBand={onAddBand}
          onRestoreDefaultBands={onRestoreDefaultBands}
          onEditGroup={onEditGroup}
          onAddGroup={onAddGroup}
          onMoveGroup={onMoveGroup}
          onRemoveGroup={onRemoveGroup}
          onSetGroupBandPresence={onSetGroupBandPresence}
          onSelectComponentGroup={onSelectComponentGroup}
          onUngroupComponentGroup={onUngroupComponentGroup}
          onPatchComponentGroup={onPatchComponentGroup}
          onDeleteComponentGroup={onDeleteComponentGroup}
          onDeleteComponentGroupAndComponents={onDeleteComponentGroupAndComponents}
          onGroupComponentItems={onGroupComponentItems}
          onAddComponentToBand={onAddComponentToBand}
          onBandHeightChange={onBandHeightChange}
          onFitBandHeightToContent={onFitBandHeightToContent}
          onBandEnabledChange={onBandEnabledChange}
          onRemoveBand={onRemoveBand}
        />
      ) : (
        <>
      <details open>
        <summary className="cursor-pointer text-sm font-bold uppercase text-muted">Componentes</summary>
        <div className="mt-3 grid gap-2">
          {palette.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.type}
                draggable
                onDragStart={(event) => event.dataTransfer.setData("application/x-report-component", item.type)}
                className="flex cursor-grab items-center gap-3 rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-slate-50"
              >
                <Icon size={16} className="text-accent" />
                {item.label}
              </div>
            );
          })}
        </div>
      </details>

      <div className="mt-5 rounded-md bg-slate-50 p-3 text-xs leading-5 text-muted">
        Arraste componentes para uma Band. Gerencie Parameters, Fields, Variables, Bands e Groups no Report Inspector.
        <div className="mt-2">Campos: {fields.length}. Parâmetros: {parameters.length}. Variáveis: {variables.length}.</div>
      </div>
        </>
      )}
    </aside>
  );
}

function ReportInspector({
  fields,
  parameters,
  variables,
  bands,
  groups,
  componentGroups,
  selection,
  expandedNodes,
  onToggleNode,
  onSelectPage,
  onSelectBand,
  onSelectComponent,
  onSelectResource,
  onCopyExpression,
  onDuplicateComponent,
  onDeleteComponent,
  onPatchComponent,
  onRenameComponent,
  onLayerComponent,
  onCopyComponent,
  onCopyStyleComponent,
  onPasteStyleComponent,
  canPasteStyle,
  onOpenComponentProperties,
  onAddParameter,
  onEditParameter,
  onDuplicateParameter,
  onDeleteParameter,
  onRefreshFields,
  onOpenReportQuery,
  onEditField,
  onAddVariable,
  onEditVariable,
  onDuplicateVariable,
  onDeleteVariable,
  onAddBand,
  onRestoreDefaultBands,
  onEditGroup,
  onAddGroup,
  onMoveGroup,
  onRemoveGroup,
  onSetGroupBandPresence,
  onSelectComponentGroup,
  onUngroupComponentGroup,
  onPatchComponentGroup,
  onDeleteComponentGroup,
  onDeleteComponentGroupAndComponents,
  onGroupComponentItems,
  onAddComponentToBand,
  onBandHeightChange,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onRemoveBand
}: {
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  bands: ReportBandDefinition[];
  groups: ReportGroup[];
  componentGroups: ReportComponentGroupDefinition[];
  selection: Selection;
  expandedNodes: Set<string>;
  onToggleNode: (nodeId: string) => void;
  onSelectPage: () => void;
  onSelectBand: (bandId: string) => void;
  onSelectComponent: (bandId: string, componentId: string, additive: boolean) => void;
  onSelectResource: (resourceType: ResourceSelectionType, name: string) => void;
  onCopyExpression: (expression: string) => void;
  onDuplicateComponent: (bandId: string, componentId: string) => void;
  onDeleteComponent: (bandId: string, componentId: string) => void;
  onPatchComponent: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onRenameComponent: (bandId: string, componentId: string, value: string) => void;
  onLayerComponent: (bandId: string, componentId: string, action: LayerAction) => void;
  onCopyComponent: (bandId: string, componentId: string) => void;
  onCopyStyleComponent: (bandId: string, componentId: string) => void;
  onPasteStyleComponent: (bandId: string, componentId: string) => void;
  canPasteStyle: boolean;
  onOpenComponentProperties: (bandId: string, componentId: string) => void;
  onAddParameter: () => void;
  onEditParameter: (name: string) => void;
  onDuplicateParameter: (name: string) => void;
  onDeleteParameter: (name: string) => void;
  onRefreshFields: () => void;
  onOpenReportQuery: () => void;
  onEditField: (name: string) => void;
  onAddVariable: () => void;
  onEditVariable: (name: string) => void;
  onDuplicateVariable: (name: string) => void;
  onDeleteVariable: (name: string) => void;
  onAddBand: (bandId: string) => void;
  onRestoreDefaultBands: () => void;
  onEditGroup: (groupId: string) => void;
  onAddGroup: () => void;
  onMoveGroup: (groupId: string, direction: -1 | 1) => void;
  onRemoveGroup: (group: ReportGroup) => void;
  onSetGroupBandPresence: (groupId: string, kind: "header" | "footer", present: boolean) => void;
  onSelectComponentGroup: (groupId: string) => void;
  onUngroupComponentGroup: (groupId: string) => void;
  onPatchComponentGroup: (groupId: string, patch: Partial<ReportComponentGroupDefinition>) => void;
  onDeleteComponentGroup: (groupId: string) => void;
  onDeleteComponentGroupAndComponents: (groupId: string) => void;
  onGroupComponentItems: (items: ComponentSelection[]) => void;
  onAddComponentToBand: (bandId: string, type: ReportComponentType) => void;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
}) {
  const [openActions, setOpenActions] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ key: string; value: string } | null>(null);
  const [inspectorMenu, setInspectorMenu] = useState<InspectorContextMenuState | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const selectedComponentKey =
    selection?.kind === "components" && selection.items.length === 1
      ? `${selection.items[0].bandId}:${selection.items[0].componentId}`
      : "";
  const selectedComponentGroup =
    selection?.kind === "components" ? findComponentGroupForSelection(componentGroups, selection.items) : null;

  const toggleActions = (key: string) => setOpenActions((current) => (current === key ? null : key));
  const isResourceSelected = (resourceType: ResourceSelectionType, name: string) =>
    selection?.kind === "resource" && selection.resourceType === resourceType && selection.name === name;
  const openInspectorMenu = (event: ReactMouseEvent<HTMLElement>, menu: InspectorContextMenuDraft) => {
    event.preventDefault();
    event.stopPropagation();
    setInspectorMenu({ ...menu, x: event.clientX, y: event.clientY });
  };

  useEffect(() => {
    const selectedElement = inspectorRef.current?.querySelector<HTMLElement>("[data-inspector-selected='true']");
    selectedElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selection, expandedNodes]);

  useEffect(() => {
    if (!inspectorMenu) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setInspectorMenu(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inspectorMenu]);

  const renderComponent = (band: ReportBandDefinition, component: ReportComponentDefinition, depth: number) => {
    const key = `${band.id}:${component.id}`;
    const renameValue = renaming?.key === key ? renaming.value : componentRenameText(component);
    const hasOverflow = componentBottom(component) > band.height;

    return (
      <div key={component.id}>
        <InspectorLeaf
          depth={depth}
          icon={inspectorComponentIcons[component.type] ?? Type}
          label={componentInspectorLabel(component)}
          description={componentStatusText(component)}
          selected={selectedComponentKey === key}
          warningTitle={hasOverflow ? "Componente ultrapassa a altura da Band." : undefined}
          onClick={(event) => onSelectComponent(band.id, component.id, event.ctrlKey || event.metaKey)}
          onContextMenu={(event) => {
            const alreadySelected = selection?.kind === "components" && selection.items.some(
              (item) => item.bandId === band.id && item.componentId === component.id
            );
            if (!alreadySelected) onSelectComponent(band.id, component.id, false);
            openInspectorMenu(event, { kind: "component", bandId: band.id, componentId: component.id });
          }}
          actions={
              <Button type="button" variant="ghost" className="h-7 w-7 px-0" onClick={(event) => {
                event.stopPropagation();
                toggleActions(`component:${key}`);
              }} title="Ações do componente">
              <MoreVertical size={14} />
            </Button>
          }
        />
        {openActions === `component:${key}` ? (
          <div className="ml-6 mt-1 grid gap-1 rounded-md border border-line bg-slate-50 p-2">
            {componentCanRename(component) ? (
              <Button
                type="button"
                variant="ghost"
                className="h-7 justify-start px-2 text-xs"
                onClick={() => setRenaming({ key, value: componentRenameText(component) })}
              >
                Renomear
              </Button>
            ) : null}
            <div className="grid grid-cols-2 gap-1">
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onDuplicateComponent(band.id, component.id)}>
                Duplicar
              </Button>
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onPatchComponent(band.id, component.id, { locked: !component.locked })}>
                {component.locked ? "Desbloquear" : "Bloquear"}
              </Button>
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onPatchComponent(band.id, component.id, { visible: component.visible === false })}>
                {component.visible === false ? "Exibir" : "Ocultar"}
              </Button>
              <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onDeleteComponent(band.id, component.id)}>
                Excluir
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onLayerComponent(band.id, component.id, "front")}>
                Frente
              </Button>
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onLayerComponent(band.id, component.id, "back")}>
                Trás
              </Button>
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onLayerComponent(band.id, component.id, "forward")}>
                Avançar
              </Button>
              <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onLayerComponent(band.id, component.id, "backward")}>
                Recuar
              </Button>
            </div>
          </div>
        ) : null}
        {renaming?.key === key ? (
          <div className="ml-6 mt-1 grid gap-2 rounded-md border border-line bg-white p-2">
            <Input className="h-8 text-xs" value={renameValue} onChange={(event) => setRenaming({ key, value: event.target.value })} />
            <div className="grid grid-cols-2 gap-1">
              <Button
                type="button"
                variant="secondary"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  onRenameComponent(band.id, component.id, renameValue);
                  setRenaming(null);
                }}
              >
                Aplicar
              </Button>
              <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setRenaming(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const renderBand = (band: ReportBandDefinition | undefined, fallbackBand: ReportBandDefinition, depth: number) => {
    const bandId = band?.id ?? fallbackBand.id;
    const nodeId = `band:${bandId}`;
    const isSelected = selection?.kind === "band" && selection.bandId === bandId;

    if (!band) {
      return (
        <InspectorLeaf
          key={bandId}
          depth={depth}
          label={bandLabel(fallbackBand)}
          description="Removida"
          selected={false}
          muted
        />
      );
    }

    const components = [...band.components].sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1));
    const bandComponentGroups = componentGroups.filter((group) => group.bandId === band.id);
    const groupedComponentIds = new Set(bandComponentGroups.flatMap((group) => group.componentIds));
    const ungroupedComponents = components.filter((component) => !groupedComponentIds.has(component.id));
    const hasOverflow = bandHasOverflow(band);

    return (
      <InspectorSection
        key={band.id}
        nodeId={nodeId}
        icon={RectangleHorizontal}
        label={bandLabel(band)}
        description={`${components.length} componente(s)${band.enabled === false ? " • oculta" : ""}`}
        depth={depth}
        selected={isSelected}
        warningTitle={hasOverflow ? "Componentes ultrapassam a altura da Band." : undefined}
        expandedNodes={expandedNodes}
        onToggleNode={onToggleNode}
        onSelect={() => onSelectBand(band.id)}
        onContextMenu={(event) => {
          onSelectBand(band.id);
          openInspectorMenu(event, { kind: "band", bandId: band.id });
        }}
        actions={
          <Button type="button" variant="ghost" className="h-7 w-7 px-0" onClick={(event) => {
            event.stopPropagation();
            toggleActions(`band:${band.id}`);
          }} title="Ações da Band">
            <MoreVertical size={14} />
          </Button>
        }
      >
        {openActions === `band:${band.id}` ? (
          <BandInspectorActions
            band={band}
            onBandHeightChange={onBandHeightChange}
            onFitBandHeightToContent={onFitBandHeightToContent}
            onBandEnabledChange={onBandEnabledChange}
            onRemoveBand={onRemoveBand}
            onAddComponentToBand={onAddComponentToBand}
          />
        ) : null}
        {components.length > 0 ? (
          <>
            {bandComponentGroups.map((group) => {
              const groupComponents = group.componentIds
                .map((componentId) => components.find((component) => component.id === componentId))
                .filter((component): component is ReportComponentDefinition => Boolean(component));
              return (
                <InspectorSection
                  key={group.id}
                  nodeId={`componentGroup:${group.id}`}
                  icon={Folder}
                  label={group.name}
                  description={`${groupComponents.length} componente(s)${group.locked ? " • bloqueado" : ""}${group.visible === false ? " • oculto" : ""}`}
                  depth={depth + 1}
                  selected={selectedComponentGroup?.id === group.id}
                  expandedNodes={expandedNodes}
                  onToggleNode={onToggleNode}
                  onSelect={() => onSelectComponentGroup(group.id)}
                  onContextMenu={(event) => {
                    onSelectComponentGroup(group.id);
                    openInspectorMenu(event, { kind: "componentGroup", groupId: group.id });
                  }}
                  actions={
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-7 w-7 px-0"
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleActions(`componentGroup:${group.id}`);
                      }}
                      title="Ações do grupo"
                    >
                      <MoreVertical size={14} />
                    </Button>
                  }
                >
                  {openActions === `componentGroup:${group.id}` ? (
                    <ComponentGroupInspectorActions
                      group={group}
                      onUngroup={onUngroupComponentGroup}
                      onPatch={onPatchComponentGroup}
                      onDeleteGroup={onDeleteComponentGroup}
                      onDeleteGroupAndComponents={onDeleteComponentGroupAndComponents}
                    />
                  ) : null}
                  {groupComponents.map((component) => renderComponent(band, component, depth + 2))}
                </InspectorSection>
              );
            })}
            {ungroupedComponents.map((component) => renderComponent(band, component, depth + 1))}
          </>
        ) : (
          <InspectorLeaf depth={depth + 1} icon={Minus} label="Sem componentes" muted />
        )}
      </InspectorSection>
    );
  };

  return (
    <div ref={inspectorRef} className="min-w-0 overflow-x-hidden">
      <Panel className="min-w-0 overflow-x-hidden p-2">
      <InspectorSection
        nodeId="report"
        icon={FileText}
        label="Report"
        description={`${parameters.length} parâmetro(s), ${fields.length} campo(s), ${variables.length} variável(is)`}
        depth={0}
        expandedNodes={expandedNodes}
        onToggleNode={onToggleNode}
      >
        <InspectorLeaf
          depth={1}
          icon={Settings2}
          label="Page"
          description="Tamanho, margens e grade"
          selected={selection?.kind === "page"}
          onClick={onSelectPage}
        />
        <InspectorSection
          nodeId="parameters"
          icon={Settings2}
          label="Parameters"
          description={`${parameters.length} item(ns)`}
          depth={1}
          expandedNodes={expandedNodes}
          onToggleNode={onToggleNode}
          onContextMenu={(event) => openInspectorMenu(event, { kind: "section", section: "parameters" })}
        >
          {parameters.length > 0 ? (
            parameters.map((parameter) => (
              <InspectorLeaf
                key={parameter.name}
                depth={2}
                icon={Braces}
                label={parameter.name}
                description={`${parameter.label || parameter.name} • ${parameter.type}`}
                selected={isResourceSelected("parameter", parameter.name)}
                onClick={() => onSelectResource("parameter", parameter.name)}
                onContextMenu={(event) => {
                  onSelectResource("parameter", parameter.name);
                  openInspectorMenu(event, { kind: "parameter", name: parameter.name });
                }}
                actions={
                  <Button type="button" variant="ghost" className="h-7 w-7 px-0" onClick={() => onCopyExpression(`$P{${parameter.name}}`)} title="Copiar expressão">
                    <Copy size={14} />
                  </Button>
                }
              />
            ))
          ) : (
            <InspectorLeaf depth={2} icon={Minus} label="Sem parâmetros" muted />
          )}
        </InspectorSection>

        <InspectorSection
          nodeId="fields"
          icon={Columns3}
          label="Fields"
          description={`${fields.length} item(ns)`}
          depth={1}
          expandedNodes={expandedNodes}
          onToggleNode={onToggleNode}
          onContextMenu={(event) => openInspectorMenu(event, { kind: "section", section: "fields" })}
        >
          {fields.length > 0 ? (
            fields.map((field) => (
              <InspectorLeaf
                key={field.name}
                depth={2}
                icon={Database}
                label={field.name}
                description={`${field.label || field.name} • ${field.type}`}
                selected={isResourceSelected("field", field.name)}
                onClick={() => onSelectResource("field", field.name)}
                onContextMenu={(event) => {
                  onSelectResource("field", field.name);
                  openInspectorMenu(event, { kind: "field", name: field.name });
                }}
                actions={
                  <Button type="button" variant="ghost" className="h-7 w-7 px-0" onClick={() => onCopyExpression(`$F{${field.name}}`)} title="Copiar expressão">
                    <Copy size={14} />
                  </Button>
                }
              />
            ))
          ) : (
            <InspectorLeaf depth={2} icon={Minus} label="Sem campos detectados" muted />
          )}
        </InspectorSection>

        <InspectorSection
          nodeId="variables"
          icon={Sigma}
          label="Variables"
          description={`${variables.length} item(ns)`}
          depth={1}
          expandedNodes={expandedNodes}
          onToggleNode={onToggleNode}
          onContextMenu={(event) => openInspectorMenu(event, { kind: "section", section: "variables" })}
        >
          {variables.length > 0 ? (
            variables.map((variable) => (
              <InspectorLeaf
                key={variable.name}
                depth={2}
                icon={Calculator}
                label={variable.name}
                description={`${variable.label || variable.name} • ${variable.type}`}
                selected={isResourceSelected("variable", variable.name)}
                onClick={() => onSelectResource("variable", variable.name)}
                onContextMenu={(event) => {
                  onSelectResource("variable", variable.name);
                  openInspectorMenu(event, { kind: "variable", name: variable.name });
                }}
                actions={
                  <Button type="button" variant="ghost" className="h-7 w-7 px-0" onClick={() => onCopyExpression(`$V{${variable.name}}`)} title="Copiar expressão">
                    <Copy size={14} />
                  </Button>
                }
              />
            ))
          ) : (
            <InspectorLeaf depth={2} icon={Minus} label="Sem variáveis" muted />
          )}
        </InspectorSection>

        <InspectorSection
          nodeId="bands"
          icon={Rows3}
          label="Bands"
          description={`${bands.filter((band) => !isGroupBandId(band.id)).length} Band(s)`}
          depth={1}
          expandedNodes={expandedNodes}
          onToggleNode={onToggleNode}
          onContextMenu={(event) => openInspectorMenu(event, { kind: "section", section: "bands" })}
        >
          {DEFAULT_REPORT_BANDS.map((defaultBand) =>
            renderBand(
              bands.find((band) => band.id === defaultBand.id),
              defaultBand,
              2
            )
          )}
        </InspectorSection>

        <InspectorSection
          nodeId="groups"
          icon={FolderTree}
          label="Groups"
          description={`${groups.length} grupo(s)`}
          depth={1}
          expandedNodes={expandedNodes}
          onToggleNode={onToggleNode}
          onContextMenu={(event) => openInspectorMenu(event, { kind: "section", section: "groups" })}
        >
          {groups.length > 0 ? (
            groups.map((group) => (
              <InspectorSection
                key={group.id}
                nodeId={`group:${group.id}`}
                icon={Folder}
                label={group.name}
                description={`${group.fieldName} • ${group.sortDirection}${group.enabled === false ? " • inativo" : ""}`}
                depth={2}
                expandedNodes={expandedNodes}
                onToggleNode={onToggleNode}
                onSelect={() => onEditGroup(group.id)}
                onContextMenu={(event) => openInspectorMenu(event, { kind: "group", groupId: group.id })}
              >
                {renderBand(
                  bands.find((band) => band.id === groupHeaderBandId(group.name)),
                  makeDefaultGroupBand(groupHeaderBandId(group.name)),
                  3
                )}
                {renderBand(
                  bands.find((band) => band.id === groupFooterBandId(group.name)),
                  makeDefaultGroupBand(groupFooterBandId(group.name)),
                  3
                )}
              </InspectorSection>
            ))
          ) : (
            <InspectorLeaf depth={2} icon={Minus} label="Sem grupos" muted />
          )}
        </InspectorSection>
      </InspectorSection>
      </Panel>
      {inspectorMenu ? (
        <InspectorContextMenu
          menu={inspectorMenu}
          selection={selection}
          fields={fields}
          bands={bands}
          groups={groups}
          componentGroups={componentGroups}
          canPasteStyle={canPasteStyle}
          onClose={() => setInspectorMenu(null)}
          onAddParameter={onAddParameter}
          onEditParameter={onEditParameter}
          onDuplicateParameter={onDuplicateParameter}
          onDeleteParameter={onDeleteParameter}
          onCopyExpression={onCopyExpression}
          onRefreshFields={onRefreshFields}
          onOpenReportQuery={onOpenReportQuery}
          onEditField={onEditField}
          onAddVariable={onAddVariable}
          onEditVariable={onEditVariable}
          onDuplicateVariable={onDuplicateVariable}
          onDeleteVariable={onDeleteVariable}
          onAddBand={onAddBand}
          onRestoreDefaultBands={onRestoreDefaultBands}
          onSelectBand={onSelectBand}
          onAddComponentToBand={onAddComponentToBand}
          onFitBandHeightToContent={onFitBandHeightToContent}
          onBandEnabledChange={onBandEnabledChange}
          onRemoveBand={onRemoveBand}
          onAddGroup={onAddGroup}
          onEditGroup={onEditGroup}
          onMoveGroup={onMoveGroup}
          onRemoveGroup={onRemoveGroup}
          onSetGroupBandPresence={onSetGroupBandPresence}
          onSelectComponentGroup={onSelectComponentGroup}
          onUngroupComponentGroup={onUngroupComponentGroup}
          onPatchComponentGroup={onPatchComponentGroup}
          onDeleteComponentGroup={onDeleteComponentGroup}
          onDeleteComponentGroupAndComponents={onDeleteComponentGroupAndComponents}
          onGroupComponentItems={onGroupComponentItems}
          onSelectComponent={onSelectComponent}
          onOpenComponentProperties={onOpenComponentProperties}
          onDuplicateComponent={onDuplicateComponent}
          onDeleteComponent={onDeleteComponent}
          onCopyComponent={onCopyComponent}
          onCopyStyleComponent={onCopyStyleComponent}
          onPasteStyleComponent={onPasteStyleComponent}
          onPatchComponent={onPatchComponent}
          onLayerComponent={onLayerComponent}
        />
      ) : null}
    </div>
  );
}

function InspectorContextMenu({
  menu,
  selection,
  fields,
  bands,
  groups,
  componentGroups,
  canPasteStyle,
  onClose,
  onAddParameter,
  onEditParameter,
  onDuplicateParameter,
  onDeleteParameter,
  onCopyExpression,
  onRefreshFields,
  onOpenReportQuery,
  onEditField,
  onAddVariable,
  onEditVariable,
  onDuplicateVariable,
  onDeleteVariable,
  onAddBand,
  onRestoreDefaultBands,
  onSelectBand,
  onAddComponentToBand,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onRemoveBand,
  onAddGroup,
  onEditGroup,
  onMoveGroup,
  onRemoveGroup,
  onSetGroupBandPresence,
  onSelectComponentGroup,
  onUngroupComponentGroup,
  onPatchComponentGroup,
  onDeleteComponentGroup,
  onDeleteComponentGroupAndComponents,
  onGroupComponentItems,
  onSelectComponent,
  onOpenComponentProperties,
  onDuplicateComponent,
  onDeleteComponent,
  onCopyComponent,
  onCopyStyleComponent,
  onPasteStyleComponent,
  onPatchComponent,
  onLayerComponent
}: {
  menu: InspectorContextMenuState;
  selection: Selection;
  fields: ReportField[];
  bands: ReportBandDefinition[];
  groups: ReportGroup[];
  componentGroups: ReportComponentGroupDefinition[];
  canPasteStyle: boolean;
  onClose: () => void;
  onAddParameter: () => void;
  onEditParameter: (name: string) => void;
  onDuplicateParameter: (name: string) => void;
  onDeleteParameter: (name: string) => void;
  onCopyExpression: (expression: string) => void;
  onRefreshFields: () => void;
  onOpenReportQuery: () => void;
  onEditField: (name: string) => void;
  onAddVariable: () => void;
  onEditVariable: (name: string) => void;
  onDuplicateVariable: (name: string) => void;
  onDeleteVariable: (name: string) => void;
  onAddBand: (bandId: string) => void;
  onRestoreDefaultBands: () => void;
  onSelectBand: (bandId: string) => void;
  onAddComponentToBand: (bandId: string, type: ReportComponentType) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
  onAddGroup: () => void;
  onEditGroup: (groupId: string) => void;
  onMoveGroup: (groupId: string, direction: -1 | 1) => void;
  onRemoveGroup: (group: ReportGroup) => void;
  onSetGroupBandPresence: (groupId: string, kind: "header" | "footer", present: boolean) => void;
  onSelectComponentGroup: (groupId: string) => void;
  onUngroupComponentGroup: (groupId: string) => void;
  onPatchComponentGroup: (groupId: string, patch: Partial<ReportComponentGroupDefinition>) => void;
  onDeleteComponentGroup: (groupId: string) => void;
  onDeleteComponentGroupAndComponents: (groupId: string) => void;
  onGroupComponentItems: (items: ComponentSelection[]) => void;
  onSelectComponent: (bandId: string, componentId: string, additive: boolean) => void;
  onOpenComponentProperties: (bandId: string, componentId: string) => void;
  onDuplicateComponent: (bandId: string, componentId: string) => void;
  onDeleteComponent: (bandId: string, componentId: string) => void;
  onCopyComponent: (bandId: string, componentId: string) => void;
  onCopyStyleComponent: (bandId: string, componentId: string) => void;
  onPasteStyleComponent: (bandId: string, componentId: string) => void;
  onPatchComponent: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onLayerComponent: (bandId: string, componentId: string, action: LayerAction) => void;
}) {
  const contentKey = `${menu.kind}:${menu.x}:${menu.y}`;
  const { ref, position, ready } = useMeasuredContextMenuPosition(menu.x, menu.y, contentKey);
  const missingDefaultBands = DEFAULT_REPORT_BANDS.filter((defaultBand) => !bands.some((band) => band.id === defaultBand.id));
  const band = menu.kind === "band" ? bands.find((candidate) => candidate.id === menu.bandId) : null;
  const group = menu.kind === "group" ? groups.find((candidate) => candidate.id === menu.groupId) : null;
  const componentGroup = menu.kind === "componentGroup" ? componentGroups.find((candidate) => candidate.id === menu.groupId) : null;
  const component =
    menu.kind === "component"
      ? bands.find((candidate) => candidate.id === menu.bandId)?.components.find((candidate) => candidate.id === menu.componentId)
      : null;
  const componentMenuItems =
    menu.kind === "component"
      ? selection?.kind === "components" && selection.items.some(
          (item) => item.bandId === menu.bandId && item.componentId === menu.componentId
        )
        ? selection.items
        : [{ bandId: menu.bandId, componentId: menu.componentId }]
      : [];
  const selectedComponentGroup = findComponentGroupForSelection(componentGroups, componentMenuItems);
  const canGroupComponentItems = componentMenuItems.length > 1 && areReportSelectionsAlignable(componentMenuItems);
  const groupComponentItemsReason = !areReportSelectionsAlignable(componentMenuItems)
    ? "Só é possível agrupar componentes da mesma Band."
    : componentMenuItems.length < 2
      ? "Selecione ao menos dois componentes com Ctrl+clique."
      : undefined;
  const groupIndex = group ? groups.findIndex((candidate) => candidate.id === group.id) : -1;

  const run = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-[9997]" onMouseDown={onClose} onContextMenu={(event) => event.preventDefault()} />
      <div
        ref={ref}
        className="fixed z-[9998] max-h-[calc(100vh-16px)] w-[280px] overflow-y-auto rounded-md border border-slate-300 bg-white py-2 text-sm shadow-2xl"
        style={{ left: position.left, top: position.top, visibility: ready ? "visible" : "hidden" }}
        onMouseDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
      >
        {menu.kind === "section" && menu.section === "parameters" ? (
          <ContextMenuButton label="Add Parameter" onSelect={() => run(onAddParameter)} />
        ) : null}
        {menu.kind === "parameter" ? (
          <>
            <ContextMenuTitle>Parameter</ContextMenuTitle>
            <ContextMenuButton label="Edit Parameter" onSelect={() => run(() => onEditParameter(menu.name))} />
            <ContextMenuButton label="Duplicate Parameter" onSelect={() => run(() => onDuplicateParameter(menu.name))} />
            <ContextMenuButton label="Delete Parameter" danger onSelect={() => run(() => onDeleteParameter(menu.name))} />
            <ContextMenuButton label="Copy Expression" onSelect={() => run(() => onCopyExpression(`$P{${menu.name}}`))} />
          </>
        ) : null}
        {menu.kind === "section" && menu.section === "fields" ? (
          <>
            <ContextMenuButton label="Refresh Fields from Query" onSelect={() => run(onRefreshFields)} />
            <ContextMenuButton label="Open Report Query" onSelect={() => run(onOpenReportQuery)} />
          </>
        ) : null}
        {menu.kind === "field" ? (
          <>
            <ContextMenuTitle>Field</ContextMenuTitle>
            <ContextMenuButton label="Edit Field Metadata" onSelect={() => run(() => onEditField(menu.name))} />
            <ContextMenuButton label="Copy Expression" onSelect={() => run(() => onCopyExpression(`$F{${menu.name}}`))} />
          </>
        ) : null}
        {menu.kind === "section" && menu.section === "variables" ? (
          <ContextMenuButton label="Add Variable" onSelect={() => run(onAddVariable)} />
        ) : null}
        {menu.kind === "variable" ? (
          <>
            <ContextMenuTitle>Variable</ContextMenuTitle>
            <ContextMenuButton label="Edit Variable" onSelect={() => run(() => onEditVariable(menu.name))} />
            <ContextMenuButton label="Duplicate Variable" onSelect={() => run(() => onDuplicateVariable(menu.name))} />
            <ContextMenuButton label="Delete Variable" danger onSelect={() => run(() => onDeleteVariable(menu.name))} />
            <ContextMenuButton label="Copy Expression" onSelect={() => run(() => onCopyExpression(`$V{${menu.name}}`))} />
          </>
        ) : null}
        {menu.kind === "section" && menu.section === "bands" ? (
          <>
            <ContextMenuSubmenu title="Add Band">
              {missingDefaultBands.length > 0 ? (
                missingDefaultBands.map((defaultBand) => (
                  <ContextMenuButton key={defaultBand.id} label={bandLabel(defaultBand)} onSelect={() => run(() => onAddBand(defaultBand.id))} />
                ))
              ) : (
                <ContextMenuButton label="Todas as Bands padrão já existem" disabled title="Não há Bands padrão removidas para adicionar." />
              )}
            </ContextMenuSubmenu>
            <ContextMenuButton label="Restore Default Bands" disabled={missingDefaultBands.length === 0} title={missingDefaultBands.length === 0 ? "Todas as Bands padrão já estão presentes." : undefined} onSelect={() => run(onRestoreDefaultBands)} />
          </>
        ) : null}
        {menu.kind === "band" && band ? (
          <>
            <ContextMenuTitle>{bandLabel(band)}</ContextMenuTitle>
            <ContextMenuButton label="Band Properties" onSelect={() => run(() => onSelectBand(band.id))} />
            <ContextMenuSubmenu title="Add Component">
              {inspectorAddComponentTypes.map((type) => (
                <ContextMenuButton key={type} label={inspectorComponentLabels[type]} onSelect={() => run(() => onAddComponentToBand(band.id, type))} />
              ))}
            </ContextMenuSubmenu>
            <ContextMenuButton label="Adjust Height to Content" onSelect={() => run(() => onFitBandHeightToContent(band.id))} />
            <ContextMenuButton label="Hide Band" disabled={band.id === "detail" || band.enabled === false} title={band.id === "detail" ? "A Detail Band é obrigatória." : band.enabled === false ? "A Band já está oculta." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, false))} />
            <ContextMenuButton label="Show Band" disabled={band.enabled !== false} title={band.enabled !== false ? "A Band já está visível." : undefined} onSelect={() => run(() => onBandEnabledChange(band.id, true))} />
            <ContextMenuButton label="Remove Band" danger disabled={!isRemovableBand(band)} title={!isRemovableBand(band) ? "Esta Band não pode ser removida." : undefined} onSelect={() => run(() => onRemoveBand(band))} />
          </>
        ) : null}
        {menu.kind === "section" && menu.section === "groups" ? (
          <ContextMenuButton label="Add Group" disabled={fields.length === 0} title={fields.length === 0 ? "Detecte os fields da query antes." : undefined} onSelect={() => run(onAddGroup)} />
        ) : null}
        {menu.kind === "group" && group ? (
          <>
            <ContextMenuTitle>{group.name}</ContextMenuTitle>
            <ContextMenuButton label="Edit Group" onSelect={() => run(() => onEditGroup(group.id))} />
            <ContextMenuButton label="Delete Group" danger onSelect={() => run(() => onRemoveGroup(group))} />
            <ContextMenuButton label="Move Group Up" disabled={groupIndex <= 0} title={groupIndex <= 0 ? "O grupo já é o primeiro." : undefined} onSelect={() => run(() => onMoveGroup(group.id, -1))} />
            <ContextMenuButton label="Move Group Down" disabled={groupIndex < 0 || groupIndex >= groups.length - 1} title={groupIndex >= groups.length - 1 ? "O grupo já é o último." : undefined} onSelect={() => run(() => onMoveGroup(group.id, 1))} />
            <ContextMenuButton label="Add Group Header Band" disabled={bands.some((candidate) => candidate.id === groupHeaderBandId(group.name))} title={bands.some((candidate) => candidate.id === groupHeaderBandId(group.name)) ? "O grupo já possui Header Band." : undefined} onSelect={() => run(() => onSetGroupBandPresence(group.id, "header", true))} />
            <ContextMenuButton label="Add Group Footer Band" disabled={bands.some((candidate) => candidate.id === groupFooterBandId(group.name))} title={bands.some((candidate) => candidate.id === groupFooterBandId(group.name)) ? "O grupo já possui Footer Band." : undefined} onSelect={() => run(() => onSetGroupBandPresence(group.id, "footer", true))} />
            <ContextMenuButton label="Remove Group Header Band" danger disabled={!bands.some((candidate) => candidate.id === groupHeaderBandId(group.name))} title={!bands.some((candidate) => candidate.id === groupHeaderBandId(group.name)) ? "O grupo não possui Header Band." : undefined} onSelect={() => run(() => onSetGroupBandPresence(group.id, "header", false))} />
            <ContextMenuButton label="Remove Group Footer Band" danger disabled={!bands.some((candidate) => candidate.id === groupFooterBandId(group.name))} title={!bands.some((candidate) => candidate.id === groupFooterBandId(group.name)) ? "O grupo não possui Footer Band." : undefined} onSelect={() => run(() => onSetGroupBandPresence(group.id, "footer", false))} />
          </>
        ) : null}
        {menu.kind === "componentGroup" && componentGroup ? (
          <>
            <ContextMenuTitle>{componentGroup.name}</ContextMenuTitle>
            <ContextMenuButton label="Select Group" onSelect={() => run(() => onSelectComponentGroup(componentGroup.id))} />
            <ContextMenuButton label="Ungroup" onSelect={() => run(() => onUngroupComponentGroup(componentGroup.id))} />
            <ContextMenuButton
              label={componentGroup.locked ? "Unlock Group" : "Lock Group"}
              onSelect={() => run(() => onPatchComponentGroup(componentGroup.id, { locked: !componentGroup.locked }))}
            />
            <ContextMenuButton
              label={componentGroup.visible === false ? "Show Group" : "Hide Group"}
              onSelect={() => run(() => onPatchComponentGroup(componentGroup.id, { visible: componentGroup.visible === false }))}
            />
            <ContextMenuButton label="Delete Group" onSelect={() => run(() => onDeleteComponentGroup(componentGroup.id))} />
            <ContextMenuButton label="Delete Group and Components" danger onSelect={() => run(() => onDeleteComponentGroupAndComponents(componentGroup.id))} />
          </>
        ) : null}
        {menu.kind === "component" && component ? (
          <>
            <ContextMenuTitle>{componentInspectorLabel(component)}</ContextMenuTitle>
            <ContextMenuButton label="Select" onSelect={() => run(() => onSelectComponent(menu.bandId, menu.componentId, false))} />
            <ContextMenuButton label="Edit Properties" onSelect={() => run(() => onOpenComponentProperties(menu.bandId, menu.componentId))} />
            <ContextMenuButton label="Duplicate" onSelect={() => run(() => onDuplicateComponent(menu.bandId, menu.componentId))} />
            <ContextMenuButton label="Delete" danger onSelect={() => run(() => onDeleteComponent(menu.bandId, menu.componentId))} />
            <ContextMenuButton label="Copy" onSelect={() => run(() => onCopyComponent(menu.bandId, menu.componentId))} />
            <ContextMenuButton label="Copy Style" onSelect={() => run(() => onCopyStyleComponent(menu.bandId, menu.componentId))} />
            <ContextMenuButton label="Paste Style" disabled={!canPasteStyle} title={!canPasteStyle ? "Copie o estilo de um componente antes de colar." : undefined} onSelect={() => run(() => onPasteStyleComponent(menu.bandId, menu.componentId))} />
            {selectedComponentGroup ? (
              <ContextMenuButton label="Ungroup Components" onSelect={() => run(() => onUngroupComponentGroup(selectedComponentGroup.id))} />
            ) : (
              <ContextMenuButton
                label="Group Components"
                disabled={!canGroupComponentItems}
                title={groupComponentItemsReason}
                onSelect={() => run(() => onGroupComponentItems(componentMenuItems))}
              />
            )}
            <ContextMenuButton label={component.locked ? "Unlock" : "Lock"} onSelect={() => run(() => onPatchComponent(menu.bandId, menu.componentId, { locked: !component.locked }))} />
            <ContextMenuButton label={component.visible === false ? "Show" : "Hide"} onSelect={() => run(() => onPatchComponent(menu.bandId, menu.componentId, { visible: component.visible === false }))} />
            <ContextMenuButton label="Bring to Front" onSelect={() => run(() => onLayerComponent(menu.bandId, menu.componentId, "front"))} />
            <ContextMenuButton label="Send to Back" onSelect={() => run(() => onLayerComponent(menu.bandId, menu.componentId, "back"))} />
          </>
        ) : null}
      </div>
    </>
  );
}

function InspectorSection({
  nodeId,
  icon: Icon,
  label,
  description,
  depth,
  selected,
  warningTitle,
  expandedNodes,
  onToggleNode,
  onSelect,
  onContextMenu,
  actions,
  children
}: {
  nodeId: string;
  icon?: typeof Type;
  label: string;
  description?: string;
  depth: number;
  selected?: boolean;
  warningTitle?: string;
  expandedNodes: Set<string>;
  onToggleNode: (nodeId: string) => void;
  onSelect?: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const expanded = expandedNodes.has(nodeId);
  const itemTitle = description ? `${label} - ${description}` : label;
  return (
    <div className="min-w-0 max-w-full overflow-hidden" data-inspector-selected={selected ? "true" : undefined}>
      <div
        className={cn(
          "group flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-md py-1 pr-1 text-left",
          selected ? "bg-blue-50 text-accent ring-1 ring-blue-100" : "hover:bg-slate-50"
        )}
        style={{ paddingLeft: depth * 12 }}
        onContextMenu={onContextMenu}
      >
        <Button
          type="button"
          variant="ghost"
          className="h-7 w-7 shrink-0 px-0"
          onClick={(event) => {
            event.stopPropagation();
            onToggleNode(nodeId);
          }}
          title={expanded ? "Recolher" : "Expandir"}
          aria-expanded={expanded}
        >
          <ChevronDown size={14} className={cn(!expanded && "-rotate-90")} />
        </Button>
        <button
          type="button"
          className="min-w-0 flex-1 overflow-hidden text-left"
          title={itemTitle}
          onClick={() => {
            if (onSelect) {
              onSelect();
            } else {
              onToggleNode(nodeId);
            }
          }}
          onDoubleClick={() => onToggleNode(nodeId)}
        >
          <span className="flex min-w-0 max-w-full items-center gap-1.5 truncate whitespace-nowrap text-xs font-semibold text-ink">
            {Icon ? <Icon size={14} className="shrink-0 text-muted" /> : null}
            <span className="truncate">{label}</span>
          </span>
          {description ? <span className="block truncate whitespace-nowrap text-[10px] text-muted" title={description}>{description}</span> : null}
        </button>
        {warningTitle ? (
          <span className="shrink-0 text-amber-500" title={warningTitle} aria-label={warningTitle}>
            <AlertTriangle size={14} />
          </span>
        ) : null}
        {actions ? <div className="shrink-0" onClick={(event) => event.stopPropagation()}>{actions}</div> : null}
      </div>
      {expanded ? <div className="mt-0.5 grid min-w-0 max-w-full gap-0.5 overflow-hidden">{children}</div> : null}
    </div>
  );
}

function InspectorLeaf({
  icon: Icon,
  label,
  description,
  depth,
  selected,
  muted,
  warningTitle,
  actions,
  onClick,
  onContextMenu
}: {
  icon?: typeof Type;
  label: string;
  description?: string;
  depth: number;
  selected?: boolean;
  muted?: boolean;
  warningTitle?: string;
  actions?: React.ReactNode;
  onClick?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const itemTitle = description ? `${label} - ${description}` : label;
  return (
    <div
      className={cn(
        "group flex min-w-0 max-w-full items-center gap-1 overflow-hidden rounded-md py-1 pr-1",
        selected ? "bg-blue-50 text-accent ring-1 ring-blue-100" : "hover:bg-slate-50",
        muted && "text-slate-400"
      )}
      style={{ paddingLeft: depth * 12 + 28 }}
      data-inspector-selected={selected ? "true" : undefined}
      onContextMenu={onContextMenu}
    >
      <button
        type="button"
        className="min-w-0 flex-1 overflow-hidden text-left disabled:cursor-default"
        onClick={onClick}
        disabled={!onClick}
        title={itemTitle}
      >
        <span className={cn("flex min-w-0 max-w-full items-center gap-1.5 truncate whitespace-nowrap text-xs font-medium", muted ? "text-slate-400" : "text-ink")}>
          {Icon ? <Icon size={14} className="shrink-0 text-muted" /> : null}
          <span className="truncate">{label}</span>
        </span>
        {description ? <span className="block truncate whitespace-nowrap text-[10px] text-muted" title={description}>{description}</span> : null}
      </button>
      {warningTitle ? (
        <span className="shrink-0 text-amber-500" title={warningTitle} aria-label={warningTitle}>
          <AlertTriangle size={14} />
        </span>
      ) : null}
      {actions ? <div className="shrink-0" onClick={(event) => event.stopPropagation()}>{actions}</div> : null}
    </div>
  );
}

function BandInspectorActions({
  band,
  onBandHeightChange,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onRemoveBand,
  onAddComponentToBand
}: {
  band: ReportBandDefinition;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
  onAddComponentToBand: (bandId: string, type: ReportComponentType) => void;
}) {
  const removable = isRemovableBand(band);
  return (
    <div className="mb-2 ml-6 grid gap-2 rounded-md border border-line bg-slate-50 p-2">
      <label className="grid grid-cols-[1fr_70px] items-center gap-2 text-xs text-muted">
        Altura
        <Input
          className="h-7 px-2"
          type="number"
          min={bandMinHeight}
          value={band.height}
          onChange={(event) => onBandHeightChange(band.id, Number(event.target.value))}
        />
      </label>
      <Button type="button" variant="secondary" className="h-7 justify-start px-2 text-xs" onClick={() => onFitBandHeightToContent(band.id)}>
        Ajustar altura ao conteúdo
      </Button>
      <div className="grid grid-cols-2 gap-1">
        {contextComponentTypes.map((type) => (
          <Button
            key={type}
            type="button"
            variant="secondary"
            className="h-7 justify-start px-2 text-xs"
            onClick={() => onAddComponentToBand(band.id, type)}
          >
            {componentLabels[type] ?? type}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" variant="secondary" className="h-7 px-2 text-xs" disabled={band.id === "detail"} onClick={() => onBandEnabledChange(band.id, band.enabled === false)}>
          {band.enabled === false ? "Exibir" : "Ocultar"}
        </Button>
        <Button type="button" variant="ghost" className="h-7 px-2 text-xs" disabled={!removable} onClick={() => onRemoveBand(band)}>
          Remover
        </Button>
      </div>
    </div>
  );
}

function ComponentGroupInspectorActions({
  group,
  onUngroup,
  onPatch,
  onDeleteGroup,
  onDeleteGroupAndComponents
}: {
  group: ReportComponentGroupDefinition;
  onUngroup: (groupId: string) => void;
  onPatch: (groupId: string, patch: Partial<ReportComponentGroupDefinition>) => void;
  onDeleteGroup: (groupId: string) => void;
  onDeleteGroupAndComponents: (groupId: string) => void;
}) {
  return (
    <div className="mb-2 ml-6 grid gap-2 rounded-md border border-line bg-slate-50 p-2">
      <Button type="button" variant="secondary" className="h-7 justify-start px-2 text-xs" onClick={() => onUngroup(group.id)}>
        Desagrupar
      </Button>
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onPatch(group.id, { locked: !group.locked })}>
          {group.locked ? "Desbloquear" : "Bloquear"}
        </Button>
        <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => onPatch(group.id, { visible: group.visible === false })}>
          {group.visible === false ? "Exibir" : "Ocultar"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onDeleteGroup(group.id)}>
          Excluir grupo
        </Button>
        <Button type="button" variant="ghost" className="h-7 px-2 text-xs text-red-700" onClick={() => onDeleteGroupAndComponents(group.id)}>
          Excluir tudo
        </Button>
      </div>
    </div>
  );
}

function ReportCanvas({
  designer,
  zoom,
  showGrid,
  showRulers,
  snapToGrid,
  selection,
  activeGuides,
  onSelectBand,
  onSelectComponent,
  onSelectionBox,
  onDropComponent,
  onComponentInteractionStart,
  onComponentDrag,
  onComponentMoveStop,
  onComponentResize,
  onComponentResizeStop,
  onBandHeightChange,
  onFitBandHeightToContent,
  onClearGuides,
  onComponentContextMenu,
  onBandContextMenu,
  onCanvasContextMenu,
  onPageContextMenu
}: {
  designer: DesignerLayout;
  zoom: number;
  showGrid: boolean;
  showRulers: boolean;
  snapToGrid: boolean;
  selection: Selection;
  activeGuides: AlignmentGuide[];
  onSelectBand: (bandId: string) => void;
  onSelectComponent: (bandId: string, componentId: string, additive: boolean) => void;
  onSelectionBox: (bandId: string, componentIds: string[], additive: boolean) => void;
  onDropComponent: (bandId: string, type: ReportComponentType, x: number, y: number) => void;
  onComponentInteractionStart: () => void;
  onComponentDrag: (bandId: string, componentId: string, x: number, y: number) => void;
  onComponentMoveStop: (bandId: string, componentId: string, x: number, y: number) => void;
  onComponentResize: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onComponentResizeStop: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onClearGuides: () => void;
  onComponentContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, componentId: string) => void;
  onBandContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, localX: number, localY: number) => void;
  onCanvasContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, localX: number, localY: number) => void;
  onPageContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  const pageConfig = designer.pageConfig;
  const labelGutter = 176;
  const visibleBands = designer.bands.filter(
    (band) => band.enabled !== false && isBandVisibleForGroups(band, designer.groups)
  );
  const innerWidth = contentWidth(pageConfig);
  const innerHeight = Math.max(contentHeight(pageConfig), visibleBands.reduce((sum, band) => sum + band.height, 0));
  const pageHeight = Math.max(pageConfig.heightPx, innerHeight + pageConfig.marginTop + pageConfig.marginBottom);
  const selectedItems = selection?.kind === "components" ? selection.items : [];
  const page = (
    <div style={{ width: (labelGutter + pageConfig.widthPx) * zoom, height: pageHeight * zoom, position: "relative" }}>
      <div
        className="origin-top-left bg-white shadow-[0_16px_40px_rgba(23,32,51,0.22)]"
        style={{
          position: "absolute",
          left: labelGutter * zoom,
          width: pageConfig.widthPx,
          minHeight: pageHeight,
          transform: `scale(${zoom})`,
          transformOrigin: "top left"
        }}
        onMouseDown={(event) => {
          const target = event.target as HTMLElement;
          if (!target.closest("[data-report-band-id], [data-report-component-id]")) onSelectBand("");
        }}
        onContextMenu={onPageContextMenu}
      >
        <div className="relative" style={{ width: pageConfig.widthPx, minHeight: pageHeight }}>
          <div
            className="pointer-events-none absolute border border-dashed border-slate-300"
            style={{
              left: pageConfig.marginLeft,
              top: pageConfig.marginTop,
              width: innerWidth,
              height: innerHeight
            }}
          />
          <div
            className="absolute"
            style={{
              left: pageConfig.marginLeft,
              top: pageConfig.marginTop,
              width: innerWidth,
              minHeight: innerHeight
            }}
          >
            {visibleBands.map((band) => (
              <BandCanvas
                key={band.id}
                band={band}
                pageConfig={pageConfig}
                zoom={zoom}
                showGrid={showGrid}
                snapToGrid={snapToGrid}
                selectedItems={selectedItems.filter((item) => item.bandId === band.id)}
                activeGuides={activeGuides.filter((guide) => guide.bandId === band.id)}
                isBandSelected={selection?.kind === "band" && selection.bandId === band.id}
                onSelectBand={() => onSelectBand(band.id)}
                onSelectComponent={onSelectComponent}
                onSelectionBox={onSelectionBox}
                onDropComponent={onDropComponent}
                onComponentInteractionStart={onComponentInteractionStart}
                onComponentDrag={onComponentDrag}
                onComponentMoveStop={onComponentMoveStop}
                onComponentResize={onComponentResize}
                onComponentResizeStop={onComponentResizeStop}
                onBandHeightChange={onBandHeightChange}
                onFitBandHeightToContent={onFitBandHeightToContent}
                onClearGuides={onClearGuides}
                onComponentContextMenu={onComponentContextMenu}
                onBandContextMenu={onBandContextMenu}
                onCanvasContextMenu={onCanvasContextMenu}
                labelGutter={labelGutter}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto w-max">
      {showRulers ? (
        <div className="grid" style={{ gridTemplateColumns: "32px auto", gridTemplateRows: "24px auto" }}>
          <div className="border-b border-r border-slate-300 bg-slate-100" />
          <div className="flex">
            <div className="border-b border-slate-300 bg-slate-100" style={{ width: labelGutter * zoom }} />
            <HorizontalRuler width={pageConfig.widthPx * zoom} zoom={zoom} />
          </div>
          <VerticalRuler height={pageHeight * zoom} zoom={zoom} />
          {page}
        </div>
      ) : (
        page
      )}
    </div>
  );
}

function BandCanvas({
  band,
  pageConfig,
  zoom,
  showGrid,
  snapToGrid,
  selectedItems,
  activeGuides,
  isBandSelected,
  onSelectBand,
  onSelectComponent,
  onSelectionBox,
  onDropComponent,
  onComponentInteractionStart,
  onComponentDrag,
  onComponentMoveStop,
  onComponentResize,
  onComponentResizeStop,
  onBandHeightChange,
  onFitBandHeightToContent,
  onClearGuides,
  onComponentContextMenu,
  onBandContextMenu,
  onCanvasContextMenu,
  labelGutter
}: {
  band: ReportBandDefinition;
  pageConfig: ReportPageConfig;
  zoom: number;
  showGrid: boolean;
  snapToGrid: boolean;
  selectedItems: ComponentSelection[];
  activeGuides: AlignmentGuide[];
  isBandSelected: boolean;
  onSelectBand: () => void;
  onSelectComponent: (bandId: string, componentId: string, additive: boolean) => void;
  onSelectionBox: (bandId: string, componentIds: string[], additive: boolean) => void;
  onDropComponent: (bandId: string, type: ReportComponentType, x: number, y: number) => void;
  onComponentInteractionStart: () => void;
  onComponentDrag: (bandId: string, componentId: string, x: number, y: number) => void;
  onComponentMoveStop: (bandId: string, componentId: string, x: number, y: number) => void;
  onComponentResize: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onComponentResizeStop: (bandId: string, componentId: string, patch: Partial<ReportComponentDefinition>) => void;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onClearGuides: () => void;
  onComponentContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, componentId: string) => void;
  onBandContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, localX: number, localY: number) => void;
  onCanvasContextMenu: (event: ReactMouseEvent<HTMLElement>, bandId: string, localX: number, localY: number) => void;
  labelGutter: number;
}) {
  const bandRef = useRef<HTMLDivElement | null>(null);
  const [selectionBox, setSelectionBox] = useState<SelectionBox | null>(null);
  const [bandSnapGuide, setBandSnapGuide] = useState<{ y: number; label: string } | null>(null);
  const grid = pageConfig.gridSize;
  const selectedIds = new Set(selectedItems.map((item) => item.componentId));
  const sortedComponents = [...band.components].sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1));
  const contentBottom = bandContentBottom(band);
  const hasOverflow = bandHasOverflow(band);

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/x-report-component") as ReportComponentType;
    if (!type) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = snap((event.clientX - rect.left) / zoom, grid, snapToGrid);
    const y = snap((event.clientY - rect.top) / zoom, grid, snapToGrid);
    onDropComponent(band.id, type, x, y);
  };

  const localPoint = (event: MouseEvent | ReactMouseEvent<HTMLDivElement>) => {
    const rect = bandRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min((event.clientX - rect.left) / zoom, contentWidth(pageConfig))),
      y: Math.max(0, Math.min((event.clientY - rect.top) / zoom, band.height))
    };
  };

  const startSelectionBox = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.target !== event.currentTarget) return;
    event.preventDefault();
    event.stopPropagation();
    const additive = event.ctrlKey || event.metaKey;
    const start = localPoint(event);
    let moved = false;

    const onMove = (moveEvent: MouseEvent) => {
      moved = true;
      const current = localPoint(moveEvent);
      setSelectionBox(normalizeRect(start, current));
    };
    const onUp = (upEvent: MouseEvent) => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      const current = localPoint(upEvent);
      const box = normalizeRect(start, current);
      setSelectionBox(null);

      if (!moved || box.width < 3 || box.height < 3) {
        onSelectBand();
        return;
      }

      const ids = band.components.filter((component) => intersects(box, component)).map((component) => component.id);
      onSelectionBox(band.id, ids, additive);
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  return (
    <div
      ref={bandRef}
      data-report-band-id={band.id}
      className={cn(
        "relative border-b border-slate-300",
        isBandSelected && "ring-2 ring-accent",
        hasOverflow && "border-b-2 border-amber-500"
      )}
      style={{
        height: band.height,
        backgroundColor: band.backgroundColor || "#ffffff",
        overflow: "visible",
        backgroundImage: showGrid
          ? `linear-gradient(to right, rgba(37,99,235,0.11) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.11) 1px, transparent 1px)`
          : undefined,
        backgroundSize: showGrid ? `${grid}px ${grid}px` : undefined
      }}
      onMouseDown={startSelectionBox}
      onContextMenu={(event) => {
        const point = localPoint(event);
        onCanvasContextMenu(event, band.id, point.x, point.y);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      <div
        className={cn(
          "absolute top-0 z-[9000] flex items-center justify-end gap-2 border-b border-r border-slate-400 bg-slate-700 px-3 text-right text-[10px] font-bold uppercase leading-4 text-white",
          hasOverflow && "bg-amber-700"
        )}
        style={{
          left: -(pageConfig.marginLeft + labelGutter),
          width: labelGutter,
          height: band.height
        }}
        onMouseDown={(event) => {
          event.stopPropagation();
          onSelectBand();
        }}
        onContextMenu={(event) => onBandContextMenu(event, band.id, pageConfig.gridSize, pageConfig.gridSize)}
      >
        {hasOverflow ? (
          <span
            className="shrink-0 text-amber-100"
            title="Existem componentes ultrapassando o limite desta Band."
            aria-label="Existem componentes ultrapassando o limite desta Band."
          >
            <AlertTriangle size={14} />
          </span>
        ) : null}
        {hasPrintWhenExpression(band.printWhenExpression) ? (
          <span
            className="shrink-0 text-blue-100"
            title="Possui Print When Expression"
            aria-label="Possui Print When Expression"
          >
            <Eye size={14} />
          </span>
        ) : null}
        {bandLabel(band)}
      </div>
      {hasOverflow ? (
        <div
          className="pointer-events-none absolute z-[9020] h-0.5 bg-amber-500"
          style={{ left: 0, right: 0, top: band.height - 1 }}
          title="Existem componentes ultrapassando o limite desta Band."
        />
      ) : null}
      {bandSnapGuide ? (
        <>
          <div
            className="pointer-events-none absolute z-[9030] h-0.5 bg-blue-500"
            style={{ left: 0, right: 0, top: bandSnapGuide.y - 1 }}
          />
          <div
            className="pointer-events-none absolute z-[9031] flex items-center justify-end px-2 text-[10px] font-semibold text-blue-700"
            style={{
              left: -(pageConfig.marginLeft + labelGutter),
              width: labelGutter,
              top: Math.max(0, bandSnapGuide.y - 22)
            }}
          >
            {bandSnapGuide.label}
          </div>
        </>
      ) : null}
      {activeGuides.map((guide) => (
        <div
          key={`${guide.orientation}-${guide.position}`}
          className="pointer-events-none absolute z-[8990] bg-pink-500"
          style={
            guide.orientation === "vertical"
              ? { left: guide.position, top: 0, width: 1, height: "100%" }
              : { left: 0, top: guide.position, width: "100%", height: 1 }
          }
        />
      ))}
      {selectionBox ? (
        <div
          className="pointer-events-none absolute z-[8980] border border-blue-500 bg-blue-500/10"
          style={{
            left: selectionBox.x,
            top: selectionBox.y,
            width: selectionBox.width,
            height: selectionBox.height
          }}
        />
      ) : null}
      {sortedComponents.map((component) => (
        <ComponentRnd
          key={component.id}
          band={band}
          component={component}
          grid={grid}
          zoom={zoom}
          snapToGrid={snapToGrid}
          selected={selectedIds.has(component.id)}
          onSelect={(additive) => onSelectComponent(band.id, component.id, additive)}
          onInteractionStart={onComponentInteractionStart}
          onDrag={(x, y) => onComponentDrag(band.id, component.id, x, y)}
          onMoveStop={(x, y) => onComponentMoveStop(band.id, component.id, x, y)}
          onResize={(patch) => onComponentResize(band.id, component.id, patch)}
          onResizeStop={(patch) => onComponentResizeStop(band.id, component.id, patch)}
          onClearGuides={onClearGuides}
          onContextMenu={(event) => onComponentContextMenu(event, band.id, component.id)}
        />
      ))}
      <div
        className="absolute bottom-0 left-0 right-0 z-[9010] h-2 cursor-row-resize"
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const startY = event.clientY;
          const startHeight = band.height;
          const onMove = (moveEvent: MouseEvent) => {
            const rawHeight = Math.max(bandMinHeight, startHeight + (moveEvent.clientY - startY) / zoom);
            const snapped = snapBandHeightToContent(rawHeight, band);
            setBandSnapGuide(snapped.snapped ? { y: contentBottom, label: "Snap: limite do componente" } : null);
            onBandHeightChange(band.id, snapped.height);
          };
          const onUp = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
            setBandSnapGuide(null);
          };
          document.addEventListener("mousemove", onMove);
          document.addEventListener("mouseup", onUp);
        }}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onFitBandHeightToContent(band.id);
        }}
      />
    </div>
  );
}

function ComponentRnd({
  band,
  component,
  grid,
  zoom,
  snapToGrid,
  selected,
  onSelect,
  onInteractionStart,
  onDrag,
  onMoveStop,
  onResize,
  onResizeStop,
  onClearGuides,
  onContextMenu
}: {
  band: ReportBandDefinition;
  component: ReportComponentDefinition;
  grid: number;
  zoom: number;
  snapToGrid: boolean;
  selected: boolean;
  onSelect: (additive: boolean) => void;
  onInteractionStart: () => void;
  onDrag: (x: number, y: number) => void;
  onMoveStop: (x: number, y: number) => void;
  onResize: (patch: Partial<ReportComponentDefinition>) => void;
  onResizeStop: (patch: Partial<ReportComponentDefinition>) => void;
  onClearGuides: () => void;
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void;
}) {
  return (
    <Rnd
      bounds="parent"
      disableDragging={component.locked}
      enableResizing={selected && !component.locked}
      dragGrid={snapToGrid ? [grid, grid] : undefined}
      resizeGrid={snapToGrid ? [grid, grid] : undefined}
      scale={zoom}
      size={{ width: component.width, height: component.height }}
      position={{ x: component.x, y: component.y }}
      style={{ zIndex: component.zIndex ?? 1 }}
      resizeHandleComponent={
        selected && !component.locked
          ? {
              topLeft: <ResizeHandle />,
              topRight: <ResizeHandle />,
              bottomLeft: <ResizeHandle />,
              bottomRight: <ResizeHandle />,
              top: <ResizeHandle />,
              right: <ResizeHandle />,
              bottom: <ResizeHandle />,
              left: <ResizeHandle />
            }
          : undefined
      }
      onDragStart={() => {
        onInteractionStart();
        onClearGuides();
      }}
      onDrag={(_event, data) => onDrag(data.x, data.y)}
      onDragStop={(_event, data) => onMoveStop(data.x, data.y)}
      onResizeStart={() => {
        onInteractionStart();
        onClearGuides();
      }}
      onResize={(_event, _direction, ref, _delta, position) =>
        onResize({
          x: position.x,
          y: position.y,
          width: ref.offsetWidth,
          height: ref.offsetHeight
        })
      }
      onResizeStop={(_event, _direction, ref, _delta, position) =>
        onResizeStop(
          clampComponentToBand(
            {
              ...component,
              x: position.x,
              y: position.y,
              width: ref.offsetWidth,
              height: ref.offsetHeight
            },
            band.height,
            ref.parentElement?.clientWidth ?? component.width
          )
        )
      }
    >
      <div
        data-report-band-id={band.id}
        data-report-component-id={component.id}
        className={cn(
          "h-full w-full overflow-hidden border",
          selected ? "border-accent ring-2 ring-blue-100" : "border-slate-400",
          component.locked && "cursor-not-allowed opacity-80",
          !component.locked && "cursor-move",
          component.visible === false && "opacity-40"
        )}
        style={componentBoxStyle(component)}
        onMouseDown={(event) => {
          onSelect(event.ctrlKey || event.metaKey);
        }}
        onContextMenu={onContextMenu}
      >
        {component.locked ? (
          <span className="pointer-events-none absolute right-1 top-1 z-20 rounded bg-slate-800 p-1 text-white" title="Componente bloqueado">
            <Lock size={11} />
          </span>
        ) : null}
        {component.visible === false ? (
          <span
            className="pointer-events-none absolute bottom-1 right-1 z-20 rounded bg-slate-700 p-1 text-white"
            title="Componente oculto no Preview e no PDF"
            aria-label="Componente oculto"
          >
            <EyeOff size={11} />
          </span>
        ) : null}
        {hasPrintWhenExpression(componentPrintWhenExpression(component)) ? (
          <span
            className="pointer-events-none absolute left-1 top-1 z-20 rounded bg-blue-700 p-1 text-white"
            title="Possui Print When Expression"
            aria-label="Possui Print When Expression"
          >
            <Eye size={11} />
          </span>
        ) : null}
        <ComponentPreview component={component} />
      </div>
    </Rnd>
  );
}

function ResizeHandle() {
  return <span className="block h-2.5 w-2.5 rounded-sm border border-white bg-blue-600 shadow" />;
}

function ComponentPreview({ component }: { component: ReportComponentDefinition }) {
  const props = component.props;
  if (component.type === "richText") {
    const source = stringProp(props, "html") || stringProp(props, "text");
    if ((stringProp(component.style, "markup") || "html") === "none") {
      return <div className="w-full min-w-0 overflow-hidden [text-overflow:inherit] [white-space:inherit]">{source}</div>;
    }
    return <div className="w-full min-w-0 overflow-hidden [text-overflow:inherit] [white-space:inherit]" dangerouslySetInnerHTML={{ __html: sanitizeRichText(source) }} />;
  }
  if (component.type === "pageNumber") {
    return <span>{stringProp(props, "expression") || "$PAGE_NUMBER"}</span>;
  }
  if (component.type === "dateTime") {
    return <span>{formatDesignerDate(new Date(), stringProp(props, "format") || "dd/MM/yyyy HH:mm")}</span>;
  }
  if (component.type === "image") {
    return <DesignerImagePreview component={component} />;
  }
  if (component.type === "line") {
    const orientation = stringProp(props, "orientation") === "vertical" ? "vertical" : "horizontal";
    const lineWidth = Math.max(1, numberProp(component.style, "borderWidth", 1));
    const lineStyle = normalizedLineStyle(component.style);
    const lineColor = stringProp(component.style, "borderColor") || stringProp(component.style, "color") || "#172033";
    return (
      <div
        className={orientation === "vertical" ? "mx-auto h-full" : "my-auto w-full"}
        style={
          orientation === "vertical"
            ? { width: 0, borderLeft: `${lineWidth}px ${lineStyle} ${lineColor}` }
            : { height: 0, borderTop: `${lineWidth}px ${lineStyle} ${lineColor}` }
        }
      />
    );
  }
  if (component.type === "rectangle") {
    return null;
  }
  if (component.type === "table") {
    const columns = arrayProp<TableColumn>(props, "columns");
    const showBorders = booleanProp(props, "showBorders", true);
    const allowOverflow = booleanProp(props, "allowOverflow", false);
    const rowHeight = Math.max(12, numberProp(props, "rowHeight", 24));
    const headerHeight = Math.max(12, numberProp(props, "headerHeight", 28));
    const borderWidth = Math.max(0, numberProp(component.style, "borderWidth", 1));
    const borderStyle = stringProp(component.style, "borderStyle") || "solid";
    const borderColor = stringProp(component.style, "borderColor") || "#d7dee8";
    const cellStyle: CSSProperties = {
      border: showBorders && borderWidth > 0 && borderStyle !== "none" ? `${borderWidth}px ${borderStyle} ${borderColor}` : 0,
      padding: 0
    };
    return (
      <div className="h-full w-full text-[10px]" style={{ overflow: allowOverflow ? "visible" : "hidden" }}>
        <table className="border-collapse" style={{ width: allowOverflow ? "max-content" : "100%", minWidth: "100%", tableLayout: "fixed" }}>
          {booleanProp(props, "showHeader", true) ? (
            <thead className="bg-slate-100 font-bold">
              <tr>
                {columns.map((column) => (
                  <th key={column.fieldName} style={{ ...cellStyle, width: column.width, height: headerHeight }}>
                    <div className="px-1" style={{ height: headerHeight, overflow: allowOverflow ? "visible" : "hidden" }}>{column.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            <tr>
              {columns.map((column) => (
                <td key={column.fieldName} style={{ ...cellStyle, width: column.width, height: rowHeight }}>
                  <div className="px-1" style={{ height: rowHeight, overflow: allowOverflow ? "visible" : "hidden" }}>$F{"{"}{column.fieldName}{"}"}</div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    );
  }
  if (component.type === "barcode") {
    return (
      <div className="grid h-full w-full place-items-center border border-dashed border-slate-500 bg-white p-1">
        <div className="w-full">
          <div className="h-5 bg-[repeating-linear-gradient(90deg,#172033_0,#172033_2px,transparent_2px,transparent_5px)]" />
          <div className="mt-1 truncate text-center text-[9px]">{stringProp(props, "value") || "BARCODE"}</div>
        </div>
      </div>
    );
  }
  if (component.type === "list") {
    return (
      <div className="w-full text-xs">
        <div>{booleanProp(props, "showBullets", true) ? "- " : ""}{stringProp(props, "itemTemplate") || "$F{campo}"}</div>
        <div className="opacity-50">{booleanProp(props, "showBullets", true) ? "- " : ""}...</div>
      </div>
    );
  }
  if (component.type === "subreport") {
    return <PlaceholderPreview icon={<FileStack size={20} />} title={stringProp(props, "label") || "Sub-relatório"} />;
  }
  if (component.type === "chart") {
    return <PlaceholderPreview icon={<BarChart3 size={20} />} title={stringProp(props, "title") || "Gráfico"} />;
  }
  return <span className="w-full min-w-0 overflow-hidden [text-overflow:inherit] [white-space:inherit]">{componentText(component)}</span>;
}

function PlaceholderPreview({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="grid h-full w-full place-items-center border border-dashed border-slate-400 bg-slate-50 text-center text-xs text-slate-600">
      <div className="grid justify-items-center gap-1">
        {icon}
        <span>{title}</span>
      </div>
    </div>
  );
}

function PropertiesSidebar({
  selectedBand,
  selectedComponent,
  selectedComponents,
  selectedResource,
  selectedCount,
  selection,
  fields,
  parameters,
  variables,
  pageConfig,
  onPageConfigChange,
  onBandHeightChange,
  onFitBandHeightToContent,
  onBandEnabledChange,
  onBandPatch,
  onRemoveBand,
  onComponentPatch,
  onMultiPatch,
  onMultiStylePatch,
  onComponentPropsPatch,
  onComponentStylePatch,
  canPaste,
  canPasteStyle,
  onStyleReset,
  onStyleCopy,
  onStylePaste,
  onDelete,
  onDuplicate,
  onCopy,
  onPaste,
  onLayer,
  onCopyExpression,
  collapsed,
  onToggleCollapsed
}: {
  selectedBand: ReportBandDefinition | null;
  selectedComponent: ReportComponentDefinition | null;
  selectedComponents: ResolvedComponent[];
  selectedResource: SelectedResourceDetails | null;
  selectedCount: number;
  selection: Selection;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  pageConfig: ReportPageConfig;
  onPageConfigChange: (pageConfig: ReportPageConfig) => void;
  onBandHeightChange: (bandId: string, height: number) => void;
  onFitBandHeightToContent: (bandId: string) => void;
  onBandEnabledChange: (bandId: string, enabled: boolean) => void;
  onBandPatch: (bandId: string, patch: Partial<ReportBandDefinition>) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
  onComponentPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onMultiPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onMultiStylePatch: (patch: JsonObject) => void;
  onComponentPropsPatch: (patch: JsonObject) => void;
  onComponentStylePatch: (patch: JsonObject) => void;
  canPaste: boolean;
  canPasteStyle: boolean;
  onStyleReset: () => void;
  onStyleCopy: () => void;
  onStylePaste: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onLayer: (action: LayerAction) => void;
  onCopyExpression: (expression: string) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  if (collapsed) {
    return (
      <aside className="min-h-0 border-l border-line bg-white px-1.5 py-3">
        <Button type="button" variant="ghost" className="h-9 w-9 px-0" onClick={onToggleCollapsed} title="Expandir Propriedades">
          <PanelRightOpen size={17} />
        </Button>
      </aside>
    );
  }

  return (
    <aside className="min-h-0 overflow-auto border-l border-line bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase text-muted">Propriedades</h2>
        <Button type="button" variant="ghost" className="h-8 px-2" onClick={onToggleCollapsed} title="Minimizar Propriedades">
          <PanelRightClose size={16} />
        </Button>
      </div>
      {!selection || selection.kind === "page" ? (
        <div className="grid gap-3">
          <PropertySection id="page-properties" title="Page Properties">
          <PageSettingsPanel pageConfig={pageConfig} onChange={onPageConfigChange} />
          </PropertySection>
          <div className="rounded-md bg-slate-50 p-3 text-xs text-muted">
            Selecione uma Band, componente ou recurso no Report Inspector para editar suas propriedades.
          </div>
        </div>
      ) : null}
      {selection?.kind === "band" && selectedBand ? (
        <BandPropertiesPanel
          band={selectedBand}
          fields={fields}
          parameters={parameters}
          variables={variables}
          onHeightChange={onBandHeightChange}
          onFitHeightToContent={onFitBandHeightToContent}
          onEnabledChange={onBandEnabledChange}
          onBandPatch={onBandPatch}
          onRemoveBand={onRemoveBand}
        />
      ) : null}
      {selection?.kind === "components" && selectedCount > 1 ? (
        <MultiComponentPropertiesPanel
          selectedComponents={selectedComponents}
          onMultiPatch={onMultiPatch}
          onMultiStylePatch={onMultiStylePatch}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onPaste={onPaste}
          canPaste={canPaste}
          onLayer={onLayer}
        />
      ) : null}
      {selection?.kind === "components" && selectedCount === 1 && selectedComponent ? (
        <AdvancedComponentPropertiesPanel
          component={selectedComponent}
          fields={fields}
          parameters={parameters}
          variables={variables}
          pageConfig={pageConfig}
          canPasteStyle={canPasteStyle}
          onComponentPatch={onComponentPatch}
          onPropsPatch={onComponentPropsPatch}
          onStylePatch={onComponentStylePatch}
          onStyleReset={onStyleReset}
          onStyleCopy={onStyleCopy}
          onStylePaste={onStylePaste}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onPaste={onPaste}
          canPaste={canPaste}
          onLayer={onLayer}
        />
      ) : null}
      {selection?.kind === "resource" && selectedResource ? (
        <ResourceDetailsPanel resource={selectedResource} onCopyExpression={onCopyExpression} />
      ) : null}
    </aside>
  );
}

function PropertySection({
  id,
  title,
  defaultOpen = true,
  children
}: {
  id: string;
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = usePersistentBoolean(`report-designer:properties-section:${id}`, defaultOpen);
  return (
    <section className="rounded-md border border-line bg-white">
      <button
        type="button"
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-muted"
        onClick={() => setOpen((value) => !value)}
      >
        <span>{title}</span>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      {open ? <div className="grid gap-3 border-t border-line p-3">{children}</div> : null}
    </section>
  );
}

function BandPropertiesPanel({
  band,
  fields,
  parameters,
  variables,
  onHeightChange,
  onFitHeightToContent,
  onEnabledChange,
  onBandPatch,
  onRemoveBand
}: {
  band: ReportBandDefinition;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  onHeightChange: (bandId: string, height: number) => void;
  onFitHeightToContent: (bandId: string) => void;
  onEnabledChange: (bandId: string, enabled: boolean) => void;
  onBandPatch: (bandId: string, patch: Partial<ReportBandDefinition>) => void;
  onRemoveBand: (band: ReportBandDefinition) => void;
}) {
  const contentBottom = bandContentBottom(band);
  const hasOverflow = bandHasOverflow(band);
  return (
    <div className="grid gap-3">
      <PropertySection id="band-properties" title="Band Properties">
        <Field label="Name">
          <Input value={bandLabel(band)} disabled />
        </Field>
        <Field label="Type">
          <Input value={band.type} disabled />
        </Field>
        <NumberField label="Height" value={band.height} min={bandMinHeight} onChange={(value) => onHeightChange(band.id, value)} />
        <div className={cn("grid gap-1 rounded-md border p-3 text-xs", hasOverflow ? "border-amber-200 bg-amber-50 text-amber-800" : "border-line bg-slate-50 text-muted")}>
          <div className="flex items-center justify-between gap-2">
            <span>Altura atual</span>
            <strong className="text-ink">{Math.round(band.height)}px</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Maior limite inferior</span>
            <strong className="text-ink">{Math.round(contentBottom)}px</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Status</span>
            <strong className={hasOverflow ? "text-amber-800" : "text-teal-700"}>
              {hasOverflow ? "Componentes ultrapassando a Band" : "OK"}
            </strong>
          </div>
        </div>
        <Button type="button" variant="secondary" onClick={() => onFitHeightToContent(band.id)}>
          Ajustar altura ao conteúdo
        </Button>
        <BooleanField
          label="Visible"
          checked={band.enabled !== false}
          disabled={band.id === "detail"}
          onChange={(checked) => onEnabledChange(band.id, checked)}
        />
        <Field label="Removable">
          <Input value={isRemovableBand(band) ? "Yes" : "No"} disabled />
        </Field>
        <ColorField
          label="Background"
          value={band.backgroundColor || "#ffffff"}
          onChange={(value) => onBandPatch(band.id, { backgroundColor: value })}
        />
        <Field label="Split type" hint="A paginação atual mantém cada Band como um bloco indivisível. Prevent e Immediate ainda não estão disponíveis.">
          <Select value="Stretch" onChange={(event) => onBandPatch(band.id, { splitType: event.target.value as ReportBandDefinition["splitType"] })}>
            <option value="Stretch">Stretch</option>
            <option value="Prevent" disabled>Prevent (indisponível)</option>
            <option value="Immediate" disabled>Immediate (indisponível)</option>
          </Select>
        </Field>
        <PrintWhenExpressionField
          value={band.printWhenExpression ?? ""}
          fields={fields}
          parameters={parameters}
          variables={variables}
          onChange={(value) => onBandPatch(band.id, { printWhenExpression: value })}
        />
        <Button type="button" variant="ghost" disabled={!isRemovableBand(band)} onClick={() => onRemoveBand(band)}>
          <Trash2 size={16} />
          Remove Band
        </Button>
      </PropertySection>
    </div>
  );
}

function MultiComponentPropertiesPanel({
  selectedComponents,
  onMultiPatch,
  onMultiStylePatch,
  onDelete,
  onDuplicate,
  onCopy,
  onPaste,
  canPaste,
  onLayer
}: {
  selectedComponents: ResolvedComponent[];
  onMultiPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onMultiStylePatch: (patch: JsonObject) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  canPaste: boolean;
  onLayer: (action: LayerAction) => void;
}) {
  const components = selectedComponents.map(({ component }) => component);
  const allText = components.length > 0 && components.every((component) => isTextComponent(component.type));
  const commonVisible = commonValue(components.map((component) => component.visible));
  const commonLocked = commonValue(components.map((component) => component.locked));
  const commonX = commonValue(components.map((component) => component.x));
  const commonY = commonValue(components.map((component) => component.y));
  const commonWidth = commonValue(components.map((component) => component.width));
  const commonHeight = commonValue(components.map((component) => component.height));
  const commonStyle = (key: string) => commonValue(components.map((component) => component.style[key]));

  return (
    <div className="grid gap-3">
      <PropertySection id="multi-properties" title="Properties">
        <p className="text-sm text-muted">{components.length} components selected.</p>
        <CommonComponentActions onDelete={onDelete} onDuplicate={onDuplicate} onCopy={onCopy} onPaste={onPaste} canPaste={canPaste} onLayer={onLayer} />
        <div className="grid grid-cols-2 gap-2">
          <MixedNumberField label="X" value={commonX} onChange={(value) => onMultiPatch({ x: value })} />
          <MixedNumberField label="Y" value={commonY} onChange={(value) => onMultiPatch({ y: value })} />
          <MixedNumberField label="Width" value={commonWidth} min={1} onChange={(value) => onMultiPatch({ width: value })} />
          <MixedNumberField label="Height" value={commonHeight} min={1} onChange={(value) => onMultiPatch({ height: value })} />
        </div>
        <BooleanField label="Visible" checked={commonVisible === undefined ? false : Boolean(commonVisible)} mixed={commonVisible === undefined} onChange={(checked) => onMultiPatch({ visible: checked })} />
        <BooleanField label="Locked" checked={commonLocked === undefined ? false : Boolean(commonLocked)} mixed={commonLocked === undefined} onChange={(checked) => onMultiPatch({ locked: checked })} />
      </PropertySection>
      {allText ? (
        <PropertySection id="multi-text-properties" title="Text Properties">
          <FontFamilyField value={String(commonStyle("fontFamily") || "Inter")} mixed={commonStyle("fontFamily") === undefined} onChange={(value) => onMultiStylePatch({ fontFamily: value })} />
          <MixedNumberField label="Font size" value={commonStyle("fontSize")} min={1} onChange={(value) => onMultiStylePatch({ fontSize: value })} />
          <ColorField label="Color" value={String(commonStyle("color") || "#172033")} onChange={(value) => onMultiStylePatch({ color: value })} />
          <Field label="Text align">
            <Select value={String(commonStyle("textAlign") || "")} onChange={(event) => onMultiStylePatch({ textAlign: event.target.value })}>
              <option value="">Mixed</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
              <option value="justify">Justified</option>
            </Select>
          </Field>
          <Field label="Vertical align">
            <Select value={String(commonStyle("verticalAlign") || "")} onChange={(event) => onMultiStylePatch({ verticalAlign: event.target.value })}>
              <option value="">Mixed</option>
              <option value="top">Top</option>
              <option value="middle">Middle</option>
              <option value="bottom">Bottom</option>
            </Select>
          </Field>
        </PropertySection>
      ) : null}
    </div>
  );
}

function AdvancedComponentPropertiesPanel({
  component,
  fields,
  parameters,
  variables,
  pageConfig,
  canPasteStyle,
  onComponentPatch,
  onPropsPatch,
  onStylePatch,
  onStyleReset,
  onStyleCopy,
  onStylePaste,
  onDelete,
  onDuplicate,
  onCopy,
  onPaste,
  canPaste,
  onLayer
}: {
  component: ReportComponentDefinition;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  pageConfig: ReportPageConfig;
  canPasteStyle: boolean;
  onComponentPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onPropsPatch: (patch: JsonObject) => void;
  onStylePatch: (patch: JsonObject) => void;
  onStyleReset: () => void;
  onStyleCopy: () => void;
  onStylePaste: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  canPaste: boolean;
  onLayer: (action: LayerAction) => void;
}) {
  const text = isTextComponent(component.type);
  return (
    <div className="grid gap-3">
      <CommonComponentActions onDelete={onDelete} onDuplicate={onDuplicate} onCopy={onCopy} onPaste={onPaste} canPaste={canPaste} onLayer={onLayer} />
      <PropertySection id="component-properties" title="Properties">
        <ComponentGeneralProperties
          component={component}
          fields={fields}
          parameters={parameters}
          variables={variables}
          onComponentPatch={onComponentPatch}
          onPropsPatch={onPropsPatch}
          onStylePatch={onStylePatch}
        />
      </PropertySection>
      {component.type === "staticText" ? (
        <PropertySection id="static-text-properties" title="Static Text Properties">
          <Field label="Text">
            <Textarea value={stringProp(component.props, "text")} onChange={(event) => onPropsPatch({ text: event.target.value })} />
          </Field>
        </PropertySection>
      ) : null}
      {textFieldComponentTypes.includes(component.type) ? (
        <PropertySection id="text-field-properties" title="Text Field Properties">
          <TextFieldProperties component={component} fields={fields} parameters={parameters} variables={variables} onPropsPatch={onPropsPatch} />
        </PropertySection>
      ) : null}
      {component.type === "richText" ? (
        <PropertySection id="rich-text-properties" title="Rich Text Properties">
          <Field label="HTML">
            <Textarea rows={6} value={stringProp(component.props, "html")} onChange={(event) => onPropsPatch({ html: event.target.value })} />
          </Field>
          <p className="text-xs text-muted">Allowed tags: b, strong, i, em, u, br, span. Inline events are removed before rendering.</p>
        </PropertySection>
      ) : null}
      {text || component.type === "table" ? (
        <PropertySection id="text-properties" title="Text Properties">
          <TextProperties style={component.style} isRichText={component.type === "richText"} onPatch={onStylePatch} />
        </PropertySection>
      ) : null}
      {component.type === "image" ? (
        <PropertySection id="image-properties" title="Image Properties">
          <ImageProperties props={component.props} onPatch={onPropsPatch} />
        </PropertySection>
      ) : null}
      {component.type === "line" ? (
        <PropertySection id="line-properties" title="Line Properties">
          <LineProperties component={component} onPropsPatch={onPropsPatch} onStylePatch={onStylePatch} />
        </PropertySection>
      ) : null}
      {component.type === "rectangle" ? (
        <PropertySection id="rectangle-properties" title="Rectangle Properties">
          <RectangleProperties component={component} onPropsPatch={onPropsPatch} onStylePatch={onStylePatch} />
        </PropertySection>
      ) : null}
      {component.type === "table" ? (
        <PropertySection id="table-properties" title="Table Properties">
          <TableProps props={component.props} fields={fields} onPatch={onPropsPatch} />
        </PropertySection>
      ) : null}
      {component.type === "barcode" || component.type === "list" || component.type === "subreport" || component.type === "chart" || component.type === "pageNumber" || component.type === "dateTime" ? (
        <PropertySection id="component-specific-properties" title={`${componentLabels[component.type]} Properties`}>
          <ComponentPropsPanel component={component} fields={fields} parameters={parameters} variables={variables} onPatch={onPropsPatch} />
        </PropertySection>
      ) : null}
      {component.type !== "line" ? (
        <PropertySection id="border-properties" title="Border Properties" defaultOpen={false}>
          <BorderProperties style={component.style} onPatch={onStylePatch} />
        </PropertySection>
      ) : null}
      <PropertySection id="print-properties" title="Print / Visibility Properties" defaultOpen={false}>
        <PrintProperties component={component} onComponentPatch={onComponentPatch} onPropsPatch={onPropsPatch} />
      </PropertySection>
      <PropertySection id="style-actions" title="Style Actions" defaultOpen={false}>
        <div className="grid grid-cols-3 gap-2">
          <Button type="button" variant="secondary" onClick={onStyleReset}>Reset style</Button>
          <Button type="button" variant="secondary" onClick={onStyleCopy}>Copy style</Button>
          <Button type="button" variant="secondary" onClick={onStylePaste} disabled={!canPasteStyle} title={!canPasteStyle ? "Copie o estilo de um componente antes de colar." : "Aplicar o estilo copiado"}>Paste style</Button>
        </div>
        <div className="rounded-md bg-slate-50 p-2 text-xs text-muted">Grid: {pageConfig.gridSize}px</div>
      </PropertySection>
    </div>
  );
}

function ComponentGeneralProperties({
  component,
  fields,
  parameters,
  variables,
  onComponentPatch,
  onPropsPatch,
  onStylePatch
}: {
  component: ReportComponentDefinition;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  onComponentPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onPropsPatch: (patch: JsonObject) => void;
  onStylePatch: (patch: JsonObject) => void;
}) {
  const canRename = componentCanRename(component);
  const stretchType = normalizedStretchType(component.props);
  const positionType = normalizedPositionType(component.props);
  return (
    <>
      <Field label="id">
        <Input value={component.id} readOnly />
      </Field>
      <Field label="name / label" hint={!canRename ? "Este tipo de componente não possui um nome editável." : undefined}>
        <Input
          value={componentRenameText(component)}
          disabled={!canRename}
          placeholder={canRename ? "" : "Nome não editável"}
          onChange={(event) => {
            const patch = componentRenamePatch(component, event.target.value);
            if (patch) onPropsPatch(patch);
          }}
        />
      </Field>
      <Field label="type">
        <Input value={component.type} readOnly />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="x" value={component.x} min={0} onChange={(value) => onComponentPatch({ x: value })} />
        <NumberField label="y" value={component.y} min={0} onChange={(value) => onComponentPatch({ y: value })} />
        <NumberField label="width" value={component.width} min={1} onChange={(value) => onComponentPatch({ width: value })} />
        <NumberField label="height" value={component.height} min={1} onChange={(value) => onComponentPatch({ height: value })} />
        <NumberField label="zIndex" value={component.zIndex ?? 1} min={0} onChange={(value) => onComponentPatch({ zIndex: value })} />
      </div>
      <BooleanField label="visible" checked={component.visible !== false} onChange={(checked) => onComponentPatch({ visible: checked })} />
      <BooleanField label="locked" checked={component.locked} onChange={(checked) => onComponentPatch({ locked: checked })} />
      <PrintWhenExpressionField
        value={componentPrintWhenExpression(component)}
        fields={fields}
        parameters={parameters}
        variables={variables}
        onChange={(value) => onComponentPatch({ printWhenExpression: value })}
      />
      <Field label="stretchType" hint="Relative to Band Height acompanha alterações na altura da Band. Relative to Tallest Object ainda não está disponível.">
        <Select value={stretchType} onChange={(event) => onPropsPatch({ stretchType: event.target.value })}>
          <option value={REPORT_STRETCH_NONE}>{REPORT_STRETCH_NONE}</option>
          <option value="Relative to Tallest Object" disabled>Relative to Tallest Object (indisponível)</option>
          <option value={REPORT_STRETCH_BAND_HEIGHT}>{REPORT_STRETCH_BAND_HEIGHT}</option>
        </Select>
      </Field>
      <Field label="positionType" hint="Fix Relative to Bottom mantém a distância do componente ao rodapé quando a altura da Band muda. Float ainda não é suportado nesta POC.">
        <Select value={positionType} onChange={(event) => onPropsPatch({ positionType: event.target.value })}>
          <option value={REPORT_POSITION_TOP}>{REPORT_POSITION_TOP}</option>
          <option value="Float" disabled>Float (indisponível)</option>
          <option value={REPORT_POSITION_BOTTOM}>{REPORT_POSITION_BOTTOM}</option>
        </Select>
      </Field>
      <BooleanField label="removeLineWhenBlank" checked={booleanProp(component.props, "removeLineWhenBlank", false)} onChange={(checked) => onPropsPatch({ removeLineWhenBlank: checked })} />
      <ColorField label="backgroundColor" value={stringProp(component.style, "backgroundColor") || "#ffffff"} onChange={(value) => onStylePatch({ backgroundColor: value })} />
      <Field label="mode">
        <Select value={stringProp(component.style, "mode") || "Transparent"} onChange={(event) => onStylePatch({ mode: event.target.value })}>
          <option value="Transparent">Transparent</option>
          <option value="Opaque">Opaque</option>
        </Select>
      </Field>
    </>
  );
}

function DesignerImagePreview({ component }: { component: ReportComponentDefinition }) {
  const rawSource = stringProp(component.props, "src");
  const source = sanitizeReportImageUrl(rawSource);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [source]);

  const objectFit = normalizedImageObjectFit(component.props);
  const horizontalAlign = normalizedImageHorizontalAlign(component.props);
  const verticalAlign = normalizedImageVerticalAlign(component.props);
  const justifyContent = horizontalAlign === "left" ? "flex-start" : horizontalAlign === "right" ? "flex-end" : "center";
  const alignItems = verticalAlign === "top" ? "flex-start" : verticalAlign === "bottom" ? "flex-end" : "center";

  if (!source || failed) {
    return (
      <div className="grid h-full w-full place-items-center border border-dashed border-slate-400 px-2 text-center text-xs text-muted">
        {failed || rawSource.trim() ? "Imagem inválida ou indisponível" : "Nenhuma imagem selecionada"}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden" style={{ justifyContent, alignItems }}>
      <img
        src={source}
        alt=""
        onError={() => setFailed(true)}
        style={{
          objectFit,
          objectPosition: `${horizontalAlign} ${verticalAlign === "middle" ? "center" : verticalAlign}`,
          width: objectFit === "none" ? "auto" : "100%",
          height: objectFit === "none" ? "auto" : "100%",
          maxWidth: "100%",
          maxHeight: "100%",
          display: "block"
        }}
      />
    </div>
  );
}

function PrintWhenExpressionField({
  value,
  fields,
  parameters,
  variables,
  onChange
}: {
  value: string;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  onChange: (value: string) => void;
}) {
  const validation = validatePrintWhenExpression(value);
  const hasValue = value.trim().length > 0;
  const insertExpression = (expression: string) => {
    if (!expression) return;
    onChange(appendExpressionToken(value, expression));
  };

  return (
    <div className="grid gap-2">
      <Field
        label="Print When Expression"
        hint="Define uma condição para imprimir/renderizar este item. Exemplo: $F{valor_total} > 0"
      >
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="$F{valor_total} > 0"
          title="Define uma condição para imprimir/renderizar este item. Exemplo: $F{valor_total} > 0"
        />
      </Field>
      <div className="grid gap-2 md:grid-cols-3">
        <ExpressionInsertSelect label="Inserir Field" prefix="F" options={fields.map((field) => field.name)} onInsert={insertExpression} />
        <ExpressionInsertSelect label="Inserir Parameter" prefix="P" options={parameters.map((parameter) => parameter.name)} onInsert={insertExpression} />
        <ExpressionInsertSelect label="Inserir Variable" prefix="V" options={variables.map((variable) => variable.name)} onInsert={insertExpression} />
      </div>
      <div
        className={cn(
          "rounded-md border px-2 py-1 text-xs",
          !hasValue && "border-line bg-slate-50 text-muted",
          hasValue && validation.valid && "border-teal-200 bg-teal-50 text-teal-700",
          hasValue && !validation.valid && "border-red-200 bg-red-50 text-red-700"
        )}
      >
        {!hasValue ? "Vazio: sempre renderiza." : validation.valid ? "Expressão válida." : validation.error}
      </div>
    </div>
  );
}

function ExpressionInsertSelect({
  label,
  prefix,
  options,
  onInsert
}: {
  label: string;
  prefix: "F" | "P" | "V";
  options: string[];
  onInsert: (expression: string) => void;
}) {
  return (
    <Field label={label}>
      <Select value="" onChange={(event) => onInsert(event.target.value ? `$${prefix}{${event.target.value}}` : "")}>
        <option value="">Selecione</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function TextFieldProperties({
  component,
  fields,
  parameters,
  variables,
  onPropsPatch
}: {
  component: ReportComponentDefinition;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  onPropsPatch: (patch: JsonObject) => void;
}) {
  const expressionType = component.type === "fieldText" ? "Field" : component.type === "parameterText" ? "Parameter" : "Variable";
  const options =
    component.type === "fieldText"
      ? fields.map((field) => field.name)
      : component.type === "parameterText"
        ? parameters.map((parameter) => parameter.name)
        : variables.map((variable) => variable.name);
  const prefix = component.type === "fieldText" ? "F" : component.type === "parameterText" ? "P" : "V";
  const evaluationTime = stringProp(component.props, "evaluationTime") === "Report" ? "Report" : "Now";

  return (
    <>
      <ExpressionSelect label={expressionType} value={stringProp(component.props, "expression")} options={options} prefix={prefix} onPatch={onPropsPatch} />
      <Field label="expressionType" hint="Determinado pelo tipo do componente.">
        <Input value={expressionType} readOnly />
      </Field>
      <Field label="evaluationTime" hint="Now usa o contexto atual. Report usa as variáveis consolidadas do relatório. Page, Column e Group ainda não estão disponíveis.">
        <Select value={evaluationTime} onChange={(event) => onPropsPatch({ evaluationTime: event.target.value })}>
          <option value="Now">Now</option>
          <option value="Report">Report</option>
          <option value="Page" disabled>Page (indisponível)</option>
          <option value="Column" disabled>Column (indisponível)</option>
          <option value="Group" disabled>Group (indisponível)</option>
        </Select>
      </Field>
      <BooleanField label="blankWhenNull" checked={booleanProp(component.props, "blankWhenNull", false)} onChange={(checked) => onPropsPatch({ blankWhenNull: checked })} />
      <Field label="pattern / format">
        <Select value={stringProp(component.props, "format")} onChange={(event) => onPropsPatch({ format: event.target.value })}>
          <option value="">None</option>
          <option value="number">number</option>
          <option value="decimal">decimal</option>
          <option value="money">money</option>
          <option value="percent">percent</option>
          <option value="date">date</option>
          <option value="datetime">datetime</option>
          <option value="time">time</option>
        </Select>
      </Field>
    </>
  );
}

function TextProperties({ style, isRichText, onPatch }: { style: JsonObject; isRichText: boolean; onPatch: (patch: JsonObject) => void }) {
  const textOverflow = stringProp(style, "textOverflow") === "ellipsis" ? "ellipsis" : "clip";
  return (
    <>
      <FontFamilyField value={stringProp(style, "fontFamily") || "Inter"} onChange={(value) => onPatch({ fontFamily: value })} />
      <NumberField label="fontSize" value={numberProp(style, "fontSize", 13)} min={1} onChange={(value) => onPatch({ fontSize: value })} />
      <div className="grid grid-cols-2 gap-2">
        <BooleanField label="bold" checked={stringProp(style, "fontWeight") === "bold"} onChange={(checked) => onPatch({ fontWeight: checked ? "bold" : "normal" })} />
        <BooleanField label="italic" checked={stringProp(style, "fontStyle") === "italic"} onChange={(checked) => onPatch({ fontStyle: checked ? "italic" : "normal" })} />
        <BooleanField label="underline" checked={booleanProp(style, "underline", false)} onChange={(checked) => onPatch({ underline: checked })} />
        <BooleanField label="strikeThrough" checked={booleanProp(style, "strikeThrough", false)} onChange={(checked) => onPatch({ strikeThrough: checked })} />
      </div>
      <ColorField label="color" value={stringProp(style, "color") || "#172033"} onChange={(value) => onPatch({ color: value })} />
      <Field label="textAlign">
        <Select value={stringProp(style, "textAlign") || "left"} onChange={(event) => onPatch({ textAlign: event.target.value })}>
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
          <option value="justify">Justified</option>
        </Select>
      </Field>
      <Field label="verticalAlign">
        <Select value={stringProp(style, "verticalAlign") || "middle"} onChange={(event) => onPatch({ verticalAlign: event.target.value })}>
          <option value="top">Top</option>
          <option value="middle">Middle</option>
          <option value="bottom">Bottom</option>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="lineHeight" value={numberProp(style, "lineHeight", 1.2)} min={0.5} step={0.1} onChange={(value) => onPatch({ lineHeight: value })} />
        <NumberField label="letterSpacing" value={numberProp(style, "letterSpacing", 0)} step={0.1} onChange={(value) => onPatch({ letterSpacing: value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="paddingTop" value={numberProp(style, "paddingTop", numberProp(style, "padding", 4))} min={0} onChange={(value) => onPatch({ paddingTop: value })} />
        <NumberField label="paddingRight" value={numberProp(style, "paddingRight", numberProp(style, "padding", 4))} min={0} onChange={(value) => onPatch({ paddingRight: value })} />
        <NumberField label="paddingBottom" value={numberProp(style, "paddingBottom", numberProp(style, "padding", 4))} min={0} onChange={(value) => onPatch({ paddingBottom: value })} />
        <NumberField label="paddingLeft" value={numberProp(style, "paddingLeft", numberProp(style, "padding", 4))} min={0} onChange={(value) => onPatch({ paddingLeft: value })} />
      </div>
      <Field label="textOverflow" hint="Stretch não está disponível nesta POC; use Clip ou Ellipsis.">
        <Select value={textOverflow} onChange={(event) => onPatch({ textOverflow: event.target.value })}>
          <option value="clip">Clip</option>
          <option value="ellipsis">Ellipsis</option>
        </Select>
      </Field>
      <Field label="markup" hint={isRichText ? "HTML permite apenas b, strong, i, em, u, br e span; atributos e scripts são removidos." : "HTML está disponível somente para Rich Text."}>
        <Select value={stringProp(style, "markup") || (isRichText ? "html" : "none")} onChange={(event) => onPatch({ markup: event.target.value })}>
          <option value="none">None</option>
          <option value="html" disabled={!isRichText}>HTML</option>
        </Select>
      </Field>
    </>
  );
}

function ImageProperties({ props, onPatch }: { props: JsonObject; onPatch: (patch: JsonObject) => void }) {
  return (
    <>
      <Field label="src" hint="Aceita somente HTTP, HTTPS ou data:image base64. javascript: e file:// são bloqueados.">
        <Input value={stringProp(props, "src")} onChange={(event) => onPatch({ src: event.target.value })} />
      </Field>
      <Field label="objectFit">
        <Select value={normalizedImageObjectFit(props)} onChange={(event) => onPatch({ objectFit: event.target.value })}>
          <option value="contain">contain</option>
          <option value="cover">cover</option>
          <option value="fill">fill</option>
          <option value="none">none</option>
        </Select>
      </Field>
      <Field label="horizontalAlign">
        <Select value={normalizedImageHorizontalAlign(props)} onChange={(event) => onPatch({ horizontalAlign: event.target.value })}>
          <option value="left">left</option>
          <option value="center">center</option>
          <option value="right">right</option>
        </Select>
      </Field>
      <Field label="verticalAlign">
        <Select value={normalizedImageVerticalAlign(props)} onChange={(event) => onPatch({ verticalAlign: event.target.value })}>
          <option value="top">top</option>
          <option value="middle">middle</option>
          <option value="bottom">bottom</option>
        </Select>
      </Field>
    </>
  );
}

function LineProperties({
  component,
  onPropsPatch,
  onStylePatch
}: {
  component: ReportComponentDefinition;
  onPropsPatch: (patch: JsonObject) => void;
  onStylePatch: (patch: JsonObject) => void;
}) {
  return (
    <>
      <Field label="orientation">
        <Select value={stringProp(component.props, "orientation") || "horizontal"} onChange={(event) => onPropsPatch({ orientation: event.target.value })}>
          <option value="horizontal">horizontal</option>
          <option value="vertical">vertical</option>
        </Select>
      </Field>
      <NumberField label="lineWidth" value={Math.max(1, numberProp(component.style, "borderWidth", 1))} min={1} onChange={(value) => onStylePatch({ borderWidth: value })} />
      <Field label="lineStyle">
        <Select value={normalizedLineStyle(component.style)} onChange={(event) => onStylePatch({ borderStyle: event.target.value })}>
          <option value="solid">solid</option>
          <option value="dashed">dashed</option>
          <option value="dotted">dotted</option>
        </Select>
      </Field>
      <ColorField label="lineColor" value={stringProp(component.style, "borderColor") || "#172033"} onChange={(value) => onStylePatch({ borderColor: value })} />
    </>
  );
}

function RectangleProperties({
  component,
  onPropsPatch,
  onStylePatch
}: {
  component: ReportComponentDefinition;
  onPropsPatch: (patch: JsonObject) => void;
  onStylePatch: (patch: JsonObject) => void;
}) {
  return (
    <>
      <ColorField label="fillColor" value={rectangleBackgroundColor(component.style, component.props)} onChange={(value) => { onPropsPatch({ fill: value }); onStylePatch({ backgroundColor: value }); }} />
      <ColorField label="borderColor" value={rectangleBorderColor(component.style, component.props)} onChange={(value) => { onPropsPatch({ border: value }); onStylePatch({ borderColor: value }); }} />
      <NumberField label="borderWidth" value={numberProp(component.style, "borderWidth", 1)} min={0} onChange={(value) => onStylePatch({ borderWidth: value })} />
      <Field label="borderStyle">
        <Select value={stringProp(component.style, "borderStyle") || "solid"} onChange={(event) => onStylePatch({ borderStyle: event.target.value })}>
          <option value="solid">solid</option>
          <option value="dashed">dashed</option>
          <option value="dotted">dotted</option>
          <option value="none">none</option>
        </Select>
      </Field>
      <NumberField label="borderRadius" value={numberProp(component.style, "borderRadius", 0)} min={0} onChange={(value) => onStylePatch({ borderRadius: value })} />
      <Field label="mode">
        <Select value={stringProp(component.style, "mode") || "Opaque"} onChange={(event) => onStylePatch({ mode: event.target.value })}>
          <option value="Transparent">Transparent</option>
          <option value="Opaque">Opaque</option>
        </Select>
      </Field>
    </>
  );
}

function BorderProperties({ style, onPatch }: { style: JsonObject; onPatch: (patch: JsonObject) => void }) {
  const fallback = numberProp(style, "borderWidth", 0);
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="borderTopWidth" value={numberProp(style, "borderTopWidth", fallback)} min={0} onChange={(value) => onPatch({ borderTopWidth: value })} />
        <NumberField label="borderRightWidth" value={numberProp(style, "borderRightWidth", fallback)} min={0} onChange={(value) => onPatch({ borderRightWidth: value })} />
        <NumberField label="borderBottomWidth" value={numberProp(style, "borderBottomWidth", fallback)} min={0} onChange={(value) => onPatch({ borderBottomWidth: value })} />
        <NumberField label="borderLeftWidth" value={numberProp(style, "borderLeftWidth", fallback)} min={0} onChange={(value) => onPatch({ borderLeftWidth: value })} />
      </div>
      <ColorField label="borderColor" value={stringProp(style, "borderColor") || "#d7dee8"} onChange={(value) => onPatch({ borderColor: value })} />
      <Field label="borderStyle">
        <Select value={stringProp(style, "borderStyle") || "solid"} onChange={(event) => onPatch({ borderStyle: event.target.value })}>
          <option value="solid">solid</option>
          <option value="dashed">dashed</option>
          <option value="dotted">dotted</option>
          <option value="none">none</option>
        </Select>
      </Field>
      <NumberField label="borderRadius" value={numberProp(style, "borderRadius", 0)} min={0} onChange={(value) => onPatch({ borderRadius: value })} />
    </>
  );
}

function PrintProperties({
  component,
  onComponentPatch,
  onPropsPatch
}: {
  component: ReportComponentDefinition;
  onComponentPatch: (patch: Partial<ReportComponentDefinition>) => void;
  onPropsPatch: (patch: JsonObject) => void;
}) {
  return (
    <>
      <BooleanField label="visible" checked={component.visible !== false} onChange={(checked) => onComponentPatch({ visible: checked })} />
      <BooleanField label="removeLineWhenBlank" checked={booleanProp(component.props, "removeLineWhenBlank", false)} onChange={(checked) => onPropsPatch({ removeLineWhenBlank: checked })} />
      <p className="text-xs text-muted">Em layout absoluto, removeLineWhenBlank oculta o componente vazio sem reposicionar os demais.</p>
    </>
  );
}

function PageSettingsPanel({
  pageConfig,
  onChange
}: {
  pageConfig: ReportPageConfig;
  onChange: (pageConfig: ReportPageConfig) => void;
}) {
  const unit = pageConfig.unit ?? "px";
  const displayWidth = unit === "mm" ? pageConfig.widthPx / REPORT_MM_TO_PX : pageConfig.widthPx;
  const displayHeight = unit === "mm" ? pageConfig.heightPx / REPORT_MM_TO_PX : pageConfig.heightPx;
  const updateSize = (size: ReportPageSize) => onChange(pageConfigForSize(pageConfig, size));
  const updateOrientation = (orientation: "portrait" | "landscape") =>
    onChange(pageConfigForOrientation(pageConfig, orientation));
  const updateCustomDimension = (axis: "width" | "height", value: number) => {
    if (!Number.isFinite(value)) return;
    const pixels = Math.max(200, unit === "mm" ? value * REPORT_MM_TO_PX : value);
    onChange({
      ...pageConfig,
      size: "CUSTOM",
      [axis === "width" ? "widthPx" : "heightPx"]: Math.round(pixels),
      [axis === "width" ? "customWidth" : "customHeight"]: value
    });
  };

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Tamanho">
          <Select value={pageConfig.size} onChange={(event) => updateSize(event.target.value as ReportPageSize)}>
            <option value="A3">A3</option>
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="LETTER">Letter</option>
            <option value="LEGAL">Legal</option>
            <option value="CUSTOM">Custom</option>
          </Select>
        </Field>
        <Field label="Orientação">
          <Select value={pageConfig.orientation} onChange={(event) => updateOrientation(event.target.value as "portrait" | "landscape")}>
            <option value="portrait">Retrato</option>
            <option value="landscape">Paisagem</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Unidade">
          <Select
            value={unit}
            onChange={(event) => {
              const nextUnit = event.target.value as ReportPageUnit;
              onChange({
                ...pageConfig,
                unit: nextUnit,
                customWidth: nextUnit === "mm" ? pageConfig.widthPx / REPORT_MM_TO_PX : pageConfig.widthPx,
                customHeight: nextUnit === "mm" ? pageConfig.heightPx / REPORT_MM_TO_PX : pageConfig.heightPx
              });
            }}
          >
            <option value="px">px</option>
            <option value="mm">mm</option>
          </Select>
        </Field>
        <Field label="Largura">
          <Input
            type="number"
            min={unit === "mm" ? 52 : 200}
            step={unit === "mm" ? 0.1 : 1}
            disabled={pageConfig.size !== "CUSTOM"}
            value={Number(displayWidth.toFixed(unit === "mm" ? 1 : 0))}
            onChange={(event) => updateCustomDimension("width", Number(event.target.value))}
          />
        </Field>
        <Field label="Altura">
          <Input
            type="number"
            min={unit === "mm" ? 52 : 200}
            step={unit === "mm" ? 0.1 : 1}
            disabled={pageConfig.size !== "CUSTOM"}
            value={Number(displayHeight.toFixed(unit === "mm" ? 1 : 0))}
            onChange={(event) => updateCustomDimension("height", Number(event.target.value))}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Margem superior" value={pageConfig.marginTop} onChange={(value) => onChange({ ...pageConfig, marginTop: Math.max(0, value) })} />
        <NumberField label="Margem direita" value={pageConfig.marginRight} onChange={(value) => onChange({ ...pageConfig, marginRight: Math.max(0, value) })} />
        <NumberField label="Margem inferior" value={pageConfig.marginBottom} onChange={(value) => onChange({ ...pageConfig, marginBottom: Math.max(0, value) })} />
        <NumberField label="Margem esquerda" value={pageConfig.marginLeft} onChange={(value) => onChange({ ...pageConfig, marginLeft: Math.max(0, value) })} />
      </div>
      <NumberField label="Grid size" value={pageConfig.gridSize} onChange={(value) => onChange({ ...pageConfig, gridSize: Math.max(1, Math.round(value)) })} />
      <div className="grid gap-2 rounded-md border border-line bg-slate-50 p-3">
        <BooleanField
          label="Mostrar grade"
          checked={pageConfig.showGrid !== false}
          onChange={(checked) => onChange({ ...pageConfig, showGrid: checked })}
          title="Mostrar grade"
        />
        <BooleanField
          label="Encaixar na grade"
          checked={pageConfig.snapToGrid !== false}
          onChange={(checked) => onChange({ ...pageConfig, snapToGrid: checked })}
          title="Encaixar componentes na grade"
        />
        <BooleanField
          label="Mostrar guias"
          checked={pageConfig.showGuides !== false}
          onChange={(checked) => onChange({ ...pageConfig, showGuides: checked })}
          title="Mostrar guias de alinhamento"
        />
        <BooleanField
          label="Mostrar réguas"
          checked={pageConfig.showRulers !== false}
          onChange={(checked) => onChange({ ...pageConfig, showRulers: checked })}
          title="Mostrar réguas em pixels"
        />
      </div>
      <p className="text-xs text-muted">Dimensões internas: {pageConfig.widthPx} × {pageConfig.heightPx}px.</p>
    </div>
  );
}

function CommonComponentActions({
  onDelete,
  onDuplicate,
  onCopy,
  onPaste,
  canPaste,
  onLayer
}: {
  onDelete: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  canPaste: boolean;
  onLayer: (action: LayerAction) => void;
}) {
  return (
    <Panel className="grid gap-3 p-4">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={onDuplicate}>
          <Copy size={16} />
          Duplicar
        </Button>
        <Button type="button" variant="secondary" onClick={onCopy}>
          Copiar
        </Button>
        <Button type="button" variant="secondary" onClick={onPaste} disabled={!canPaste} title={!canPaste ? "Copie um componente antes de colar." : "Colar componentes copiados"}>
          Colar
        </Button>
        <Button type="button" variant="ghost" onClick={onDelete}>
          Deletar
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" onClick={() => onLayer("front")} title="Trazer para frente">Para frente</Button>
        <Button type="button" variant="secondary" onClick={() => onLayer("back")} title="Enviar para trás">Para trás</Button>
        <Button type="button" variant="secondary" onClick={() => onLayer("forward")}>Avançar</Button>
        <Button type="button" variant="secondary" onClick={() => onLayer("backward")}>Recuar</Button>
      </div>
    </Panel>
  );
}

function ResourceDetailsPanel({
  resource,
  onCopyExpression
}: {
  resource: SelectedResourceDetails;
  onCopyExpression: (expression: string) => void;
}) {
  return (
    <Panel className="grid gap-3 p-4">
      <div>
        <h3 className="font-semibold text-ink">{resource.title}</h3>
        <Input
          className="mt-2 h-9 font-mono text-xs"
          value={resource.expression}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />
      </div>
      <div className="grid gap-2 text-sm">
        <ResourceDetailRow label="Nome" value={resource.name} />
        <ResourceDetailRow label="Label" value={resource.label || resource.name} />
        {resource.type ? <ResourceDetailRow label="Tipo" value={resource.type} /> : null}
        {resource.format ? <ResourceDetailRow label="Formato" value={resource.format} /> : null}
        {resource.extra?.map((item) => (
          <ResourceDetailRow key={item.label} label={item.label} value={item.value} />
        ))}
      </div>
      <Button type="button" variant="secondary" onClick={() => onCopyExpression(resource.expression)}>
        <Copy size={16} />
        Copiar expressão
      </Button>
    </Panel>
  );
}

function ResourceDetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[86px_1fr] gap-2 rounded-md bg-slate-50 px-2 py-1">
      <span className="text-xs font-semibold uppercase text-muted">{label}</span>
      <span className="min-w-0 truncate text-xs text-ink">{value || "-"}</span>
    </div>
  );
}

function ComponentPropsPanel({
  component,
  fields,
  parameters,
  variables,
  onPatch
}: {
  component: ReportComponentDefinition;
  fields: ReportField[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  onPatch: (patch: JsonObject) => void;
}) {
  const props = component.props;
  return (
    <Panel className="grid gap-3 p-4">
      <h3 className="font-semibold text-ink">Conteúdo</h3>
      {component.type === "staticText" ? (
        <Field label="Text">
          <Textarea value={stringProp(props, "text")} onChange={(event) => onPatch({ text: event.target.value })} />
        </Field>
      ) : null}
      {component.type === "richText" ? (
        <>
          <Field label="HTML limitado">
            <Textarea
              rows={6}
              value={stringProp(props, "html")}
              onChange={(event) => onPatch({ html: event.target.value })}
            />
          </Field>
          <p className="text-xs text-muted">Tags aceitas: b, strong, i, em, u, br e span. Atributos são removidos.</p>
        </>
      ) : null}
      {component.type === "fieldText" ? (
        <ExpressionSelect label="Field" value={stringProp(props, "expression")} options={fields.map((field) => field.name)} prefix="F" onPatch={onPatch} />
      ) : null}
      {component.type === "parameterText" ? (
        <ExpressionSelect label="Parameter" value={stringProp(props, "expression")} options={parameters.map((parameter) => parameter.name)} prefix="P" onPatch={onPatch} />
      ) : null}
      {component.type === "variableText" ? (
        <>
          <ExpressionSelect label="Variable" value={stringProp(props, "expression")} options={variables.map((variable) => variable.name)} prefix="V" onPatch={onPatch} />
          <Field label="Formato">
            <Select value={stringProp(props, "format")} onChange={(event) => onPatch({ format: event.target.value })}>
              <option value="">Sem formato</option>
              <option value="number">Número</option>
              <option value="decimal">Decimal</option>
              <option value="money">Moeda</option>
              <option value="percent">Percentual</option>
              <option value="date">Data</option>
              <option value="datetime">Data/hora</option>
            </Select>
          </Field>
        </>
      ) : null}
      {component.type === "pageNumber" ? (
        <Field label="Expression">
          <Select value={stringProp(props, "expression") || "$PAGE_NUMBER"} onChange={(event) => onPatch({ expression: event.target.value })}>
            <option value="$PAGE_NUMBER">$PAGE_NUMBER</option>
            <option value="$TOTAL_PAGES">$TOTAL_PAGES</option>
            <option value="$PAGE_NUMBER / $TOTAL_PAGES">$PAGE_NUMBER / $TOTAL_PAGES</option>
          </Select>
        </Field>
      ) : null}
      {component.type === "dateTime" ? (
        <Field label="Formato">
          <Input
            value={stringProp(props, "format") || "dd/MM/yyyy HH:mm"}
            onChange={(event) => onPatch({ format: event.target.value })}
            placeholder="dd/MM/yyyy HH:mm"
          />
        </Field>
      ) : null}
      {component.type === "image" ? (
        <>
          <Field label="URL da imagem">
            <Input value={stringProp(props, "src")} onChange={(event) => onPatch({ src: event.target.value })} />
          </Field>
          <Field label="Ajuste da imagem">
            <Select value={stringProp(props, "objectFit") || "contain"} onChange={(event) => onPatch({ objectFit: event.target.value })}>
              <option value="contain">Conter</option>
              <option value="cover">Cobrir</option>
              <option value="fill">Preencher</option>
            </Select>
          </Field>
        </>
      ) : null}
      {component.type === "line" ? (
        <Field label="Orientação">
          <Select value={stringProp(props, "orientation") || "horizontal"} onChange={(event) => onPatch({ orientation: event.target.value })}>
            <option value="horizontal">Horizontal</option>
            <option value="vertical">Vertical</option>
          </Select>
        </Field>
      ) : null}
      {component.type === "rectangle" ? (
        <>
          <Field label="Preenchimento">
            <Input value={stringProp(props, "fill") || "#ffffff"} onChange={(event) => onPatch({ fill: event.target.value })} />
          </Field>
          <Field label="Borda">
            <Input value={stringProp(props, "border") || "#172033"} onChange={(event) => onPatch({ border: event.target.value })} />
          </Field>
        </>
      ) : null}
      {component.type === "table" ? <TableProps props={props} fields={fields} onPatch={onPatch} /> : null}
      {component.type === "barcode" ? (
        <>
          <Field label="Texto do placeholder">
            <Input value={stringProp(props, "value")} onChange={(event) => onPatch({ value: event.target.value })} />
          </Field>
          <p className="text-xs text-muted">Este componente renderiza apenas um placeholder visual; não gera um código de barras real.</p>
        </>
      ) : null}
      {component.type === "list" ? (
        <>
          <Field label="Template do item">
            <Textarea
              value={stringProp(props, "itemTemplate")}
              onChange={(event) => onPatch({ itemTemplate: event.target.value })}
              placeholder="$F{produto} - $F{valor}"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={booleanProp(props, "showBullets", true)}
              onChange={(event) => onPatch({ showBullets: event.target.checked })}
            />
            Mostrar marcadores
          </label>
          <NumberField
            label="Espaço entre itens"
            value={numberProp(props, "itemGap", 4)}
            onChange={(value) => onPatch({ itemGap: value })}
          />
        </>
      ) : null}
      {component.type === "subreport" ? (
        <>
          <Field label="Nome">
            <Input value={stringProp(props, "label")} onChange={(event) => onPatch({ label: event.target.value })} />
          </Field>
          <p className="text-xs text-muted">Este componente renderiza apenas um placeholder visual; não executa sub-relatórios.</p>
        </>
      ) : null}
      {component.type === "chart" ? (
        <>
          <Field label="Título">
            <Input value={stringProp(props, "title")} onChange={(event) => onPatch({ title: event.target.value })} />
          </Field>
          <Field label="Tipo do gráfico" hint="Indisponível: o componente de gráfico é apenas um placeholder visual nesta POC.">
            <Select value={stringProp(props, "chartType") || "bar"} disabled title="O renderizador de gráficos ainda não está disponível.">
              <option value="bar">Barras</option>
              <option value="line">Linha</option>
              <option value="pie">Pizza</option>
            </Select>
          </Field>
          <p className="text-xs text-muted">O título altera o placeholder. O tipo permanece somente como metadado até existir renderização de gráficos.</p>
        </>
      ) : null}
    </Panel>
  );
}

function ExpressionSelect({
  label,
  value,
  options,
  prefix,
  onPatch
}: {
  label: string;
  value: string;
  options: string[];
  prefix: "F" | "P" | "V";
  onPatch: (patch: JsonObject) => void;
}) {
  return (
    <>
      <Field label={label}>
        <Select value={extractExpressionName(value)} onChange={(event) => onPatch({ expression: `$${prefix}{${event.target.value}}` })}>
          <option value="">Selecione</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Expression">
        <Input value={value} onChange={(event) => onPatch({ expression: event.target.value })} />
      </Field>
    </>
  );
}

function TableProps({ props, fields, onPatch }: { props: JsonObject; fields: ReportField[]; onPatch: (patch: JsonObject) => void }) {
  const columns = arrayProp<TableColumn>(props, "columns");
  const addColumn = (fieldName: string) => {
    if (!fieldName || columns.some((column) => column.fieldName === fieldName)) return;
    const field = fields.find((candidate) => candidate.name === fieldName);
    onPatch({ columns: [...columns, { fieldName, label: field?.label ?? fieldName, width: 120 }] });
  };

  return (
    <>
      <Field label="Adicionar coluna">
        <Select value="" onChange={(event) => addColumn(event.target.value)}>
          <option value="">Campo</option>
          {fields.map((field) => (
            <option key={field.name} value={field.name}>
              {field.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-2">
        {columns.map((column, index) => (
          <div key={column.fieldName} className="grid grid-cols-[1fr_70px_34px] gap-2">
            <Input
              value={column.label}
              onChange={(event) =>
                onPatch({ columns: columns.map((current, currentIndex) => (currentIndex === index ? { ...current, label: event.target.value } : current)) })
              }
            />
            <Input
              type="number"
              value={column.width}
              onChange={(event) =>
                onPatch({ columns: columns.map((current, currentIndex) => (currentIndex === index ? { ...current, width: Number(event.target.value) } : current)) })
              }
            />
            <Button type="button" variant="ghost" onClick={() => onPatch({ columns: columns.filter((_, currentIndex) => currentIndex !== index) })}>
              -
            </Button>
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={booleanProp(props, "showHeader", true)} onChange={(event) => onPatch({ showHeader: event.target.checked })} />
        Mostrar cabeçalho
      </label>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={booleanProp(props, "showBorders", true)} onChange={(event) => onPatch({ showBorders: event.target.checked })} />
        Mostrar bordas
      </label>
      <NumberField label="rowHeight" value={numberProp(props, "rowHeight", 24)} min={12} onChange={(value) => onPatch({ rowHeight: value })} />
      <NumberField label="headerHeight" value={numberProp(props, "headerHeight", 28)} min={12} onChange={(value) => onPatch({ headerHeight: value })} />
      <BooleanField label="allowOverflow" checked={booleanProp(props, "allowOverflow", false)} onChange={(checked) => onPatch({ allowOverflow: checked })} />
      <BooleanField
        label="repeatHeaderOnPage (indisponível)"
        checked={false}
        disabled
        title="A tabela ainda não possui paginação interna; por isso o cabeçalho não pode ser repetido por página."
        onChange={() => undefined}
      />
    </>
  );
}

function ReportQueryModal({
  report,
  sqlText,
  parameters,
  fields,
  variables,
  isSaving,
  saveError,
  onCancel,
  onSave
}: {
  report: Report;
  sqlText: string;
  parameters: ReportParameter[];
  fields: ReportField[];
  variables: ReportVariable[];
  isSaving: boolean;
  saveError: unknown;
  onCancel: () => void;
  onSave: (input: ReportQuerySaveInput) => Promise<unknown>;
}) {
  const editorRef = useRef<MonacoEditor | null>(null);
  const monacoRef = useRef<MonacoApi | null>(null);
  const [draftSql, setDraftSql] = useState(sqlText);
  const [draftParameters, setDraftParameters] = useState(parameters);
  const [draftFields, setDraftFields] = useState(fields);
  const [sample, setSample] = useState<ReportSqlSampleResult | null>(null);
  const [message, setMessage] = useState<MessageState | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [pendingFields, setPendingFields] = useState<ReportField[] | null>(null);

  const parameterAnalysis = analyzeSqlParameters(draftSql, draftParameters);
  const dirty =
    draftSql !== sqlText ||
    JSON.stringify(draftParameters) !== JSON.stringify(parameters) ||
    JSON.stringify(draftFields) !== JSON.stringify(fields);

  const sqlPayload = () =>
    buildSqlPayload(report.connectionId, draftSql, draftParameters, 50);

  const validateSql = useMutation({
    mutationFn: () => api.reports.validateSql(sqlPayload()),
    onSuccess: (result) =>
      setMessage({
        type: "success",
        text: `SQL validada com sucesso em ${result.elapsedMs}ms. Parâmetros usados: ${result.parameterNames.join(", ") || "nenhum"}.`
      }),
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const discoverFields = useMutation({
    mutationFn: () => api.reports.discoverFields(sqlPayload()),
    onSuccess: (result) => {
      setPendingFields(mergeDiscoveredFields(draftFields, result.fields));
      setMessage({ type: "info", text: `${result.fields.length} field(s) detectado(s). Confirme se deseja substituir a lista atual.` });
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const runSample = useMutation({
    mutationFn: () => api.reports.sampleSql(sqlPayload()),
    onSuccess: (result) => {
      setSample(result);
      setMessage({ type: "success", text: `Amostra executada com ${result.rowCount} linha(s).` });
    },
    onError: (error) => setMessage({ type: "error", text: friendlyError(error) })
  });

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
  };

  const insertSqlText = (value: string) => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) {
      setDraftSql((current) => `${current}${value}`);
      return;
    }

    const position = editor.getPosition();
    if (!position) {
      setDraftSql((current) => `${current}${value}`);
      return;
    }

    editor.executeEdits("report-query", [
      {
        range: new monaco.Range(position.lineNumber, position.column, position.lineNumber, position.column),
        text: value,
        forceMoveMarkers: true
      }
    ]);
    editor.focus();
    setDraftSql(editor.getModel()?.getValue() ?? draftSql);
  };

  const createParameter = (name: string) => {
    if (draftParameters.some((parameter) => parameter.name === name)) return;
    setDraftParameters((current) => [
      ...current,
      {
        id: makeId(),
        name,
        label: name,
        type: "text",
        required: true,
        sampleValue: "",
        defaultValue: ""
      }
    ]);
    setMessage({ type: "info", text: `Parâmetro "${name}" criado. Informe sampleValue/defaultValue antes de validar se ele for obrigatório.` });
  };

  const requestClose = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onCancel();
  };

  const saveQuery = () => {
    void onSave({
      sqlText: draftSql,
      parameters: draftParameters,
      fields: draftFields
    }).catch((error) => setMessage({ type: "error", text: friendlyError(error) }));
  };

  const busy = validateSql.isPending || discoverFields.isPending || runSample.isPending || isSaving;

  return (
    <div className="fixed inset-0 z-[9998] grid place-items-center bg-slate-900/50 p-5">
      <Panel className="grid max-h-[92vh] w-full max-w-[1320px] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-ink">Report Query</h2>
            <p className="mt-1 text-xs text-muted">{report.name}</p>
          </div>
          <Button type="button" variant="ghost" onClick={requestClose}>
            Cancelar
          </Button>
        </div>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_340px] gap-4 overflow-hidden p-5">
          <section className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-4">
            <div
              className="overflow-hidden rounded-lg border border-line"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const expression = event.dataTransfer.getData("application/x-report-query-parameter");
                if (!expression) return;
                // Monaco hit testing under drag/drop is noisy in this embedded designer; use the current cursor position.
                insertSqlText(expression);
              }}
            >
              <Editor
                height="56vh"
                defaultLanguage="sql"
                theme="vs-light"
                value={draftSql}
                onMount={handleEditorMount}
                onChange={(value) => setDraftSql(value ?? "")}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  wordWrap: "on",
                  scrollBeyondLastLine: false,
                  automaticLayout: true
                }}
              />
            </div>

            <div className="min-h-0 overflow-auto">
              {message ? <MessageBox message={message} /> : null}
              {saveError ? <MessageBox message={{ type: "error", text: friendlyError(saveError) }} /> : null}
              <QueryParameterAnalysisPanel analysis={parameterAnalysis} onCreateParameter={createParameter} />
              <QuerySampleTable sample={sample} />
            </div>
          </section>

          <aside className="min-h-0 overflow-auto rounded-lg border border-line bg-slate-50 p-3">
            <QueryResourceSection title="Parameters" count={draftParameters.length}>
              {draftParameters.length > 0 ? (
                <div className="grid gap-2">
                  {draftParameters.map((parameter) => (
                    <div
                      key={parameter.id || parameter.name}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("application/x-report-query-parameter", `:${parameter.name}`)}
                      className="rounded-md border border-line bg-white p-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-ink">{parameter.name}</div>
                          <div className="truncate text-[10px] text-muted">{parameter.label || parameter.name} • {parameter.type}</div>
                          <code className="mt-1 block truncate text-[11px] text-accent">:{parameter.name}</code>
                          <div className="mt-1 truncate text-[10px] text-muted">
                            Valor: {formatCell(parameter.sampleValue || parameter.defaultValue) || "-"}
                          </div>
                        </div>
                        <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => insertSqlText(`:${parameter.name}`)}>
                          Inserir
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">Nenhum parâmetro cadastrado.</p>
              )}
            </QueryResourceSection>

            <QueryResourceSection title="Fields" count={draftFields.length}>
              {draftFields.length > 0 ? (
                <div className="grid gap-1.5">
                  {draftFields.map((field) => (
                    <div key={field.name} className="rounded-md border border-line bg-white px-2 py-1.5">
                      <div className="truncate text-xs font-semibold text-ink">{field.name}</div>
                      <div className="truncate text-[10px] text-muted">{field.label || field.name} • {field.type}{field.pgTypeName ? ` • ${field.pgTypeName}` : ""}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">Nenhum field detectado.</p>
              )}
            </QueryResourceSection>

            <QueryResourceSection title="Variables" count={variables.length}>
              {variables.length > 0 ? (
                <div className="grid gap-1.5">
                  {variables.map((variable) => (
                    <div key={variable.id || variable.name} className="rounded-md border border-line bg-white px-2 py-1.5">
                      <div className="truncate text-xs font-semibold text-ink">{variable.name}</div>
                      <div className="truncate text-[10px] text-muted">{variable.label || variable.name} • {variable.type}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">Nenhuma variável configurada.</p>
              )}
            </QueryResourceSection>
          </aside>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
          <div className="text-xs text-muted">{dirty ? "Alterações não salvas na query." : "Query sincronizada com a versão atual."}</div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={requestClose} disabled={busy}>
              Cancelar
            </Button>
            <Button type="button" variant="secondary" onClick={() => validateSql.mutate()} disabled={busy}>
              <CheckCircle2 size={16} />
              {validateSql.isPending ? "Validando..." : "Validar SQL"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => discoverFields.mutate()} disabled={busy}>
              <ScanSearch size={16} />
              {discoverFields.isPending ? "Detectando..." : "Detectar Fields"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => runSample.mutate()} disabled={busy}>
              <Play size={16} />
              {runSample.isPending ? "Executando..." : "Executar Amostra"}
            </Button>
            <Button type="button" onClick={saveQuery} disabled={busy}>
              <Save size={16} />
              {isSaving ? "Salvando..." : "Salvar Query"}
            </Button>
          </div>
        </div>
      </Panel>

      {pendingFields ? (
        <QueryConfirmModal
          title="Substituir Fields detectados?"
          description={`A descoberta retornou ${pendingFields.length} field(s). Substituir a lista atual atualiza os dropdowns, o Inspector e o preview após salvar.`}
          confirmLabel="Substituir Fields"
          onCancel={() => setPendingFields(null)}
          onConfirm={() => {
            setDraftFields(pendingFields);
            setPendingFields(null);
            setMessage({ type: "success", text: "Fields do modal atualizados. Clique em Salvar Query para persistir." });
          }}
        />
      ) : null}

      {discardOpen ? (
        <QueryConfirmModal
          title="Descartar alterações da query?"
          description="As mudanças feitas neste modal ainda não foram salvas."
          confirmLabel="Descartar"
          danger
          onCancel={() => setDiscardOpen(false)}
          onConfirm={() => {
            setDiscardOpen(false);
            onCancel();
          }}
        />
      ) : null}
    </div>
  );
}

function QueryResourceSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase text-muted">{title}</h3>
        <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-muted">{count}</span>
      </div>
      {children}
    </section>
  );
}

function QueryParameterAnalysisPanel({
  analysis,
  onCreateParameter
}: {
  analysis: SqlParameterAnalysis;
  onCreateParameter: (name: string) => void;
}) {
  return (
    <div className="mb-4 grid gap-3 rounded-md border border-line bg-slate-50 p-3">
      <h3 className="text-sm font-semibold text-ink">Parâmetros usados na query</h3>
      <QueryParameterGroup title="Usados e cadastrados" names={analysis.registered} emptyText="Nenhum parâmetro cadastrado foi usado." />
      <QueryParameterGroup title="Usados e não cadastrados" names={analysis.missing} emptyText="Não há parâmetros pendentes." action={onCreateParameter} />
      <QueryParameterGroup title="Cadastrados e não usados" names={analysis.unused} emptyText="Todos os parâmetros cadastrados estão em uso." />
    </div>
  );
}

function QueryParameterGroup({
  title,
  names,
  emptyText,
  action
}: {
  title: string;
  names: string[];
  emptyText: string;
  action?: (name: string) => void;
}) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase text-muted">{title}</div>
      {names.length === 0 ? <p className="mt-1 text-xs text-muted">{emptyText}</p> : null}
      {names.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {names.map((name) => (
            <div key={name} className="flex items-center gap-2 rounded-md border border-line bg-white px-2.5 py-1.5 text-sm">
              <code className="text-accent">:{name}</code>
              {action ? (
                <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => action(name)}>
                  Criar parâmetro
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function QuerySampleTable({ sample }: { sample: ReportSqlSampleResult | null }) {
  if (!sample) {
    return <div className="rounded-md bg-slate-50 p-4 text-sm text-muted">Execute uma amostra para visualizar as primeiras linhas.</div>;
  }

  return (
    <div className="overflow-auto rounded-md border border-line">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-muted">
          <tr>
            {sample.fields.map((field) => (
              <th key={field.name} className="border-b border-line px-3 py-2">
                {field.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sample.rows.map((row, index) => (
            <tr key={index} className="border-b border-line">
              {sample.fields.map((field) => (
                <td key={field.name} className="px-3 py-2 text-muted">
                  {formatCell(row[field.name])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MessageBox({ message }: { message: MessageState }) {
  return (
    <div
      className={cn(
        "mb-4 rounded-md border p-3 text-sm",
        message.type === "success" && "border-teal-200 bg-teal-50 text-teal-800",
        message.type === "error" && "border-red-200 bg-red-50 text-red-700",
        message.type === "info" && "border-blue-200 bg-blue-50 text-blue-800"
      )}
    >
      {message.text}
    </div>
  );
}

function ParameterEditorModal({
  state,
  parameters,
  sqlText,
  onCancel,
  onSave
}: {
  state: Extract<ResourceEditorState, { kind: "parameter" }>;
  parameters: ReportParameter[];
  sqlText: string;
  onCancel: () => void;
  onSave: (parameter: ReportParameter, originalName?: string) => void;
}) {
  const [draft, setDraft] = useState<ReportParameter>(state.parameter);
  const validation = validateParameterDraft(draft, parameters, state.mode === "edit" ? state.originalName : undefined);
  const renamedSqlUsage = state.originalName && state.originalName !== draft.name && extractNamedParameters(sqlText).includes(state.originalName);
  const patch = (value: Partial<ReportParameter>) => {
    setDraft((current) => {
      const next = { ...current, ...value };
      if (value.type && !isOptionsParameterType(value.type)) {
        delete next.options;
        delete next.queryOptions;
      }
      return next;
    });
  };

  return (
    <EditorModalShell title={state.mode === "add" ? "Adicionar parâmetro" : state.mode === "duplicate" ? "Duplicar parâmetro" : "Editar parâmetro"} onCancel={onCancel} onSave={() => onSave(draft, state.mode === "edit" ? state.originalName : undefined)} saveDisabled={Boolean(validation)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name"><Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} placeholder="param_1" /></Field>
        <Field label="Label"><Input value={draft.label ?? ""} onChange={(event) => patch({ label: event.target.value })} /></Field>
        <Field label="Type">
          <Select value={draft.type} onChange={(event) => patch({ type: event.target.value as ReportParameterType })}>
            {parameterTypes.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
        <label className="mt-7 flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" checked={draft.required} onChange={(event) => patch({ required: event.target.checked })} />
          Obrigatório
        </label>
        <Field label="Default value"><Input value={valueToInput(draft.defaultValue)} onChange={(event) => patch({ defaultValue: inputToValue(event.target.value, draft.type) })} /></Field>
        <Field label="Sample value"><Input value={valueToInput(draft.sampleValue)} onChange={(event) => patch({ sampleValue: inputToValue(event.target.value, draft.type) })} /></Field>
        <Field label="Placeholder"><Input value={draft.placeholder ?? ""} onChange={(event) => patch({ placeholder: event.target.value })} /></Field>
      </div>
      <Field label="Help text"><Textarea value={draft.helpText ?? ""} onChange={(event) => patch({ helpText: event.target.value })} /></Field>
      {isOptionsParameterType(draft.type) ? <ParameterOptionsMiniEditor parameter={draft} onChange={patch} /> : null}
      {renamedSqlUsage ? <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Este parâmetro aparece na SQL como :{state.originalName}. Se renomear, atualize a Report Query.</div> : null}
      {validation ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{validation}</div> : null}
    </EditorModalShell>
  );
}

function FieldEditorModal({ field, onCancel, onSave }: { field: ReportField; onCancel: () => void; onSave: (field: ReportField) => void }) {
  const [draft, setDraft] = useState<ReportField>(field);
  const patch = (value: Partial<ReportField>) => setDraft((current) => ({ ...current, ...value }));

  return (
    <EditorModalShell title={`Editar field: ${field.name}`} onCancel={onCancel} onSave={() => onSave(draft)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name"><Input value={draft.name} readOnly /></Field>
        <Field label="Label"><Input value={draft.label ?? draft.name} onChange={(event) => patch({ label: event.target.value })} /></Field>
        <Field label="Type">
          <Select value={draft.type} onChange={(event) => patch({ type: event.target.value as ReportFieldType })}>
            {["text", "number", "integer", "decimal", "boolean", "date", "datetime", "time", "json", "uuid", "unknown"].map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
        <Field label="Format">
          <Select value={draft.format ?? defaultFieldFormat(draft.type)} onChange={(event) => patch({ format: event.target.value as NonNullable<ReportField["format"]> })}>
            {["text", "number", "decimal", "currency", "money", "percent", "date", "datetime"].map((format) => <option key={format} value={format}>{format}</option>)}
          </Select>
        </Field>
        <label className="mt-7 flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" checked={draft.visible ?? true} onChange={(event) => patch({ visible: event.target.checked })} />
          Visível
        </label>
      </div>
    </EditorModalShell>
  );
}

function VariableEditorModal({
  state,
  variables,
  fields,
  groups,
  onCancel,
  onSave
}: {
  state: Extract<ResourceEditorState, { kind: "variable" }>;
  variables: ReportVariable[];
  fields: ReportField[];
  groups: ReportGroup[];
  onCancel: () => void;
  onSave: (variable: ReportVariable, originalName?: string) => void;
}) {
  const [draft, setDraft] = useState<ReportVariable>(state.variable);
  const validation = validateVariableDraft(draft, variables, fields, groups, state.mode === "edit" ? state.originalName : undefined);
  const patch = (value: Partial<ReportVariable>) =>
    setDraft((current) => {
      const next = { ...current, ...value };
      if (value.resetType && value.resetType !== "group") delete next.resetGroupName;
      if (value.resetType === "group" && !next.resetGroupName) next.resetGroupName = groups[0]?.name ?? "";
      return { ...next, expression: variableExpression(next) };
    });

  return (
    <EditorModalShell title={state.mode === "add" ? "Adicionar variável" : state.mode === "duplicate" ? "Duplicar variável" : "Editar variável"} onCancel={onCancel} onSave={() => onSave(draft, state.mode === "edit" ? state.originalName : undefined)} saveDisabled={Boolean(validation)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name"><Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} /></Field>
        <Field label="Label"><Input value={draft.label ?? ""} onChange={(event) => patch({ label: event.target.value })} /></Field>
        <Field label="Type">
          <Select value={draft.type} onChange={(event) => patch({ type: event.target.value as ReportFieldType })}>{variableTypes.map((type) => <option key={type} value={type}>{type}</option>)}</Select>
        </Field>
        <Field label="Calculation">
          <Select value={draft.calculation ?? "count"} onChange={(event) => patch({ calculation: event.target.value as NonNullable<ReportVariable["calculation"]> })}>{variableCalculations.map((calculation) => <option key={calculation} value={calculation}>{calculation}</option>)}</Select>
        </Field>
        <Field label="Field">
          <Select value={draft.fieldName ?? ""} onChange={(event) => patch({ fieldName: event.target.value })}>
            <option value="">Nenhum</option>
            {fields.map((field) => <option key={field.name} value={field.name}>{field.name}</option>)}
          </Select>
        </Field>
        <Field label="Reset type">
          <Select value={draft.resetType ?? "report"} onChange={(event) => patch({ resetType: event.target.value as NonNullable<ReportVariable["resetType"]> })}>{variableResetTypes.map((resetType) => <option key={resetType} value={resetType}>{resetType}</option>)}</Select>
        </Field>
        {draft.resetType === "group" ? (
          <Field label="Reset group">
            <Select value={draft.resetGroupName ?? ""} onChange={(event) => patch({ resetGroupName: event.target.value })}>
              <option value="">Selecione</option>
              {groups.map((group) => <option key={group.id} value={group.name}>{group.name}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field label="Initial value"><Input value={valueToInput(draft.initialValue)} onChange={(event) => patch({ initialValue: inputToPrimitiveValue(event.target.value, draft.type as ReportParameterType) })} /></Field>
      </div>
      <Field label="Expression"><Input value={variableExpression(draft)} readOnly /></Field>
      {validation ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{validation}</div> : null}
    </EditorModalShell>
  );
}

function GroupEditorModal({
  state,
  groups,
  fields,
  onCancel,
  onSave
}: {
  state: Extract<ResourceEditorState, { kind: "group" }>;
  groups: ReportGroup[];
  fields: ReportField[];
  onCancel: () => void;
  onSave: (group: ReportGroup, originalName?: string) => void;
}) {
  const [draft, setDraft] = useState<ReportGroup>(state.group);
  const validation = validateGroupDraft(draft, groups, fields, state.originalName);
  const patch = (value: Partial<ReportGroup>) => setDraft((current) => ({ ...current, ...value }));

  return (
    <EditorModalShell title={state.mode === "add" ? "Adicionar grupo" : "Editar grupo"} onCancel={onCancel} onSave={() => onSave(draft, state.mode === "add" ? undefined : state.originalName)} saveDisabled={Boolean(validation)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Name"><Input value={draft.name} onChange={(event) => patch({ name: event.target.value })} placeholder="grupo_categoria" /></Field>
        <Field label="Field">
          <Select value={draft.fieldName} onChange={(event) => patch({ fieldName: event.target.value })}>
            <option value="">Selecione</option>
            {fields.map((field) => <option key={field.name} value={field.name}>{field.name}</option>)}
          </Select>
        </Field>
        <Field label="Sort direction">
          <Select value={draft.sortDirection} onChange={(event) => patch({ sortDirection: event.target.value as ReportGroup["sortDirection"] })}>
            <option value="asc">asc</option>
            <option value="desc">desc</option>
          </Select>
        </Field>
        <label className="mt-7 flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" checked={draft.enabled !== false} onChange={(event) => patch({ enabled: event.target.checked })} />
          Ativo
        </label>
      </div>
      {validation ? <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{validation}</div> : null}
    </EditorModalShell>
  );
}

function ParameterOptionsMiniEditor({ parameter, onChange }: { parameter: ReportParameter; onChange: (patch: Partial<ReportParameter>) => void }) {
  const options = parameter.options ?? [];
  const queryOptions = parameter.queryOptions ?? { sql: "", valueField: "id", labelField: "label" };
  const updateOption = (index: number, patch: Partial<NonNullable<ReportParameter["options"]>[number]>) =>
    onChange({ options: options.map((option, currentIndex) => (currentIndex === index ? { ...option, ...patch } : option)) });

  return (
    <div className="grid gap-3 rounded-md bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Opções estáticas</h3>
        <Button type="button" variant="secondary" onClick={() => onChange({ options: [...options, { label: "Nova opção", value: "" }] })}>
          <Plus size={15} />
          Adicionar
        </Button>
      </div>
      {options.map((option, index) => (
        <div key={index} className="grid gap-2 md:grid-cols-[1fr_1fr_40px]">
          <Input value={option.label} onChange={(event) => updateOption(index, { label: event.target.value })} placeholder="Label" />
          <Input value={valueToInput(option.value)} onChange={(event) => updateOption(index, { value: event.target.value })} placeholder="Valor" />
          <Button type="button" variant="ghost" onClick={() => onChange({ options: options.filter((_, currentIndex) => currentIndex !== index) })}><Trash2 size={15} /></Button>
        </div>
      ))}
      <Field label="SQL de opções"><Textarea value={queryOptions.sql} onChange={(event) => onChange({ queryOptions: { ...queryOptions, sql: event.target.value } })} /></Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Value field"><Input value={queryOptions.valueField} onChange={(event) => onChange({ queryOptions: { ...queryOptions, valueField: event.target.value } })} /></Field>
        <Field label="Label field"><Input value={queryOptions.labelField} onChange={(event) => onChange({ queryOptions: { ...queryOptions, labelField: event.target.value } })} /></Field>
      </div>
    </div>
  );
}

function EditorModalShell({
  title,
  children,
  saveDisabled,
  onCancel,
  onSave
}: {
  title: string;
  children: React.ReactNode;
  saveDisabled?: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-900/40 p-6">
      <Panel className="max-h-[calc(100vh-48px)] w-full max-w-3xl overflow-y-auto p-6">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <div className="mt-5 grid gap-4">{children}</div>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button type="button" variant="primary" disabled={saveDisabled} onClick={onSave}>Salvar</Button>
        </div>
      </Panel>
    </div>
  );
}

function QueryConfirmModal({
  title,
  description,
  confirmLabel,
  danger,
  onCancel,
  onConfirm
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[10000] grid place-items-center bg-slate-900/45 p-6">
      <Panel className="w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function UnsavedChangesModal({ onCancel, onDiscard }: { onCancel: () => void; onDiscard: () => void }) {
  return (
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-900/40 p-6">
      <Panel className="w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-ink">Alterações não salvas</h2>
        <p className="mt-2 text-sm text-muted">Você tem mudanças locais no designer. Salve antes de sair ou descarte as alterações.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" onClick={onDiscard}>
            Descartar e sair
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function RemovalConfirmationModal({
  target,
  detail,
  onCancel,
  onConfirm
}: {
  target: string;
  detail: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-slate-900/40 p-6">
      <Panel className="w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-ink">Remover {target}?</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{detail} Esta ação só será persistida ao salvar o Designer.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button type="button" variant="danger" onClick={onConfirm}>
            <Trash2 size={16} />
            Remover
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function HorizontalRuler({ width, zoom }: { width: number; zoom: number }) {
  const ticks = makeTicks(width, zoom);
  return (
    <div className="relative border-b border-slate-300 bg-slate-100 text-[10px] text-slate-500" style={{ width, height: 24 }}>
      {ticks.map((tick) => (
        <div key={tick.value} className="absolute bottom-0 border-l border-slate-400" style={{ left: tick.position, height: tick.major ? 14 : 7 }}>
          {tick.major ? <span className="absolute left-1 top-0">{tick.value}</span> : null}
        </div>
      ))}
    </div>
  );
}

function VerticalRuler({ height, zoom }: { height: number; zoom: number }) {
  const ticks = makeTicks(height, zoom);
  return (
    <div className="relative border-r border-slate-300 bg-slate-100 text-[10px] text-slate-500" style={{ width: 32, height }}>
      {ticks.map((tick) => (
        <div key={tick.value} className="absolute right-0 border-t border-slate-400" style={{ top: tick.position, width: tick.major ? 18 : 8 }}>
          {tick.major ? <span className="absolute left-1 top-0">{tick.value}</span> : null}
        </div>
      ))}
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  step = 1,
  onChange
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={label}>
      <Input type="number" min={min} step={step} value={Number.isFinite(value) ? value : 0} onChange={(event) => onChange(Number(event.target.value))} />
    </Field>
  );
}

function MixedNumberField({
  label,
  value,
  min,
  step = 1,
  onChange
}: {
  label: string;
  value: unknown;
  min?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const numberValue = typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  return (
    <Field label={label}>
      <Input
        type="number"
        min={min}
        step={step}
        placeholder="Mixed"
        value={numberValue}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </Field>
  );
}

function BooleanField({
  label,
  checked,
  mixed = false,
  disabled = false,
  title,
  onChange
}: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  title?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink" title={title}>
      <input type="checkbox" checked={!mixed && checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}{mixed ? " (mixed)" : ""}</span>
    </label>
  );
}

function FontFamilyField({
  value,
  mixed = false,
  onChange
}: {
  value: string;
  mixed?: boolean;
  onChange: (value: string) => void;
}) {
  const currentValue = value.trim() || "Inter";
  const hasKnownFont = fontFamilies.includes(currentValue);
  return (
    <Field label="fontFamily">
      <Select value={mixed ? "" : currentValue} onChange={(event) => onChange(event.target.value)}>
        {mixed ? <option value="">Mixed</option> : null}
        {!mixed && !hasKnownFont ? (
          <option value={currentValue}>{currentValue} (custom)</option>
        ) : null}
        {fontFamilies.map((font) => (
          <option key={font} value={font}>
            {font}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <Input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

function createComponent(
  type: ReportComponentType,
  x: number,
  y: number,
  fields: ReportField[],
  parameters: ReportParameter[],
  variables: ReportVariable[]
): ReportComponentDefinition {
  const fieldName = fields[0]?.name ?? "campo";
  const parameterName = parameters[0]?.name ?? "parametro";
  const variableName = variables[0]?.name ?? "variavel";

  const base: ReportComponentDefinition = {
    id: makeId(),
    type,
    x,
    y,
    width: type === "table" || type === "list" ? 360 : type === "line" ? 180 : 160,
    height: type === "table" || type === "list" ? 100 : type === "line" ? 16 : 32,
    zIndex: 1,
    locked: false,
    visible: true,
    style: defaultStyle(type),
    props: {}
  };

  if (type === "staticText") return { ...base, props: { text: "Texto estático" } };
  if (type === "richText") return { ...base, width: 240, height: 64, props: { html: "<strong>Texto rico</strong><br><em>Texto formatado</em>" } };
  if (type === "fieldText") return { ...base, props: { expression: `$F{${fieldName}}` } };
  if (type === "parameterText") return { ...base, props: { expression: `$P{${parameterName}}` } };
  if (type === "variableText") return { ...base, props: { expression: `$V{${variableName}}` } };
  if (type === "pageNumber") return { ...base, props: { expression: "$PAGE_NUMBER / $TOTAL_PAGES" } };
  if (type === "dateTime") return { ...base, width: 190, props: { format: "dd/MM/yyyy HH:mm" } };
  if (type === "image") return { ...base, width: 180, height: 120, props: { src: "", objectFit: "contain", horizontalAlign: "center", verticalAlign: "middle" } };
  if (type === "line") return { ...base, height: 8, props: { orientation: "horizontal" } };
  if (type === "rectangle") return { ...base, width: 180, height: 70, props: { fill: "#ffffff", border: "#172033" } };
  if (type === "table") {
    return {
      ...base,
      props: {
        columns: fields.slice(0, 3).map((field) => ({ fieldName: field.name, label: field.label ?? field.name, width: 120 })),
        showHeader: true,
        showBorders: true,
        rowHeight: 24,
        headerHeight: 28,
        allowOverflow: false,
        repeatHeaderOnPage: false
      }
    };
  }
  if (type === "barcode") return { ...base, width: 200, height: 64, props: { value: "BARCODE PLACEHOLDER" } };
  if (type === "list") return { ...base, props: { itemTemplate: `$F{${fieldName}}`, showBullets: true, itemGap: 4 } };
  if (type === "subreport") return { ...base, width: 240, height: 90, props: { label: "Sub-relatório", reportId: "" } };
  if (type === "chart") {
    return {
      ...base,
      width: 320,
      height: 180,
      props: { title: "Gráfico", chartType: "bar", categoryField: "", valueField: "" }
    };
  }
  return base;
}

function defaultStyle(type: ReportComponentType): JsonObject {
  return {
    fontFamily: "Inter",
    fontSize: 13,
    fontWeight: "normal",
    fontStyle: "normal",
    color: "#172033",
    backgroundColor: "#ffffff",
    borderColor: type === "rectangle" || type === "line" ? "#172033" : "#d7dee8",
    borderWidth: type === "rectangle" || type === "line" || type === "table" ? 1 : 0,
    borderStyle: "solid",
    borderRadius: 0,
    textAlign: "left",
    verticalAlign: "middle",
    padding: 4,
    lineHeight: 1.2,
    letterSpacing: 0,
    textOverflow: "clip",
    mode: type === "rectangle" ? "Opaque" : "Transparent",
    underline: false,
    strikeThrough: false
  };
}

function componentBoxStyle(component: ReportComponentDefinition): CSSProperties {
  const style = component.style;
  const props = component.props;
  const verticalAlign = stringProp(style, "verticalAlign") || "middle";
  const basePadding = component.type === "line" ? 0 : numberProp(style, "padding", 4);
  const borderWidth = component.type === "line" ? 0 : numberProp(style, "borderWidth", component.type === "rectangle" ? 1 : 0);
  const borderStyle = stringProp(style, "borderStyle") || "solid";
  const configuredBackground = stringProp(style, "backgroundColor");
  const mode =
    stringProp(style, "mode") ||
    (component.type === "rectangle" || (configuredBackground && configuredBackground !== "transparent")
      ? "Opaque"
      : "Transparent");
  const backgroundColor =
    mode === "Transparent"
      ? "transparent"
      : component.type === "rectangle"
        ? rectangleBackgroundColor(style, props)
        : configuredBackground || "transparent";
  const decoration = [
    booleanProp(style, "underline", false) ? "underline" : "",
    booleanProp(style, "strikeThrough", false) ? "line-through" : ""
  ].filter(Boolean).join(" ");
  const overflow = stringProp(style, "textOverflow") || "clip";
  return {
    display: "flex",
    alignItems: verticalAlign === "top" ? "flex-start" : verticalAlign === "bottom" ? "flex-end" : "center",
    justifyContent: textAlignToJustify(stringProp(style, "textAlign") || "left"),
    paddingTop: numberProp(style, "paddingTop", basePadding),
    paddingRight: numberProp(style, "paddingRight", basePadding),
    paddingBottom: numberProp(style, "paddingBottom", basePadding),
    paddingLeft: numberProp(style, "paddingLeft", basePadding),
    fontFamily: stringProp(style, "fontFamily") || "Inter",
    fontSize: numberProp(style, "fontSize", 13),
    fontWeight: stringProp(style, "fontWeight") || "normal",
    fontStyle: stringProp(style, "fontStyle") || "normal",
    lineHeight: numberProp(style, "lineHeight", 1.2),
    letterSpacing: numberProp(style, "letterSpacing", 0),
    textDecoration: decoration || "none",
    color: stringProp(style, "color") || "#172033",
    backgroundColor,
    borderColor: component.type === "rectangle" ? rectangleBorderColor(style, props) : stringProp(style, "borderColor") || "#d7dee8",
    borderTopWidth: component.type === "line" ? 0 : numberProp(style, "borderTopWidth", borderWidth),
    borderRightWidth: component.type === "line" ? 0 : numberProp(style, "borderRightWidth", borderWidth),
    borderBottomWidth: component.type === "line" ? 0 : numberProp(style, "borderBottomWidth", borderWidth),
    borderLeftWidth: component.type === "line" ? 0 : numberProp(style, "borderLeftWidth", borderWidth),
    borderStyle,
    borderRadius: numberProp(style, "borderRadius", 0),
    textAlign: (stringProp(style, "textAlign") || "left") as CSSProperties["textAlign"],
    whiteSpace: overflow === "ellipsis" ? "nowrap" : "normal",
    textOverflow: overflow === "ellipsis" ? "ellipsis" : "clip",
    overflow: component.type === "table" && booleanProp(props, "allowOverflow", false) ? "visible" : "hidden"
  };
}

function rectangleBackgroundColor(style: JsonObject, props: JsonObject): string {
  const configured = stringProp(style, "backgroundColor");
  const legacy = stringProp(props, "fill");
  if (legacy && (!configured || configured === "transparent")) return legacy;
  return configured || legacy || "transparent";
}

function rectangleBorderColor(style: JsonObject, props: JsonObject): string {
  const configured = stringProp(style, "borderColor");
  const legacy = stringProp(props, "border");
  if (legacy && (!configured || configured === "#d7dee8")) return legacy;
  return configured || legacy || "#172033";
}

function normalizedPositionType(props: JsonObject): string {
  return stringProp(props, "positionType") === REPORT_POSITION_BOTTOM ? REPORT_POSITION_BOTTOM : REPORT_POSITION_TOP;
}

function normalizedStretchType(props: JsonObject): string {
  return stringProp(props, "stretchType") === REPORT_STRETCH_BAND_HEIGHT
    ? REPORT_STRETCH_BAND_HEIGHT
    : REPORT_STRETCH_NONE;
}

function normalizedImageObjectFit(props: JsonObject): NonNullable<CSSProperties["objectFit"]> {
  const value = stringProp(props, "objectFit");
  return value === "cover" || value === "fill" || value === "none" ? value : "contain";
}

function normalizedImageHorizontalAlign(props: JsonObject): "left" | "center" | "right" {
  const value = stringProp(props, "horizontalAlign");
  return value === "left" || value === "right" ? value : "center";
}

function normalizedImageVerticalAlign(props: JsonObject): "top" | "middle" | "bottom" {
  const value = stringProp(props, "verticalAlign");
  return value === "top" || value === "bottom" ? value : "middle";
}

function normalizedLineStyle(style: JsonObject): "solid" | "dashed" | "dotted" {
  const value = stringProp(style, "borderStyle");
  return value === "dashed" || value === "dotted" ? value : "solid";
}

function normalizeDesignerComponentProps(type: ReportComponentType, props: JsonObject): JsonObject {
  const normalized: JsonObject = {
    ...props,
    positionType: normalizedPositionType(props),
    stretchType: normalizedStretchType(props)
  };

  if (type === "image") {
    normalized.objectFit = normalizedImageObjectFit(props);
    normalized.horizontalAlign = normalizedImageHorizontalAlign(props);
    normalized.verticalAlign = normalizedImageVerticalAlign(props);
  }

  if (type === "line") {
    normalized.orientation = stringProp(props, "orientation") === "vertical" ? "vertical" : "horizontal";
  }

  if (type === "table") {
    normalized.repeatHeaderOnPage = false;
  }

  return normalized;
}

function normalizeDesignerComponentStyle(type: ReportComponentType, style: JsonObject): JsonObject {
  const normalized = { ...defaultStyle(type), ...style };
  if (type === "line") {
    normalized.borderWidth = Math.max(1, numberProp(normalized, "borderWidth", 1));
    normalized.borderStyle = normalizedLineStyle(normalized);
  }
  return normalized;
}

function componentPrintWhenExpression(component: ReportComponentDefinition): string {
  if (typeof component.printWhenExpression === "string") return component.printWhenExpression;
  if (component.printWhenExpression === null) return "";
  return stringProp(component.props, "printWhenExpression");
}

function hasPrintWhenExpression(value: string | null | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function componentText(component: ReportComponentDefinition): string {
  if (component.type === "staticText") return stringProp(component.props, "text") || "Texto estático";
  if (component.type === "pageNumber") return stringProp(component.props, "expression") || "$PAGE_NUMBER";
  if (component.type === "dateTime") return formatDesignerDate(new Date(), stringProp(component.props, "format"));
  return stringProp(component.props, "expression") || "";
}

function componentInspectorLabel(component: ReportComponentDefinition): string {
  const typeLabel = inspectorComponentLabels[component.type] ?? component.type;
  const content = componentInspectorContent(component);
  return content ? `${typeLabel} - ${content}` : typeLabel;
}

function componentMenuTitle(component: ReportComponentDefinition | undefined): string {
  return component ? truncateText(componentInspectorLabel(component), 56) : "Componente";
}

function componentInspectorContent(component: ReportComponentDefinition): string {
  if (component.type === "staticText") return stripHtml(stringProp(component.props, "text"));
  if (component.type === "richText") return stripHtml(stringProp(component.props, "html"));
  if (component.type === "fieldText" || component.type === "parameterText" || component.type === "variableText") {
    return stringProp(component.props, "expression");
  }
  if (component.type === "pageNumber") return stringProp(component.props, "expression") || "$PAGE_NUMBER";
  if (component.type === "dateTime") return stringProp(component.props, "format") || "dd/MM/yyyy HH:mm";
  if (component.type === "image") return imageLabelFromSrc(stringProp(component.props, "src"));
  if (component.type === "barcode") return stringProp(component.props, "value");
  if (component.type === "subreport") return stringProp(component.props, "label");
  if (component.type === "chart") return stringProp(component.props, "title");
  if (component.type === "table") {
    const columns = arrayProp<TableColumn>(component.props, "columns");
    return columns.length > 0 ? `${columns.length} coluna(s)` : "";
  }
  return "";
}

function imageLabelFromSrc(src: string): string {
  if (!src) return "";
  try {
    const url = new URL(src, globalThis.location?.origin ?? "http://localhost");
    return url.pathname.split("/").filter(Boolean).pop() ?? src;
  } catch {
    return src.split("/").filter(Boolean).pop() ?? src;
  }
}

function isTextComponent(type: ReportComponentType): boolean {
  return textComponentTypes.includes(type);
}

function commonValue(values: unknown[]): unknown {
  if (values.length === 0) return undefined;
  const [first] = values;
  return values.every((value) => value === first) ? first : undefined;
}

function componentBottom(component: ReportComponentDefinition): number {
  return Math.max(0, component.y + component.height);
}

function bandContentBottom(band: ReportBandDefinition): number {
  return Math.max(0, ...band.components.map(componentBottom));
}

function bandHasOverflow(band: ReportBandDefinition): boolean {
  return bandContentBottom(band) > band.height;
}

function hasBandOverflowWarnings(designer: DesignerLayout): boolean {
  return designer.bands.some((band) => band.enabled !== false && isBandVisibleForGroups(band, designer.groups) && bandHasOverflow(band));
}

function snapBandHeightToContent(height: number, band: ReportBandDefinition): { height: number; snapped: boolean } {
  const contentBottom = bandContentBottom(band);
  if (contentBottom > 0 && Math.abs(height - contentBottom) <= bandSnapTolerance) {
    return { height: Math.max(bandMinHeight, contentBottom), snapped: true };
  }
  return { height: Math.max(bandMinHeight, height), snapped: false };
}

function useMeasuredContextMenuPosition(x: number, y: number, contentKey: string) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [position, setPosition] = useState(() => contextMenuPosition(x, y, contextMenuDefaultWidth, 0));

  useLayoutEffect(() => {
    const updatePosition = () => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      setPosition(contextMenuPosition(x, y, rect.width, rect.height));
      setReady(true);
    };

    setReady(false);
    const frame = globalThis.requestAnimationFrame?.(updatePosition) ?? window.setTimeout(updatePosition, 0);
    globalThis.addEventListener?.("resize", updatePosition);
    return () => {
      if (typeof frame === "number") {
        globalThis.cancelAnimationFrame?.(frame);
        globalThis.clearTimeout?.(frame);
      }
      globalThis.removeEventListener?.("resize", updatePosition);
    };
  }, [x, y, contentKey]);

  return { ref, position, ready };
}

function contextMenuPosition(x: number, y: number, width: number, height: number): { left: number; top: number } {
  const viewportWidth = globalThis.innerWidth || width + contextMenuViewportMargin * 2;
  const viewportHeight = globalThis.innerHeight || height + contextMenuViewportMargin * 2;
  const maxLeft = Math.max(contextMenuViewportMargin, viewportWidth - width - contextMenuViewportMargin);
  const maxTop = Math.max(contextMenuViewportMargin, viewportHeight - height - contextMenuViewportMargin);

  return {
    left: clampNumber(x, contextMenuViewportMargin, maxLeft),
    top: clampNumber(y, contextMenuViewportMargin, maxTop)
  };
}

function contextSubmenuPosition(parentRect: DOMRect, width: number, height: number): { left: number; top: number } {
  const viewportWidth = globalThis.innerWidth || width + contextMenuViewportMargin * 2;
  const viewportHeight = globalThis.innerHeight || height + contextMenuViewportMargin * 2;
  const preferredRight = parentRect.right;
  const preferredLeft = parentRect.left - width;
  const hasRightSpace = preferredRight + width <= viewportWidth - contextMenuViewportMargin;
  const left = hasRightSpace ? preferredRight : preferredLeft;
  const maxLeft = Math.max(contextMenuViewportMargin, viewportWidth - width - contextMenuViewportMargin);
  const maxTop = Math.max(contextMenuViewportMargin, viewportHeight - height - contextMenuViewportMargin);

  return {
    left: clampNumber(left, contextMenuViewportMargin, maxLeft),
    top: clampNumber(parentRect.top, contextMenuViewportMargin, maxTop)
  };
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function componentStatusText(component: ReportComponentDefinition): string {
  const status = [component.visible === false ? "oculto" : "visível", component.locked ? "bloqueado" : "livre"];
  status.push(`z ${component.zIndex ?? 1}`);
  return status.join(" • ");
}

function componentCanRename(component: ReportComponentDefinition): boolean {
  return Boolean(componentRenamePatch(component, componentRenameText(component) || ""));
}

function componentRenameText(component: ReportComponentDefinition): string {
  if (component.type === "staticText") return stringProp(component.props, "text");
  if (component.type === "richText") return stringProp(component.props, "html");
  if (component.type === "barcode") return stringProp(component.props, "value");
  if (component.type === "subreport") return stringProp(component.props, "label");
  if (component.type === "chart") return stringProp(component.props, "title");
  return stringProp(component.props, "expression");
}

function componentRenamePatch(component: ReportComponentDefinition, value: string): JsonObject | null {
  if (component.type === "staticText") return { text: value };
  if (component.type === "richText") return { html: value };
  if (component.type === "barcode") return { value };
  if (component.type === "subreport") return { label: value };
  if (component.type === "chart") return { title: value };
  return null;
}

function resolveSelectedResource(
  selection: ResourceSelection,
  fields: ReportField[],
  parameters: ReportParameter[],
  variables: ReportVariable[]
): SelectedResourceDetails | null {
  if (selection.resourceType === "field") {
    const field = fields.find((candidate) => candidate.name === selection.name);
    return field
      ? {
          resourceType: "field",
          name: field.name,
          title: `Field: ${field.name}`,
          label: field.label,
          type: field.type,
          format: field.format,
          expression: `$F{${field.name}}`,
          extra: [
            { label: "PostgreSQL", value: field.pgTypeName || field.databaseType || "-" },
            { label: "Visível", value: field.visible === false ? "Não" : "Sim" }
          ]
        }
      : null;
  }

  if (selection.resourceType === "parameter") {
    const parameter = parameters.find((candidate) => candidate.name === selection.name);
    return parameter
      ? {
          resourceType: "parameter",
          name: parameter.name,
          title: `Parameter: ${parameter.name}`,
          label: parameter.label,
          type: parameter.type,
          expression: `$P{${parameter.name}}`,
          extra: [
            { label: "Obrigatório", value: parameter.required ? "Sim" : "Não" },
            { label: "Placeholder", value: parameter.placeholder || "-" }
          ]
        }
      : null;
  }

  const variable = variables.find((candidate) => candidate.name === selection.name);
  return variable
    ? {
        resourceType: "variable",
        name: variable.name,
        title: `Variable: ${variable.name}`,
        label: variable.label,
        type: variable.type,
        expression: `$V{${variable.name}}`,
        extra: [
          { label: "Cálculo", value: variable.calculation || "-" },
          { label: "Campo", value: variable.fieldName || "-" },
          { label: "Reset", value: variable.resetType || "report" }
        ]
      }
    : null;
}

function buildSqlPayload(connectionId: string, sqlText: string, parameters: ReportParameter[], limit: number) {
  if (!connectionId) throw new Error("Selecione uma conexão PostgreSQL antes de validar a SQL.");
  if (!sqlText.trim()) throw new Error("Informe a SQL do relatório.");
  const invalidParameter = parameters.find((parameter) => !isValidParameterName(parameter.name));
  if (invalidParameter) throw new Error(`Parâmetro inválido: ${invalidParameter.name}`);

  return {
    connectionId,
    sqlText,
    parameters: parameters.map((parameter) => ({
      name: parameter.name,
      type: parameter.type,
      required: parameter.required,
      sampleValue: parameter.sampleValue,
      defaultValue: parameter.defaultValue
    })),
    limit
  };
}

function analyzeSqlParameters(sqlText: string, parameters: ReportParameter[]): SqlParameterAnalysis {
  const placeholders = extractNamedParameters(sqlText);
  const placeholderSet = new Set(placeholders);
  const registeredNames = new Set(parameters.map((parameter) => parameter.name));

  return {
    registered: placeholders.filter((name) => registeredNames.has(name)),
    missing: placeholders.filter((name) => !registeredNames.has(name)),
    unused: parameters
      .map((parameter) => parameter.name)
      .filter((name) => name && !placeholderSet.has(name))
  };
}

function mergeDiscoveredFields(
  currentFields: ReportField[],
  discovered: Array<{ name: string; label: string; pgTypeName: string; type: ReportFieldType }>
): ReportField[] {
  return discovered.map((field) => {
    const current = currentFields.find((candidate) => candidate.name === field.name);
    return {
      ...current,
      name: field.name,
      label: current?.label ?? field.label ?? field.name,
      type: field.type,
      pgTypeName: field.pgTypeName,
      databaseType: field.pgTypeName,
      visible: current?.visible ?? true,
      format: current?.format ?? defaultFieldFormat(field.type)
    };
  });
}

function defaultFieldFormat(type: ReportFieldType): NonNullable<ReportField["format"]> {
  if (type === "integer" || type === "decimal" || type === "number") return "number";
  if (type === "date") return "date";
  if (type === "datetime") return "datetime";
  return "text";
}

function createDefaultParameter(parameters: ReportParameter[]): ReportParameter {
  const name = nextNamedItem("param", parameters.map((parameter) => parameter.name));
  return {
    id: makeId(),
    name,
    label: name,
    type: "text",
    required: true,
    defaultValue: "",
    sampleValue: ""
  };
}

function duplicateParameter(parameter: ReportParameter, parameters: ReportParameter[]): ReportParameter {
  const name = nextNamedItem(parameter.name || "param", parameters.map((candidate) => candidate.name));
  return { ...parameter, id: makeId(), name, label: `${parameter.label || parameter.name} cópia` };
}

function validateParameterDraft(parameter: ReportParameter, parameters: ReportParameter[], originalName?: string): string | null {
  if (!parameter.name.trim()) return "Informe o nome do parâmetro.";
  if (!isValidParameterName(parameter.name)) return "Use letras, números e underscore, sem espaços. O primeiro caractere deve ser letra ou underscore.";
  if (parameters.some((candidate) => candidate.name === parameter.name && candidate.name !== originalName)) return `Já existe um parâmetro chamado "${parameter.name}".`;
  return null;
}

function createDefaultVariable(variables: ReportVariable[], fields: ReportField[]): ReportVariable {
  const fieldName = fields[0]?.name ?? "";
  const name = nextNamedItem(fieldName ? `total_${fieldName}` : "variavel", variables.map((variable) => variable.name));
  return {
    id: makeId(),
    name,
    label: name,
    type: "decimal",
    calculation: "sum",
    fieldName,
    resetType: "report",
    expression: fieldName ? `sum(${fieldName})` : "sum(campo)"
  };
}

function duplicateVariable(variable: ReportVariable, variables: ReportVariable[]): ReportVariable {
  const name = nextNamedItem(variable.name || "variavel", variables.map((candidate) => candidate.name));
  return { ...variable, id: makeId(), name, label: `${variable.label || variable.name} cópia`, expression: variableExpression({ ...variable, name }) };
}

function validateVariableDraft(variable: ReportVariable, variables: ReportVariable[], fields: ReportField[], groups: ReportGroup[], originalName?: string): string | null {
  if (!variable.name.trim()) return "Informe o nome da variável.";
  if (!isValidParameterName(variable.name)) return "Use letras, números e underscore, sem espaços. O primeiro caractere deve ser letra ou underscore.";
  if (variables.some((candidate) => candidate.name === variable.name && candidate.name !== originalName)) return `Já existe uma variável chamada "${variable.name}".`;
  if (variable.calculation && variable.calculation !== "count" && !variable.fieldName) return "Informe um field para este tipo de cálculo.";
  if (variable.fieldName && !fields.some((field) => field.name === variable.fieldName)) return `O field "${variable.fieldName}" não existe.`;
  if (variable.resetType === "group" && !variable.resetGroupName) return "Informe o grupo de reset.";
  if (variable.resetGroupName && !groups.some((group) => group.name === variable.resetGroupName)) return `O grupo "${variable.resetGroupName}" não existe.`;
  return null;
}

function createDefaultGroup(groups: ReportGroup[], fields: ReportField[]): ReportGroup {
  const name = nextNamedItem("grupo", groups.map((group) => group.name));
  return {
    id: makeId(),
    name,
    fieldName: fields[0]?.name ?? "",
    sortDirection: "asc",
    enabled: true,
    headerBand: makeDefaultGroupBand(groupHeaderBandId(name)),
    footerBand: makeDefaultGroupBand(groupFooterBandId(name))
  };
}

function validateGroupDraft(group: ReportGroup, groups: ReportGroup[], fields: ReportField[], originalName?: string): string | null {
  if (!group.name.trim()) return "Informe o nome do grupo.";
  if (!isValidGroupName(group.name)) return "Use letras, números e underscore, sem espaços. O primeiro caractere deve ser letra ou underscore.";
  if (groups.some((candidate) => candidate.name === group.name && candidate.name !== originalName)) return `Já existe um grupo chamado "${group.name}".`;
  if (!group.fieldName) return "Informe o field do grupo.";
  if (!fields.some((field) => field.name === group.fieldName)) return `O field "${group.fieldName}" não existe.`;
  return null;
}

function upsertReportGroup(designer: DesignerLayout, group: ReportGroup, originalName?: string): DesignerLayout {
  const existing = originalName ? designer.groups.find((candidate) => candidate.name === originalName) : undefined;
  const normalizedGroup = {
    ...group,
    headerBand: { ...makeDefaultGroupBand(groupHeaderBandId(group.name), group.headerBand?.height), ...group.headerBand, id: groupHeaderBandId(group.name), type: groupHeaderBandId(group.name) as ReportBandType },
    footerBand: { ...makeDefaultGroupBand(groupFooterBandId(group.name), group.footerBand?.height), ...group.footerBand, id: groupFooterBandId(group.name), type: groupFooterBandId(group.name) as ReportBandType }
  };

  const oldHeaderId = existing ? groupHeaderBandId(existing.name) : "";
  const oldFooterId = existing ? groupFooterBandId(existing.name) : "";
  const newHeaderId = groupHeaderBandId(group.name);
  const newFooterId = groupFooterBandId(group.name);
  const groups = existing
    ? designer.groups.map((candidate) => (candidate.id === existing.id ? normalizedGroup : candidate))
    : [...designer.groups, normalizedGroup];
  const existingBandIds = new Set(designer.bands.map((band) => band.id));
  const renamedBands = designer.bands.map((band) => {
    if (band.id === oldHeaderId) return { ...band, id: newHeaderId, type: newHeaderId as ReportBandType };
    if (band.id === oldFooterId) return { ...band, id: newFooterId, type: newFooterId as ReportBandType };
    return band;
  });
  const bandsToAdd = [
    !existingBandIds.has(newHeaderId) && !renamedBands.some((band) => band.id === newHeaderId) ? normalizedGroup.headerBand : null,
    !existingBandIds.has(newFooterId) && !renamedBands.some((band) => band.id === newFooterId) ? normalizedGroup.footerBand : null
  ].filter((band): band is ReportBandDefinition => Boolean(band));

  return { ...designer, groups, bands: orderBands([...renamedBands, ...bandsToAdd], groups) };
}

function upsertByOriginalName<T extends { name: string }>(items: T[], item: T, originalName?: string): T[] {
  if (!originalName || !items.some((candidate) => candidate.name === originalName)) return [...items, item];
  return items.map((candidate) => (candidate.name === originalName ? item : candidate));
}

function nextNamedItem(prefix: string, existing: string[]): string {
  const names = new Set(existing);
  const base = prefix.replace(/[^A-Za-z0-9_]/g, "_") || "item";
  if (!names.has(base)) return base;
  let index = 1;
  while (names.has(`${base}_${index}`)) index += 1;
  return `${base}_${index}`;
}

function isOptionsParameterType(type: ReportParameterType): boolean {
  return type === "select" || type === "multiSelect";
}

function variableExpression(variable: Partial<ReportVariable>): string {
  const calculation = variable.calculation ?? "count";
  if (calculation === "count") return "count()";
  return `${calculation}(${variable.fieldName || "campo"})`;
}

function valueToInput(value: ReportParameterValue | undefined): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map((item) => valueToInput(item)).join(", ");
  return String(value);
}

function inputToValue(value: string, type: ReportParameterType): ReportParameterValue {
  if (type === "integer") return value === "" ? "" : Number.parseInt(value, 10);
  if (type === "decimal" || type === "number") return value === "" ? "" : Number.parseFloat(value);
  if (type === "boolean") return value === "true" || value === "1" || value.toLowerCase() === "sim";
  if (type === "multiSelect") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return value;
}

function inputToPrimitiveValue(value: string, type: ReportParameterType): Exclude<ReportParameterValue, unknown[]> {
  const parsed = inputToValue(value, type);
  return Array.isArray(parsed) ? parsed.join(",") : parsed;
}

function isValidParameterName(value: string) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

function sanitizeRichText(value: string): string {
  const normalized = value.replace(
    /<\s*(\/?)\s*(b|strong|i|em|u|span|br)\b[^>]*>/gi,
    (_match, closing: string, tag: string) => (tag.toLowerCase() === "br" ? "<br>" : `<${closing ? "/" : ""}${tag.toLowerCase()}>`)
  );
  const escaped = normalized
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  return escaped
    .replace(/&lt;(\/?)(b|strong|i|em|u|span)&gt;/gi, "<$1$2>")
    .replace(/&lt;br\s*\/?&gt;/gi, "<br>");
}

function formatDesignerDate(value: Date, format = "dd/MM/yyyy HH:mm"): string {
  const parts: Record<string, string> = {
    yyyy: String(value.getFullYear()),
    MM: String(value.getMonth() + 1).padStart(2, "0"),
    dd: String(value.getDate()).padStart(2, "0"),
    HH: String(value.getHours()).padStart(2, "0"),
    mm: String(value.getMinutes()).padStart(2, "0"),
    ss: String(value.getSeconds()).padStart(2, "0")
  };
  return format.replace(/yyyy|MM|dd|HH|mm|ss/g, (token) => parts[token]);
}

function normalizeDesignerLayout(layout?: ReportLayout, pageConfig?: ReportPageConfig, groups: ReportGroup[] = []): DesignerLayout {
  const normalizedPageConfig = normalizePageConfig(pageConfig ?? layout?.pageConfig);
  const normalizedGroups = groups.map((group) => ({
    ...group,
    id: group.id || makeId(),
    enabled: group.enabled !== false,
    sortDirection: group.sortDirection ?? "asc",
    headerBand: { ...group.headerBand, enabled: group.headerBand?.enabled !== false },
    footerBand: { ...group.footerBand, enabled: group.footerBand?.enabled !== false }
  }));
  const bands = cloneBands(layout?.bands?.length ? layout.bands : DEFAULT_REPORT_BANDS);
  const existingBandIds = new Set(bands.map((band) => band.id || band.type));
  const detailDefault = DEFAULT_REPORT_BANDS.find((band) => band.id === "detail");
  const missingBands =
    detailDefault && !existingBandIds.has("detail")
      ? [{ ...detailDefault, components: [] }]
      : [];
  const missingGroupBands = normalizedGroups.flatMap((group) =>
    [groupHeaderBandId(group.name), groupFooterBandId(group.name)]
      .filter((bandId) => !existingBandIds.has(bandId))
      .map((bandId) =>
        makeDefaultGroupBand(
          bandId,
          bandId.startsWith("groupHeader:") ? group.headerBand?.height : group.footerBand?.height
        )
      )
  );

  const normalizedBands = orderBands([...bands, ...missingBands, ...missingGroupBands], normalizedGroups).map((band) => ({
    ...band,
    id: band.id || band.type,
    splitType: "Stretch" as const,
    enabled: (band.id || band.type) === "detail" ? true : band.enabled !== false,
    components: band.components.map((component, index) => ({
      ...component,
      zIndex: Number.isFinite(component.zIndex) ? component.zIndex : index + 1,
      printWhenExpression:
        typeof component.printWhenExpression === "string" || component.printWhenExpression === null
          ? component.printWhenExpression
          : stringProp(component.props, "printWhenExpression"),
      locked: Boolean(component.locked),
      visible: component.visible !== false,
      style: normalizeDesignerComponentStyle(component.type, component.style),
      props: normalizeDesignerComponentProps(component.type, component.props)
    }))
  }));

  return cleanupComponentGroups({
    pageConfig: normalizedPageConfig,
    groups: normalizedGroups,
    bands: normalizedBands,
    componentGroups: normalizeComponentGroups(layout?.componentGroups)
  });
}

function toPersistedLayout(designer: DesignerLayout): ReportLayout {
  return {
    pageConfig: designer.pageConfig,
    bands: designer.bands,
    componentGroups: designer.componentGroups,
    page: {
      width: designer.pageConfig.widthPx,
      height: designer.pageConfig.heightPx,
      margin: designer.pageConfig.marginTop
    },
    elements: []
  };
}

function normalizeComponentGroups(groups?: ReportComponentGroupDefinition[]): ReportComponentGroupDefinition[] {
  if (!Array.isArray(groups)) return [];
  return groups.map((group, index) => ({
    id: group.id || makeId(),
    name: group.name?.trim() || `Group ${index + 1}`,
    bandId: group.bandId,
    componentIds: uniqueStrings(group.componentIds ?? []),
    locked: Boolean(group.locked),
    visible: group.visible !== false,
    zIndex: Number.isFinite(group.zIndex) ? group.zIndex : undefined
  }));
}

function cloneBands(bands: ReportBandDefinition[]): ReportBandDefinition[] {
  return bands.map((band) => ({
    ...band,
    id: band.id || band.type,
    enabled: band.enabled !== false,
    components: band.components.map((component, index) => ({
      ...component,
      zIndex: component.zIndex ?? index + 1,
      style: { ...component.style },
      props: { ...component.props }
    }))
  }));
}

function orderBands(bands: ReportBandDefinition[], groups: ReportGroup[] = []): ReportBandDefinition[] {
  const order = [
    "title",
    "pageHeader",
    "columnHeader",
    ...groups.map((group) => groupHeaderBandId(group.name)),
    "detail",
    ...groups.map((group) => groupFooterBandId(group.name)).reverse(),
    "columnFooter",
    "pageFooter",
    "summary"
  ];
  return [...bands].sort((a, b) => {
    const left = order.indexOf(a.id || a.type);
    const right = order.indexOf(b.id || b.type);
    return (left === -1 ? order.length : left) - (right === -1 ? order.length : right);
  });
}

function makeDefaultGroupBand(bandId: string, height = 40): ReportBandDefinition {
  return {
    id: bandId,
    type: bandId as ReportBandType,
    height: Math.max(bandMinHeight, height),
    enabled: true,
    components: []
  };
}

function syncGroupsWithDesigner(groups: ReportGroup[], designer: DesignerLayout): ReportGroup[] {
  return groups.map((group) => ({
    ...group,
    headerBand: designer.bands.find((band) => band.id === groupHeaderBandId(group.name)) ?? group.headerBand,
    footerBand: designer.bands.find((band) => band.id === groupFooterBandId(group.name)) ?? group.footerBand
  }));
}

function groupHeaderBandId(groupName: string): string {
  return `groupHeader:${groupName}`;
}

function groupFooterBandId(groupName: string): string {
  return `groupFooter:${groupName}`;
}

function bandLabel(band: ReportBandDefinition): string {
  const id = band.id || band.type;
  if (id.startsWith("groupHeader:")) {
    return `Group Header Band: ${id.slice("groupHeader:".length)}`;
  }
  if (id.startsWith("groupFooter:")) {
    return `Group Footer Band: ${id.slice("groupFooter:".length)}`;
  }
  return standardBandLabels[id] ?? `${id} Band`;
}

function isGroupBandId(bandId: string): boolean {
  return bandId.startsWith("groupHeader:") || bandId.startsWith("groupFooter:");
}

function isRemovableBand(band: ReportBandDefinition): boolean {
  return band.id !== "detail" && !isGroupBandId(band.id);
}

function pageConfigForOrientation(pageConfig: ReportPageConfig, orientation: "portrait" | "landscape"): ReportPageConfig {
  if (pageConfig.size === "CUSTOM" && pageConfig.orientation !== orientation) {
    return {
      ...pageConfig,
      orientation,
      widthPx: pageConfig.heightPx,
      heightPx: pageConfig.widthPx,
      customWidth: pageConfig.unit === "mm" ? pageConfig.heightPx / REPORT_MM_TO_PX : pageConfig.heightPx,
      customHeight: pageConfig.unit === "mm" ? pageConfig.widthPx / REPORT_MM_TO_PX : pageConfig.widthPx
    };
  }
  const dimensions = reportPageDimensions(pageConfig.size, orientation, pageConfig);
  return { ...pageConfig, orientation, ...dimensions };
}

function pageConfigForSize(pageConfig: ReportPageConfig, size: ReportPageSize): ReportPageConfig {
  if (size === "CUSTOM") {
    return {
      ...pageConfig,
      size,
      customWidth: pageConfig.unit === "mm" ? pageConfig.widthPx / REPORT_MM_TO_PX : pageConfig.widthPx,
      customHeight: pageConfig.unit === "mm" ? pageConfig.heightPx / REPORT_MM_TO_PX : pageConfig.heightPx
    };
  }
  return {
    ...pageConfig,
    size,
    ...reportPageDimensions(size, pageConfig.orientation, pageConfig)
  };
}

function normalizePageConfig(pageConfig?: ReportPageConfig): ReportPageConfig {
  const merged = { ...DEFAULT_REPORT_PAGE_CONFIG, ...(pageConfig ?? {}) };
  const dimensions =
    merged.size === "CUSTOM"
      ? {
          widthPx: Math.max(200, Number(merged.widthPx)),
          heightPx: Math.max(200, Number(merged.heightPx))
        }
      : reportPageDimensions(merged.size, merged.orientation, merged);
  return {
    ...merged,
    unit: merged.unit === "mm" ? "mm" : "px",
    showGrid: merged.showGrid !== false,
    snapToGrid: merged.snapToGrid !== false,
    showGuides: merged.showGuides !== false,
    showRulers: merged.showRulers !== false,
    ...dimensions
  };
}

function isBandVisibleForGroups(band: ReportBandDefinition, groups: ReportGroup[]): boolean {
  const groupName = band.id.startsWith("groupHeader:")
    ? band.id.slice("groupHeader:".length)
    : band.id.startsWith("groupFooter:")
      ? band.id.slice("groupFooter:".length)
      : null;
  if (!groupName) return true;
  return groups.find((group) => group.name === groupName)?.enabled !== false;
}

function isValidGroupName(value: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

function countComponentsOutsidePage(bands: ReportBandDefinition[], pageConfig: ReportPageConfig): number {
  const width = contentWidth(pageConfig);
  return bands.reduce(
    (count, band) =>
      count + band.components.filter((component) => component.x < 0 || component.x + component.width > width).length,
    0
  );
}

function inspectorExpandedNodesKey(reportId: string): string {
  return `report-designer:${reportId || "global"}:inspector-expanded-nodes`;
}

function loadInspectorExpandedNodes(reportId: string): Set<string> {
  try {
    const stored = globalThis.localStorage?.getItem(inspectorExpandedNodesKey(reportId));
    if (!stored) return new Set(["report"]);
    const parsed = JSON.parse(stored) as unknown;
    if (!Array.isArray(parsed)) return new Set(["report"]);
    const nodes = parsed.filter((item): item is string => typeof item === "string");
    return nodes.length > 0 ? new Set(nodes) : new Set(["report"]);
  } catch {
    return new Set(["report"]);
  }
}

function saveInspectorExpandedNodes(reportId: string, nodes: Set<string>): void {
  try {
    globalThis.localStorage?.setItem(inspectorExpandedNodesKey(reportId), JSON.stringify([...nodes]));
  } catch {
    // Storage can be unavailable in privacy-restricted browser contexts.
  }
}

function inspectorPathForSelection(
  selection: Selection,
  groups: ReportGroup[],
  componentGroups: ReportComponentGroupDefinition[]
): string[] {
  if (!selection) return [];
  if (selection.kind === "page") return ["report"];
  if (selection.kind === "resource") {
    const nodeByResource: Record<ResourceSelectionType, string> = {
      parameter: "parameters",
      field: "fields",
      variable: "variables"
    };
    return ["report", nodeByResource[selection.resourceType]];
  }
  if (selection.kind === "band") {
    return ["report", ...inspectorPathForBand(selection.bandId, groups)];
  }
  const firstItem = selection.items[0];
  if (!firstItem) return ["report"];
  const group = findComponentGroupForSelection(componentGroups, selection.items) ?? findContainingComponentGroup(componentGroups, firstItem);
  const path = ["report", ...inspectorPathForBand(firstItem.bandId, groups)];
  if (group) path.push(`componentGroup:${group.id}`);
  return path;
}

function inspectorPathForBand(bandId: string, groups: ReportGroup[]): string[] {
  if (bandId.startsWith("groupHeader:") || bandId.startsWith("groupFooter:")) {
    const groupName = bandId.includes(":") ? bandId.split(":").slice(1).join(":") : "";
    const group = groups.find((candidate) => candidate.name === groupName);
    return ["groups", ...(group ? [`group:${group.id}`] : []), `band:${bandId}`];
  }
  return ["bands", `band:${bandId}`];
}

function usePersistentBoolean(key: string, fallback: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const stored = globalThis.localStorage?.getItem(key);
      return stored === null || stored === undefined ? fallback : stored === "true";
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(key, String(value));
    } catch {
      // Storage can be unavailable in privacy-restricted browser contexts.
    }
  }, [key, value]);

  return [value, setValue] as const;
}

function usePersistentChoice<T extends string>(key: string, fallback: T, options: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = globalThis.localStorage?.getItem(key) as T | null;
      return stored && options.includes(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  });

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Storage can be unavailable in privacy-restricted browser contexts.
    }
  }, [key, value]);

  return [value, setValue] as const;
}

function contentWidth(pageConfig: ReportPageConfig): number {
  return Math.max(1, pageConfig.widthPx - pageConfig.marginLeft - pageConfig.marginRight);
}

function contentHeight(pageConfig: ReportPageConfig): number {
  return Math.max(1, pageConfig.heightPx - pageConfig.marginTop - pageConfig.marginBottom);
}

function clampComponentToBand(component: ReportComponentDefinition, bandHeight: number, bandWidth: number): ReportComponentDefinition {
  const width = Math.max(8, Math.min(component.width, bandWidth));
  const height = Math.max(4, Math.min(component.height, bandHeight));
  return {
    ...component,
    width,
    height,
    x: Math.max(0, Math.min(component.x, bandWidth - width)),
    y: Math.max(0, Math.min(component.y, bandHeight - height))
  };
}

function snap(value: number, grid: number, enabled: boolean): number {
  if (!enabled) return Math.round(value);
  return Math.round(value / grid) * grid;
}

function resolveSelectedComponents(bands: ReportBandDefinition[], items: ComponentSelection[]): ResolvedComponent[] {
  return items.flatMap((item) => {
    const band = bands.find((candidate) => candidate.id === item.bandId);
    const component = band?.components.find((candidate) => candidate.id === item.componentId);
    return band && component ? [{ band, component }] : [];
  });
}

function updateSelectedComponents(
  layout: DesignerLayout,
  items: ComponentSelection[],
  updater: (component: ReportComponentDefinition, band: ReportBandDefinition) => ReportComponentDefinition
): DesignerLayout {
  return {
    ...layout,
    bands: layout.bands.map((band) => ({
      ...band,
      components: band.components.map((component) =>
        items.some((item) => item.bandId === band.id && item.componentId === component.id) ? updater(component, band) : component
      )
    }))
  };
}

function patchComponentInDesigner(
  layout: DesignerLayout,
  bandId: string,
  componentId: string,
  updater: (component: ReportComponentDefinition, band: ReportBandDefinition) => ReportComponentDefinition
): DesignerLayout {
  return {
    ...layout,
    bands: layout.bands.map((band) =>
      band.id === bandId
        ? {
            ...band,
            components: band.components.map((component) =>
              component.id === componentId ? updater(component, band) : component
            )
          }
        : band
    )
  };
}

function applyLayerAction(layout: DesignerLayout, items: ComponentSelection[], action: LayerAction): DesignerLayout {
  const groups = groupSelectionsByBand(items);
  return {
    ...layout,
    bands: layout.bands.map((band) => {
      const selectedIds = new Set((groups.get(band.id) ?? []).map((item) => item.componentId));
      if (selectedIds.size === 0) return band;

      const ordered = [...band.components].sort((a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1));
      const selected = ordered.filter((component) => selectedIds.has(component.id));
      const rest = ordered.filter((component) => !selectedIds.has(component.id));
      let nextOrder = ordered;

      if (action === "front") nextOrder = [...rest, ...selected];
      if (action === "back") nextOrder = [...selected, ...rest];
      if (action === "forward") nextOrder = moveSelectionOneStep(ordered, selectedIds, 1);
      if (action === "backward") nextOrder = moveSelectionOneStep(ordered, selectedIds, -1);

      const zById = new Map(nextOrder.map((component, index) => [component.id, index + 1]));
      return {
        ...band,
        components: band.components.map((component) => ({ ...component, zIndex: zById.get(component.id) ?? component.zIndex ?? 1 }))
      };
    })
  };
}

function moveSelectionOneStep(ordered: ReportComponentDefinition[], selectedIds: Set<string>, direction: 1 | -1) {
  const next = [...ordered];
  if (direction === 1) {
    for (let index = next.length - 2; index >= 0; index -= 1) {
      if (selectedIds.has(next[index].id) && !selectedIds.has(next[index + 1].id)) {
        [next[index], next[index + 1]] = [next[index + 1], next[index]];
      }
    }
  } else {
    for (let index = 1; index < next.length; index += 1) {
      if (selectedIds.has(next[index].id) && !selectedIds.has(next[index - 1].id)) {
        [next[index], next[index - 1]] = [next[index - 1], next[index]];
      }
    }
  }
  return next;
}

function guideSnapBox(
  band: ReportBandDefinition,
  componentId: string,
  box: { x: number; y: number; width: number; height: number },
  snapEnabled: boolean
): { box: { x: number; y: number; width: number; height: number }; guides: AlignmentGuide[] } {
  let x = box.x;
  let y = box.y;
  const guides: AlignmentGuide[] = [];
  const anchorsX = [
    { kind: "left", value: box.x },
    { kind: "center", value: box.x + box.width / 2 },
    { kind: "right", value: box.x + box.width }
  ];
  const anchorsY = [
    { kind: "top", value: box.y },
    { kind: "middle", value: box.y + box.height / 2 },
    { kind: "bottom", value: box.y + box.height }
  ];

  for (const other of band.components) {
    if (other.id === componentId) continue;
    const otherX = [other.x, other.x + other.width / 2, other.x + other.width];
    const otherY = [other.y, other.y + other.height / 2, other.y + other.height];

    for (const anchor of anchorsX) {
      const match = otherX.find((candidate) => Math.abs(candidate - anchor.value) <= guideThreshold);
      if (match !== undefined && !guides.some((guide) => guide.orientation === "vertical" && guide.position === match)) {
        guides.push({ bandId: band.id, orientation: "vertical", position: match });
        if (snapEnabled) x += match - anchor.value;
      }
    }
    for (const anchor of anchorsY) {
      const match = otherY.find((candidate) => Math.abs(candidate - anchor.value) <= guideThreshold);
      if (match !== undefined && !guides.some((guide) => guide.orientation === "horizontal" && guide.position === match)) {
        guides.push({ bandId: band.id, orientation: "horizontal", position: match });
        if (snapEnabled) y += match - anchor.value;
      }
    }
  }

  return { box: { ...box, x, y }, guides };
}

function groupSelectionsByBand(items: ComponentSelection[]): Map<string, ComponentSelection[]> {
  const groups = new Map<string, ComponentSelection[]>();
  for (const item of items) {
    groups.set(item.bandId, [...(groups.get(item.bandId) ?? []), item]);
  }
  return groups;
}

function uniqueSelectionItems(items: ComponentSelection[]): ComponentSelection[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.bandId}:${item.componentId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueStrings(items: string[]): string[] {
  return [...new Set(items.filter((item) => typeof item === "string" && item.length > 0))];
}

function sameComponentSet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((item) => rightSet.has(item));
}

function nextComponentGroupName(groups: ReportComponentGroupDefinition[]): string {
  const names = new Set(groups.map((group) => group.name));
  let index = 1;
  while (names.has(`Group ${index}`)) index += 1;
  return `Group ${index}`;
}

function findComponentGroupForSelection(
  groups: ReportComponentGroupDefinition[],
  items: ComponentSelection[]
): ReportComponentGroupDefinition | null {
  const uniqueItems = uniqueSelectionItems(items);
  if (uniqueItems.length < 2 || !areReportSelectionsAlignable(uniqueItems)) return null;
  const bandId = uniqueItems[0].bandId;
  const componentIds = uniqueItems.map((item) => item.componentId);
  return groups.find((group) => group.bandId === bandId && sameComponentSet(group.componentIds, componentIds)) ?? null;
}

function findContainingComponentGroup(
  groups: ReportComponentGroupDefinition[],
  item: ComponentSelection
): ReportComponentGroupDefinition | null {
  return groups.find((group) => group.bandId === item.bandId && group.componentIds.includes(item.componentId)) ?? null;
}

function cleanupComponentGroups(layout: DesignerLayout): DesignerLayout {
  const validIdsByBand = new Map(layout.bands.map((band) => [band.id, new Set(band.components.map((component) => component.id))]));
  const seen = new Set<string>();
  const componentGroups = layout.componentGroups
    .map((group) => {
      const validIds = validIdsByBand.get(group.bandId);
      const componentIds = uniqueStrings(group.componentIds).filter((componentId) => validIds?.has(componentId));
      return {
        ...group,
        componentIds,
        locked: Boolean(group.locked),
        visible: group.visible !== false
      };
    })
    .filter((group) => {
      if (group.componentIds.length < 2) return false;
      const key = `${group.bandId}:${[...group.componentIds].sort().join(",")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return { ...layout, componentGroups };
}

function normalizeRect(start: { x: number; y: number }, end: { x: number; y: number }): SelectionBox {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y)
  };
}

function intersects(rect: SelectionBox, component: ReportComponentDefinition): boolean {
  return (
    rect.x < component.x + component.width &&
    rect.x + rect.width > component.x &&
    rect.y < component.y + component.height &&
    rect.y + rect.height > component.y
  );
}

function nextZIndex(components: ReportComponentDefinition[]): number {
  return Math.max(0, ...components.map((component) => component.zIndex ?? 1)) + 1;
}

function cloneComponent(component: ReportComponentDefinition): ReportComponentDefinition {
  return {
    ...component,
    style: { ...component.style },
    props: JSON.parse(JSON.stringify(component.props)) as JsonObject
  };
}

function serializeDesigner(value: DesignerLayout): string {
  return JSON.stringify(value);
}

function serializeVersionResources(value: VersionResources): string {
  return JSON.stringify(value);
}

function isDesignerDirty(
  designer: DesignerLayout,
  resources: VersionResources,
  savedDesignerSnapshot: string,
  savedResourcesSnapshot: string
): boolean {
  return serializeDesigner(designer) !== savedDesignerSnapshot || serializeVersionResources(resources) !== savedResourcesSnapshot;
}

function makeTicks(length: number, zoom: number) {
  const step = 50 * zoom;
  const ticks: Array<{ value: number; position: number; major: boolean }> = [];
  for (let position = 0; position <= length; position += step) {
    const value = Math.round(position / zoom);
    ticks.push({ value, position, major: value % 100 === 0 });
  }
  return ticks;
}

function isEditingText(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element && (["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName) || element.isContentEditable));
}

function textAlignToJustify(value: string): CSSProperties["justifyContent"] {
  if (value === "center") return "center";
  if (value === "right") return "flex-end";
  return "flex-start";
}

function appendExpressionToken(current: string, token: string): string {
  const trimmedRight = current.trimEnd();
  return trimmedRight ? `${trimmedRight} ${token}` : token;
}

function extractExpressionName(value: string): string {
  return /^\$[FPV]\{(.+)\}$/.exec(value)?.[1] ?? "";
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function truncateText(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, Math.max(0, maxLength - 3))}...` : value;
}

async function copyTextToClipboard(value: string): Promise<void> {
  const clipboardApi = globalThis.navigator?.clipboard;
  if (clipboardApi?.writeText) {
    try {
      await clipboardApi.writeText(value);
      return;
    } catch {
      // Fall back to a temporary textarea when browser clipboard permissions are restricted.
    }
  }

  const documentRef = globalThis.document;
  if (!documentRef?.body) {
    throw new Error("Clipboard indisponível.");
  }

  const textarea = documentRef.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  documentRef.body.appendChild(textarea);
  textarea.focus({ preventScroll: true });
  textarea.select();
  textarea.setSelectionRange(0, value.length);
  const copied = documentRef.execCommand("copy");
  documentRef.body.removeChild(textarea);

  if (!copied) {
    throw new Error("Clipboard indisponível.");
  }
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function friendlyError(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível completar a operação.";
}

function stringProp(value: JsonObject, key: string): string {
  const candidate = value[key];
  return typeof candidate === "string" ? candidate : "";
}

function numberProp(value: JsonObject, key: string, fallback: number): number {
  const candidate = value[key];
  return typeof candidate === "number" ? candidate : fallback;
}

function booleanProp(value: JsonObject, key: string, fallback: boolean): boolean {
  const candidate = value[key];
  return typeof candidate === "boolean" ? candidate : fallback;
}

function arrayProp<T>(value: JsonObject, key: string): T[] {
  const candidate = value[key];
  return Array.isArray(candidate) ? (candidate as T[]) : [];
}
