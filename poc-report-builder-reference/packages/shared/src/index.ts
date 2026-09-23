export * from "./sql-parameters";
export * from "./designer-alignment";
export * from "./designer-layout";
export * from "./print-when-expression";
export * from "./report-image";

export type PrimitiveValue = string | number | boolean | Date | null;
export type ReportParameterValue = PrimitiveValue | PrimitiveValue[];
export type DatabaseSslMode = "disable" | "prefer" | "require";

export type JsonObject = Record<string, unknown>;

export type ReportFieldType =
  | "text"
  | "string"
  | "number"
  | "integer"
  | "decimal"
  | "boolean"
  | "date"
  | "datetime"
  | "time"
  | "json"
  | "uuid"
  | "unknown";

export interface DatabaseConnectionDTO {
  id: string;
  name: string;
  host: string;
  port: number;
  database: string;
  username: string;
  sslMode?: DatabaseSslMode | null;
  /**
   * Compatibility flag for the current web POC. Prefer sslMode in new code.
   */
  ssl?: boolean;
  passwordSet: boolean;
  passwordMasked?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDatabaseConnectionInput {
  name: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  sslMode?: DatabaseSslMode | null;
  /**
   * Compatibility flag for the current web POC. Prefer sslMode in new code.
   */
  ssl?: boolean;
}

export interface ReportFieldDefinition {
  name: string;
  label?: string;
  pgTypeId?: number;
  pgTypeName?: string;
  type: ReportFieldType;
  databaseType?: string;
  nullable?: boolean;
  visible?: boolean;
  format?: "text" | "number" | "decimal" | "currency" | "money" | "percent" | "date" | "datetime";
}

export type ReportParameterType =
  | "text"
  | "string"
  | "number"
  | "integer"
  | "decimal"
  | "boolean"
  | "date"
  | "datetime"
  | "time"
  | "uuid"
  | "select"
  | "multiSelect";

export interface ReportParameterOption {
  label: string;
  value: PrimitiveValue;
}

export interface ReportParameterQueryOptions {
  sql: string;
  valueField: string;
  labelField: string;
}

export interface ReportSqlParameterInput {
  name: string;
  type: ReportParameterType;
  required?: boolean;
  defaultValue?: unknown;
  sampleValue?: unknown;
}

export interface ReportSqlRequest {
  connectionId: string;
  sqlText: string;
  parameters: ReportSqlParameterInput[];
  limit?: number;
  statementTimeoutMs?: number;
}

export interface ReportSqlValidationResult {
  ok: true;
  parameterNames: string[];
  elapsedMs: number;
}

export interface ReportSqlFieldDefinition {
  name: string;
  label: string;
  pgTypeId: number;
  pgTypeName: string;
  type: ReportFieldType;
}

export interface ReportSqlDiscoverFieldsResult {
  fields: ReportSqlFieldDefinition[];
}

export interface ReportSqlSampleResult {
  fields: ReportSqlFieldDefinition[];
  rows: Record<string, unknown>[];
  rowCount: number;
}

export interface ReportParameterDefinition {
  id: string;
  name: string;
  label: string;
  type: ReportParameterType;
  required: boolean;
  defaultValue?: ReportParameterValue;
  sampleValue?: ReportParameterValue;
  placeholder?: string;
  helpText?: string;
  options?: ReportParameterOption[];
  queryOptions?: ReportParameterQueryOptions;
}

export interface ReportVariableDefinition {
  id: string;
  name: string;
  label?: string;
  type: ReportFieldType;
  calculation?: "count" | "sum" | "avg" | "min" | "max";
  fieldName?: string;
  resetType?: "report" | "page" | "group";
  resetGroupName?: string;
  expression: string;
  initialValue?: PrimitiveValue;
}

export type ReportLayoutElementType = "text" | "field" | "parameter" | "variable";

export interface ReportLayoutElementStyle {
  fontSize?: number;
  fontWeight?: "normal" | "bold";
  color?: string;
  backgroundColor?: string;
  textAlign?: "left" | "center" | "right";
}

export interface ReportLayoutElement {
  id: string;
  type: ReportLayoutElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  content?: string;
  fieldName?: string;
  parameterName?: string;
  variableName?: string;
  style?: ReportLayoutElementStyle;
}

export type ReportPageSize = "A4" | "A3" | "A5" | "LETTER" | "LEGAL" | "CUSTOM";
export type ReportOrientation = "portrait" | "landscape";
export type ReportPageUnit = "px" | "mm";

export interface ReportPageConfig {
  size: ReportPageSize;
  orientation: ReportOrientation;
  widthPx: number;
  heightPx: number;
  unit: ReportPageUnit;
  customWidth?: number;
  customHeight?: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  gridSize: number;
  showGrid?: boolean;
  snapToGrid?: boolean;
  showGuides?: boolean;
  showRulers?: boolean;
}

export type ReportBandType =
  | "title"
  | "pageHeader"
  | "columnHeader"
  | "detail"
  | "columnFooter"
  | "pageFooter"
  | "summary"
  | `groupHeader:${string}`
  | `groupFooter:${string}`;

export type ReportComponentType =
  | "staticText"
  | "richText"
  | "fieldText"
  | "parameterText"
  | "variableText"
  | "pageNumber"
  | "dateTime"
  | "image"
  | "line"
  | "rectangle"
  | "table"
  | "barcode"
  | "list"
  | "subreport"
  | "chart";

export interface ReportComponentDefinition {
  id: string;
  type: ReportComponentType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex?: number;
  printWhenExpression?: string | null;
  locked: boolean;
  visible: boolean;
  style: JsonObject;
  props: JsonObject;
}

export interface ReportBandDefinition {
  id: string;
  type: ReportBandType;
  height: number;
  enabled?: boolean;
  backgroundColor?: string;
  splitType?: "Stretch" | "Prevent" | "Immediate";
  printWhenExpression?: string | null;
  components: ReportComponentDefinition[];
}

export interface ReportComponentGroupDefinition {
  id: string;
  name: string;
  bandId: string;
  componentIds: string[];
  locked: boolean;
  visible: boolean;
  zIndex?: number;
}

export type ReportGroupSortDirection = "asc" | "desc";

export interface ReportGroupDefinition {
  id: string;
  name: string;
  fieldName: string;
  sortDirection: ReportGroupSortDirection;
  enabled?: boolean;
  headerBand: ReportBandDefinition;
  footerBand: ReportBandDefinition;
}

export interface ReportLayoutDefinition {
  pageConfig: ReportPageConfig;
  bands: ReportBandDefinition[];
  componentGroups?: ReportComponentGroupDefinition[];
}

export interface ReportLayout extends ReportLayoutDefinition {
  /**
   * Compatibility projection used by the current single-canvas designer.
   * New code should use pageConfig and bands.
   */
  page: {
    width: number;
    height: number;
    margin: number;
  };
  elements: ReportLayoutElement[];
}

export interface ReportVersionDTO {
  id: string;
  reportId: string;
  version: number;
  sqlText: string;
  pageConfig: ReportPageConfig;
  layout: ReportLayout;
  parameters: ReportParameterDefinition[];
  fields: ReportFieldDefinition[];
  variables: ReportVariableDefinition[];
  groups: ReportGroupDefinition[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportDTO {
  id: string;
  name: string;
  description?: string | null;
  connectionId: string;
  isActive: boolean;
  currentVersion?: ReportVersionDTO;
  /**
   * Compatibility projection of currentVersion.sqlText.
   */
  sql?: string | null;
  fields: ReportFieldDefinition[];
  parameters: ReportParameterDefinition[];
  variables: ReportVariableDefinition[];
  groups: ReportGroupDefinition[];
  layout: ReportLayout;
  createdAt: string;
  updatedAt: string;
  connection?: DatabaseConnectionDTO;
}

export interface ReportExecutionDTO {
  id: string;
  reportId: string;
  reportVersionId?: string | null;
  status: string;
  inputParameters: JsonObject;
  rowCount?: number | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  outputPdfPath?: string | null;
  createdAt: string;
}

export interface ReportPreviewResult {
  html: string;
  fields: ReportFieldDefinition[];
  rows: Record<string, PrimitiveValue>[];
  variables: Record<string, PrimitiveValue>;
  rowCount: number;
  elapsedMs: number;
}

export const DEFAULT_REPORT_PAGE_CONFIG: ReportPageConfig = {
  size: "A4",
  orientation: "portrait",
  widthPx: 794,
  heightPx: 1123,
  unit: "px",
  marginTop: 32,
  marginRight: 32,
  marginBottom: 32,
  marginLeft: 32,
  gridSize: 8,
  showGrid: true,
  snapToGrid: true,
  showGuides: true,
  showRulers: true
};

export const DEFAULT_REPORT_BANDS: ReportBandDefinition[] = [
  { id: "title", type: "title", height: 80, enabled: true, components: [] },
  { id: "pageHeader", type: "pageHeader", height: 56, enabled: true, components: [] },
  { id: "columnHeader", type: "columnHeader", height: 40, enabled: true, components: [] },
  { id: "detail", type: "detail", height: 240, enabled: true, components: [] },
  { id: "columnFooter", type: "columnFooter", height: 40, enabled: true, components: [] },
  { id: "pageFooter", type: "pageFooter", height: 56, enabled: true, components: [] },
  { id: "summary", type: "summary", height: 80, enabled: true, components: [] }
];

export const REPORT_PAGE_PRESETS: Record<
  Exclude<ReportPageSize, "CUSTOM">,
  { widthPx: number; heightPx: number }
> = {
  A3: { widthPx: 1123, heightPx: 1587 },
  A4: { widthPx: 794, heightPx: 1123 },
  A5: { widthPx: 559, heightPx: 794 },
  LETTER: { widthPx: 816, heightPx: 1056 },
  LEGAL: { widthPx: 816, heightPx: 1344 }
};

export const REPORT_MM_TO_PX = 96 / 25.4;

export function reportPageDimensions(
  size: ReportPageSize,
  orientation: ReportOrientation,
  fallback: { widthPx: number; heightPx: number } = DEFAULT_REPORT_PAGE_CONFIG
): { widthPx: number; heightPx: number } {
  const preset = size === "CUSTOM" ? fallback : REPORT_PAGE_PRESETS[size];
  const portraitWidth = Math.min(preset.widthPx, preset.heightPx);
  const portraitHeight = Math.max(preset.widthPx, preset.heightPx);

  return orientation === "portrait"
    ? { widthPx: portraitWidth, heightPx: portraitHeight }
    : { widthPx: portraitHeight, heightPx: portraitWidth };
}

export const DEFAULT_REPORT_LAYOUT_DEFINITION: ReportLayoutDefinition = {
  pageConfig: DEFAULT_REPORT_PAGE_CONFIG,
  bands: DEFAULT_REPORT_BANDS,
  componentGroups: []
};

export const DEFAULT_REPORT_LAYOUT: ReportLayout = {
  pageConfig: DEFAULT_REPORT_PAGE_CONFIG,
  bands: DEFAULT_REPORT_BANDS,
  componentGroups: [],
  page: {
    width: DEFAULT_REPORT_PAGE_CONFIG.widthPx,
    height: DEFAULT_REPORT_PAGE_CONFIG.heightPx,
    margin: DEFAULT_REPORT_PAGE_CONFIG.marginTop
  },
  elements: []
};

export type DatabaseConnection = DatabaseConnectionDTO;
export type Report = ReportDTO;
export type ReportField = ReportFieldDefinition;
export type ReportParameter = ReportParameterDefinition;
export type ReportVariable = ReportVariableDefinition;
export type ReportGroup = ReportGroupDefinition;
