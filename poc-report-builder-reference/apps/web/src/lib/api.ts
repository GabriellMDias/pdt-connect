import type {
  CreateDatabaseConnectionInput,
  DatabaseConnection,
  Report,
  ReportField,
  ReportParameterOption,
  ReportPreviewResult,
  ReportSqlDiscoverFieldsResult,
  ReportSqlRequest,
  ReportSqlSampleResult,
  ReportSqlValidationResult,
  ReportVersionDTO
} from "@poc-report-builder/shared";

export interface DownloadResult {
  blob: Blob;
  fileName?: string;
}

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

async function http<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const hasBody = options.body !== undefined;

  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ message: response.statusText }));
    const message = Array.isArray(payload.message) ? payload.message.join(", ") : payload.message;
    throw new Error(message || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

async function download(path: string, body: unknown): Promise<DownloadResult> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(payload.message || `HTTP ${response.status}`);
  }

  return {
    blob: await response.blob(),
    fileName: fileNameFromContentDisposition(response.headers.get("Content-Disposition"))
  };
}

function fileNameFromContentDisposition(value: string | null): string | undefined {
  if (!value) {
    return undefined;
  }

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(value);
  if (utf8Match) {
    return decodeURIComponent(utf8Match[1]);
  }

  return /filename="?([^";]+)"?/i.exec(value)?.[1];
}

export const api = {
  connections: {
    list: () => http<DatabaseConnection[]>("/database-connections"),
    create: (input: CreateDatabaseConnectionInput) =>
      http<DatabaseConnection>("/database-connections", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    update: (id: string, input: Partial<CreateDatabaseConnectionInput>) =>
      http<DatabaseConnection>(`/database-connections/${id}`, {
        method: "PUT",
        body: JSON.stringify(input)
      }),
    remove: (id: string) =>
      http<{ ok: boolean }>(`/database-connections/${id}`, {
        method: "DELETE"
      }),
    test: (id: string) =>
      http<{ ok: boolean }>(`/database-connections/${id}/test`, {
        method: "POST",
        body: JSON.stringify({})
      }),
    testDraft: (input: CreateDatabaseConnectionInput) =>
      http<{ ok: boolean }>("/database-connections/test", {
        method: "POST",
        body: JSON.stringify(input)
      })
  },
  reports: {
    list: () => http<Report[]>("/reports"),
    get: (id: string) => http<Report>(`/reports/${id}`),
    create: (input: Pick<Report, "name" | "connectionId"> & { description?: string; sql?: string }) =>
      http<Report>("/reports", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    update: (id: string, input: Partial<Report>) =>
      http<Report>(`/reports/${id}`, {
        method: "PUT",
        body: JSON.stringify(input)
      }),
    remove: (id: string) =>
      http<{ ok: boolean }>(`/reports/${id}`, {
        method: "DELETE"
      }),
    getCurrentVersion: (id: string) => http<ReportVersionDTO>(`/reports/${id}/current-version`),
    updateCurrentVersion: (id: string, input: Partial<ReportVersionDTO> & { sqlText?: string }) =>
      http<ReportVersionDTO>(`/reports/${id}/current-version`, {
        method: "PUT",
        body: JSON.stringify(input)
      }),
    validateSql: (input: ReportSqlRequest) =>
      http<ReportSqlValidationResult>("/reports/sql/validate", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    discoverFields: (input: ReportSqlRequest) =>
      http<ReportSqlDiscoverFieldsResult>("/reports/sql/discover-fields", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    sampleSql: (input: ReportSqlRequest) =>
      http<ReportSqlSampleResult>("/reports/sql/sample", {
        method: "POST",
        body: JSON.stringify(input)
      }),
    parameterOptions: (id: string, parameterName: string, input: { parameters?: Record<string, unknown>; limit?: number } = {}) =>
      http<ReportParameterOption[]>(`/reports/${id}/parameters/${encodeURIComponent(parameterName)}/options`, {
        method: "POST",
        body: JSON.stringify(input)
      }),
    getDesigner: (id: string) => http<Report>(`/reports/${id}/designer`),
    updateDesigner: (id: string, input: Partial<Report>) =>
      http<Report>(`/reports/${id}/designer`, {
        method: "PATCH",
        body: JSON.stringify(input)
      }),
    detectFields: (id: string, input: { sql?: string; parameterValues?: Record<string, unknown> }) =>
      http<ReportField[]>(`/reports/${id}/designer/detect-fields`, {
        method: "POST",
        body: JSON.stringify(input)
      }),
    preview: (id: string, input: { parameters?: Record<string, unknown>; limit?: number }) =>
      http<ReportPreviewResult>(`/reports/${id}/preview`, {
        method: "POST",
        body: JSON.stringify(input)
      }),
    exportPdf: (id: string, input: { parameters?: Record<string, unknown>; limit?: number }) =>
      download(`/reports/${id}/export/pdf`, input)
  }
};
