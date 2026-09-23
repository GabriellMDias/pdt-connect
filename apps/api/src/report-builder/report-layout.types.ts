export const DEFAULT_PAGE_CONFIG = {
  size: "A4",
  orientation: "portrait",
  widthPx: 794,
  heightPx: 1123,
  marginTop: 32,
  marginRight: 32,
  marginBottom: 32,
  marginLeft: 32,
  gridSize: 8,
  showGrid: true,
  snapToGrid: true,
  showGuides: true,
  showRulers: true,
} as const;

export const DEFAULT_BANDS = [
  { id: "title", type: "title", height: 80, enabled: true, components: [] },
  {
    id: "pageHeader",
    type: "pageHeader",
    height: 56,
    enabled: true,
    components: [],
  },
  {
    id: "columnHeader",
    type: "columnHeader",
    height: 40,
    enabled: true,
    components: [],
  },
  { id: "detail", type: "detail", height: 160, enabled: true, components: [] },
  {
    id: "columnFooter",
    type: "columnFooter",
    height: 40,
    enabled: true,
    components: [],
  },
  {
    id: "pageFooter",
    type: "pageFooter",
    height: 56,
    enabled: true,
    components: [],
  },
  { id: "summary", type: "summary", height: 80, enabled: true, components: [] },
] as const;

export function defaultLayout() {
  return {
    schemaVersion: 1,
    pageConfig: { ...DEFAULT_PAGE_CONFIG },
    bands: DEFAULT_BANDS.map((band) => ({ ...band, components: [] })),
    componentGroups: [],
  };
}

export type ReportValue = string | number | boolean | null;
export type ReportRow = Record<string, unknown>;

export type ReportPageConfig = {
  size: "A3" | "A4" | "A5" | "LETTER" | "LEGAL" | "CUSTOM";
  orientation: "portrait" | "landscape";
  widthPx: number;
  heightPx: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
};

export type ReportComponentDefinition = {
  id: string;
  type:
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
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  locked?: boolean;
  visible?: boolean;
  printWhenExpression?: string | null;
  style?: Record<string, unknown>;
  props?: Record<string, unknown>;
};

export type ReportBandDefinition = {
  id: string;
  type: string;
  height: number;
  enabled?: boolean;
  backgroundColor?: string;
  splitType?: "Stretch";
  printWhenExpression?: string | null;
  components: ReportComponentDefinition[];
};

export type ReportLayoutDefinition = {
  schemaVersion?: number;
  pageConfig?: ReportPageConfig;
  bands: ReportBandDefinition[];
  componentGroups?: unknown[];
};

export type ReportFieldDefinition = {
  name: string;
  label?: string;
  type?: string;
  pgTypeId?: number;
  visible?: boolean;
  format?: string;
};

export type ReportParameterDefinition = {
  id?: string;
  name: string;
  label?: string;
  type: string;
  required?: boolean;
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
  options?: Array<{ value: ReportValue; label: string }>;
  dictionaryEntityId?: number;
  valueFieldId?: number;
  displayFieldId?: number;
};

export type ReportDateRangeValue = {
  start: string;
  end: string;
};

export type ReportVariableDefinition = {
  id?: string;
  name: string;
  label?: string;
  calculation: "count" | "sum" | "avg" | "min" | "max";
  fieldName?: string;
  resetType: "report" | "group" | "page";
  resetGroupName?: string;
};

export type ReportGroupDefinition = {
  id: string;
  name: string;
  fieldName: string;
  sortDirection: "asc" | "desc";
  enabled?: boolean;
  headerBand: ReportBandDefinition;
  footerBand: ReportBandDefinition;
};

export type ReportVersionSnapshot = {
  id: string;
  reportId: string;
  version: number;
  status: string;
  sqlText: string;
  pageConfig: ReportPageConfig;
  layout: ReportLayoutDefinition;
  parameters: ReportParameterDefinition[];
  fields: ReportFieldDefinition[];
  variables: ReportVariableDefinition[];
  groups: ReportGroupDefinition[];
};
