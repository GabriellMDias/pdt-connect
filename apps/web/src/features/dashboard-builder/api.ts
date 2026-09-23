import { API_BASE, api, authHeaders } from "../../services/api";
import type {
  ReportField,
  ReportParameter,
  ReportLauncherMenuItem,
} from "../report-builder/types";
export type DashboardDataSource = "VRMASTER" | "PDT_CONNECT";
export type DashboardLevelArgumentType =
  | "text"
  | "string"
  | "integer"
  | "decimal"
  | "boolean"
  | "date"
  | "datetime"
  | "time"
  | "uuid";
export type DashboardLevelArgument = {
  name: string;
  type: DashboardLevelArgumentType;
  required: boolean;
};
export type DashboardComponentEvent = {
  eventType: "DOUBLE_CLICK_ROW";
  action: {
    type: "OPEN_DASHBOARD_LEVEL";
    targetLevelKey: string;
    argumentMappings: {
      argumentName: string;
      value: { source: "ROW_FIELD"; fieldName: string };
    }[];
  };
};
export type DashboardColumn = {
  field: string;
  label: string;
  visible: boolean;
  order: number;
  width: number;
  alignment: "left" | "center" | "right";
  format: string;
  sortable: boolean;
  aggregate?: "count" | "sum" | "avg" | "min" | "max";
  sticky?: boolean;
};
export type DashboardTableConfig = {
  mode: "PAGINATED" | "CONTINUOUS";
  pageSize: number;
  pageSizeOptions: number[];
  chunkSize: number;
  overscan: number;
  preloadThreshold: number;
  maxCachedChunks: number;
  rowHeight: number;
  stableSortField?: string;
  sortDirection: "asc" | "desc";
  columns: DashboardColumn[];
};
export type DashboardTextConfig = {
  fontFamily: "Inter" | "Arial" | "Georgia" | "Times New Roman" | "Courier New";
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  alignment: "left" | "center" | "right" | "justify";
  background: string;
  borderWidth: number;
  borderStyle: "solid" | "dashed" | "dotted" | "double";
  borderColor: string;
  borderRadius: number;
  padding: number;
};
export type DashboardFilter = {
  field: string;
  operator: "eq" | "contains" | "gte" | "lte" | "isNull" | "in" | "notIn";
  value?: string | number | boolean | null;
  values?: DashboardScalar[];
};
export type DashboardScalar = string | number | boolean | null;
export type DashboardDistinct = {
  versionId: string;
  values: DashboardScalar[];
  offset: number;
  limit: number;
  hasMore: boolean;
};
export type DashboardBlock = {
  versionId: string;
  rows: Record<string, unknown>[];
  fields: ReportField[];
  offset: number;
  limit: number;
  hasMore: boolean;
  total?: number;
  aggregates?: Record<string, unknown>;
  warnings?: string[];
  durationMs: number;
};
export type Component = {
  key: string;
  title: string;
  type: "TABLE" | "TEXT";
  sortOrder: number;
  x: number;
  y: number;
  width: number;
  height: number;
  sqlText: string;
  text: string;
  fields: ReportField[];
  dataSource?: DashboardDataSource | null;
  parameterNames?: string[];
  tableConfig?: Partial<DashboardTableConfig> | null;
  textConfig?: Partial<DashboardTextConfig> | null;
  /** null = legacy next-level action; [] = explicitly no action. */
  events?: DashboardComponentEvent[] | null;
};
export type Level = {
  key: string;
  name: string;
  sortOrder: number;
  arguments?: DashboardLevelArgument[];
  components: Component[];
};
export type Version = {
  id: string;
  version: number;
  revision: number;
  status: "DRAFT" | "PUBLISHED";
  parameters: ReportParameter[];
  levels: Level[];
};
export type Dashboard = {
  id: string;
  key: string;
  name: string;
  description?: string;
  dataSource: "VRMASTER" | "PDT_CONNECT";
  controlAccess: boolean;
  active: boolean;
  versions?: Version[];
};
export type Definition = {
  dashboard: Dashboard;
  version: Version;
  parameterPreset?: Record<string, unknown>;
};
export type Launcher = {
  id?: string;
  label: string;
  parentMenuKey: string;
  iconKey: string;
  sortOrder: number;
  enabled: boolean;
  keywords: string[];
  parameterPreset?: Record<string, unknown>;
};
export type Result = {
  type: "TABLE" | "TEXT";
  rows?: Record<string, unknown>[];
  fields?: ReportField[];
  text?: string;
  textConfig?: DashboardTextConfig;
  truncated?: boolean;
  durationMs?: number;
  versionId: string;
};
export function dashboardRequest<T>(
  token: string | null | undefined,
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  return api<T>(`${API_BASE}/api/${path}`, {
    method,
    headers: authHeaders(token),
    signal,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export async function dashboardExport(
  token: string | null | undefined,
  path: string,
  body: unknown,
  signal: AbortSignal,
) {
  const response = await fetch(`${API_BASE}/api/${path}/export`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { message?: string | string[] } | null;
    throw new Error(Array.isArray(error?.message) ? error.message.join("; ") : error?.message || `Falha na exportação (${response.status}).`);
  }
  return response.blob();
}
export type DashboardMenuItem = Omit<
  ReportLauncherMenuItem,
  "launcherKey" | "reportKey"
> & {
  dashboardKey: string;
  /** Kept by the API for older clients; the shared menu uses dashboardKey. */
  reportKey?: string;
};
export const dashboardMenu = (token: string | null | undefined) =>
  dashboardRequest<DashboardMenuItem[]>(token, "dashboard-runtime/menu");
export const runtimeBase = (id: string, runtime: boolean) =>
  runtime ? `dashboard-runtime/launchers/${id}` : `dashboards/${id}/draft`;
