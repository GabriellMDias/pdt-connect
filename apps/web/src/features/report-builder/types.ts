export type DataSource = "VRMASTER" | "PDT_CONNECT";
export type PageSize = "A3" | "A4" | "A5" | "LETTER" | "LEGAL" | "CUSTOM";
export type ComponentType =
  | "staticText"
  | "richText"
  | "fieldText"
  | "parameterText"
  | "variableText"
  | "image"
  | "line"
  | "rectangle"
  | "table"
  | "pageNumber"
  | "dateTime"
  | "barcode"
  | "chart";
export type BandType =
  | "title"
  | "pageHeader"
  | "columnHeader"
  | "detail"
  | "columnFooter"
  | "pageFooter"
  | "summary"
  | `groupHeader:${string}`
  | `groupFooter:${string}`;

export interface PageConfig {
  size: PageSize;
  orientation: "portrait" | "landscape";
  widthPx: number;
  heightPx: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  gridSize: number;
  showGrid: boolean;
  snapToGrid: boolean;
  showGuides: boolean;
  showRulers: boolean;
}
export interface ReportComponent {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  locked: boolean;
  visible: boolean;
  printWhenExpression?: string | null;
  style: Record<string, unknown>;
  props: Record<string, unknown>;
}
export interface ReportBand {
  id: string;
  type: BandType;
  height: number;
  enabled: boolean;
  backgroundColor?: string;
  splitType?: "Stretch";
  printWhenExpression?: string | null;
  components: ReportComponent[];
}
export interface ComponentGroup {
  id: string;
  name: string;
  bandId: string;
  componentIds: string[];
  locked: boolean;
  visible: boolean;
}
export interface ReportLayout {
  schemaVersion: number;
  pageConfig: PageConfig;
  bands: ReportBand[];
  componentGroups: ComponentGroup[];
}
export interface ReportParameter {
  id: string;
  name: string;
  label: string;
  type:
    | "text"
    | "string"
    | "integer"
    | "decimal"
    | "boolean"
    | "date"
    | "dateRange"
    | "datetime"
    | "time"
    | "uuid"
    | "select"
    | "multiSelect";
  required: boolean;
  defaultValue?: unknown;
  sampleValue?: unknown;
  placeholder?: string;
  helpText?: string;
  source?: "MANUAL" | "STATIC" | "DATA_DICTIONARY" | "SQL";
  sqlOptions?: {
    dataSource: "VRMASTER" | "PDT_CONNECT";
    sqlText: string;
    valueSemantic?: "STORE_ID";
  };
  options?: Array<{
    value: string | number | boolean | null;
    label: string;
  }>;
  dictionaryEntityId?: number;
  valueFieldId?: number;
  displayFieldId?: number;
}
export interface ReportDateRangeValue {
  start: string;
  end: string;
}
export interface ReportField {
  name: string;
  label: string;
  type: string;
  pgTypeId?: number;
  visible: boolean;
  format?: string;
}
export interface ReportVariable {
  id: string;
  name: string;
  label: string;
  calculation: "count" | "sum" | "avg" | "min" | "max";
  fieldName?: string;
  resetType: "report" | "group";
  resetGroupName?: string;
}
export interface ReportGroup {
  id: string;
  name: string;
  fieldName: string;
  sortDirection: "asc" | "desc";
  enabled: boolean;
  headerBand: ReportBand;
  footerBand: ReportBand;
}
export interface ReportSummary {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  dataSource: DataSource;
  active: boolean;
  controlAccess: boolean;
  draftVersion?: { id: string; version: number; revision: number } | null;
  publishedVersion?: {
    id: string;
    version: number;
    publishedAt: string;
  } | null;
}
export interface ReportVersion {
  id: string;
  reportId: string;
  version: number;
  status: "DRAFT" | "PUBLISHED";
  revision: number;
  sqlText: string;
  pageConfig: PageConfig;
  layout: ReportLayout;
  parameters: ReportParameter[];
  fields: ReportField[];
  variables: ReportVariable[];
  groups: ReportGroup[];
  updatedAt: string;
}
export interface DraftResponse {
  report: Omit<ReportSummary, "draftVersion" | "publishedVersion">;
  version: ReportVersion;
}
export interface DesignerDocument {
  sqlText: string;
  pageConfig: PageConfig;
  layout: ReportLayout;
  parameters: ReportParameter[];
  fields: ReportField[];
  variables: ReportVariable[];
  groups: ReportGroup[];
}
export type Selection =
  | { kind: "page" }
  | { kind: "band"; bandId: string }
  | { kind: "component"; bandId: string; componentId: string }
  | { kind: "componentGroup"; groupId: string }
  | { kind: "parameter"; name: string }
  | { kind: "field"; name: string }
  | { kind: "variable"; name: string }
  | { kind: "group"; groupId: string };

export interface ReportExecutionResult {
  executionId: string;
  report: { id: string; key: string; name: string };
  version: { id: string; version: number; status: string };
  rendered: { html: string; pageCount: number; pageConfig: PageConfig };
  rowCount: number;
}

export interface RuntimeReportDefinition {
  launcher?: {
    id: string;
    label: string;
    parameterPreset: Record<string, unknown>;
  } | null;
  report: { key: string; name: string; description?: string | null };
  version: { id: string; version: number };
  parameters: ReportParameter[];
}

export interface ReportParameterOption {
  value: string | number | boolean | null;
  label: string;
}

export interface ReportLauncherMenuItem {
  id: string;
  launcherKey: string;
  reportKey: string;
  parentMenuKey: string;
  label: string;
  description?: string | null;
  iconKey?: string | null;
  sortOrder: number;
  keywords: string[];
  path: string;
}

export interface ReportLauncher {
  id: string;
  launcherKey: string;
  reportId: string;
  parentMenuKey: string;
  label: string;
  description?: string | null;
  iconKey?: string | null;
  sortOrder: number;
  enabled: boolean;
  parameterPreset?: Record<string, unknown> | null;
  keywords: string[];
  createdAt: string;
  updatedAt: string;
}

export type ReportScheduleParameterMode =
  | "STATIC"
  | "TODAY"
  | "YESTERDAY"
  | "START_OF_MONTH"
  | "END_OF_MONTH"
  | "DAYS_AGO";

export type ReportScheduleParameterValue = {
  mode: ReportScheduleParameterMode;
  value?: unknown;
  days?: number;
};

export interface ReportEmailSchedule {
  id: string;
  reportId: string;
  format: "PDF";
  parameterValues: Record<string, ReportScheduleParameterValue>;
  subjectTemplate: string;
  bodyTemplate: string;
  codeJobId: number;
  codeJob: {
    id: number;
    name: string;
    description?: string | null;
    enabled: boolean;
    notificarSucesso: boolean;
    notificarFalha: boolean;
    scheduleType: "CRON" | "INTERVAL" | "DAILY_AT" | "WEEKLY_AT";
    cronExpression?: string | null;
    intervalSeconds?: number | null;
    dailyAtTime?: string | null;
    weeklyWeekday?: number | null;
    weeklyTime?: string | null;
    timezone?: string | null;
    maxAttempts: number;
    retryDelaySeconds: number;
    lastStatus?: string | null;
    latestRunAt?: string | null;
  };
  report: {
    id: string;
    key: string;
    name: string;
    active: boolean;
    publishedVersionId?: string | null;
    publishedVersion?: { id: string; version: number } | null;
  };
  recipients: Array<{
    userId: number;
    user: { id: number; name: string; email: string; activeStatus: boolean };
  }>;
}

export interface ReportEmailDefinition {
  report: { id: string; key: string; name: string };
  version: { id: string; version: number };
  parameters: ReportParameter[];
}
