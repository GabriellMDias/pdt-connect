import { API_BASE, api, authHeaders } from "../../services/api";
import type {
  DataSource,
  DraftResponse,
  ReportExecutionResult,
  ReportField,
  ReportLauncherMenuItem,
  ReportLauncher,
  ReportParameterOption,
  ReportSummary,
  RuntimeReportDefinition,
  ReportEmailSchedule,
  ReportEmailDefinition,
} from "./types";

const BASE = `${API_BASE}/api/reports`;

export const reportBuilderApi = {
  list: (token?: string | null, signal?: AbortSignal) =>
    api<ReportSummary[]>(BASE, { headers: authHeaders(token), signal }),
  create: (
    token: string | undefined | null,
    body: {
      key: string;
      name: string;
      description?: string;
      dataSource: DataSource;
      controlAccess: boolean;
    },
  ) =>
    api<ReportSummary>(BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  draft: (token: string | undefined | null, id: string, signal?: AbortSignal) =>
    api<DraftResponse>(`${BASE}/${id}/draft`, {
      headers: authHeaders(token),
      signal,
    }),
  save: (token: string | undefined | null, id: string, body: unknown) =>
    api<DraftResponse>(`${BASE}/${id}/draft`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  publish: (
    token: string | undefined | null,
    id: string,
    body?: { versionId: string; revision: number },
  ) =>
    api(`${BASE}/${id}/publish`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body ?? {}),
    }),
  update: (
    token: string | undefined | null,
    id: string,
    body: {
      name?: string;
      description?: string | null;
      active?: boolean;
      controlAccess?: boolean;
    },
  ) =>
    api<ReportSummary>(`${BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  validateQuery: (
    token: string | undefined | null,
    id: string,
    body: unknown,
    signal?: AbortSignal,
  ) =>
    api<{ ok: true; parameterNames: string[] }>(
      `${BASE}/${id}/query/validate`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify(body),
        signal,
      },
    ),
  detectFields: (
    token: string | undefined | null,
    id: string,
    body: unknown,
    signal?: AbortSignal,
  ) =>
    api<{ fields: ReportField[] }>(`${BASE}/${id}/query/fields`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
      signal,
    }),
  sample: (
    token: string | undefined | null,
    id: string,
    body: unknown,
    signal?: AbortSignal,
  ) =>
    api<{ fields: Array<{ name: string }>; rows: Record<string, unknown>[] }>(
      `${BASE}/${id}/query/sample`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify(body),
        signal,
      },
    ),
  previewDraft: (
    token: string | undefined | null,
    id: string,
    parameters: Record<string, unknown>,
    signal?: AbortSignal,
  ) =>
    api<ReportExecutionResult>(`${BASE}/${id}/draft/preview`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ parameters }),
      signal,
    }),
  pdfDraft: (
    token: string | undefined | null,
    id: string,
    parameters: Record<string, unknown>,
    signal?: AbortSignal,
  ) => downloadPdf(`${BASE}/${id}/draft/pdf`, token, parameters, signal),
  draftOptions: (
    token: string | undefined | null,
    id: string,
    parameterName: string,
    search = "",
    signal?: AbortSignal,
  ) =>
    api<ReportParameterOption[]>(
      `${BASE}/${id}/draft/parameters/${encodeURIComponent(parameterName)}/options?search=${encodeURIComponent(search)}`,
      { headers: authHeaders(token), signal },
    ),
};

const RUNTIME_BASE = `${API_BASE}/api/report-runtime`;

export const reportRuntimeApi = {
  launcherDefinition: (
    token: string | undefined | null,
    launcherId: string,
    signal?: AbortSignal,
  ) =>
    api<RuntimeReportDefinition>(
      `${RUNTIME_BASE}/launchers/${encodeURIComponent(launcherId)}`,
      { headers: authHeaders(token), signal },
    ),
  launcherOptions: (
    token: string | undefined | null,
    launcherId: string,
    parameterName: string,
    search = "",
    signal?: AbortSignal,
  ) =>
    api<ReportParameterOption[]>(
      `${RUNTIME_BASE}/launchers/${encodeURIComponent(launcherId)}/parameters/${encodeURIComponent(parameterName)}/options?search=${encodeURIComponent(search)}`,
      { headers: authHeaders(token), signal },
    ),
  launcherPreview: (
    token: string | undefined | null,
    launcherId: string,
    parameters: Record<string, unknown>,
    signal?: AbortSignal,
  ) =>
    api<ReportExecutionResult>(
      `${RUNTIME_BASE}/launchers/${encodeURIComponent(launcherId)}/preview`,
      {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({ parameters }),
        signal,
      },
    ),
  launcherPdf: (
    token: string | undefined | null,
    launcherId: string,
    parameters: Record<string, unknown>,
    signal?: AbortSignal,
  ) =>
    downloadPdf(
      `${RUNTIME_BASE}/launchers/${encodeURIComponent(launcherId)}/pdf`,
      token,
      parameters,
      signal,
    ),
};

export const reportLaunchersApi = {
  menu: (token?: string | null) =>
    api<ReportLauncherMenuItem[]>(`${API_BASE}/api/report-launchers/menu`, {
      headers: authHeaders(token),
    }),
  list: (
    token: string | undefined | null,
    reportId: string,
    signal?: AbortSignal,
  ) =>
    api<ReportLauncher[]>(`${BASE}/${reportId}/launchers`, {
      headers: authHeaders(token),
      signal,
    }),
  create: (
    token: string | undefined | null,
    reportId: string,
    body: Omit<
      ReportLauncher,
      "id" | "launcherKey" | "reportId" | "createdAt" | "updatedAt"
    >,
  ) =>
    api<ReportLauncher>(`${BASE}/${reportId}/launchers`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  update: (
    token: string | undefined | null,
    reportId: string,
    launcherId: string,
    body: Partial<ReportLauncher>,
  ) =>
    api<ReportLauncher>(`${BASE}/${reportId}/launchers/${launcherId}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  remove: (
    token: string | undefined | null,
    reportId: string,
    launcherId: string,
  ) =>
    api(`${BASE}/${reportId}/launchers/${launcherId}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),
};

const REPORT_EMAIL_BASE = `${API_BASE}/api/report-email-schedules`;

export const reportEmailSchedulesApi = {
  list: (token?: string | null, signal?: AbortSignal) =>
    api<ReportEmailSchedule[]>(REPORT_EMAIL_BASE, {
      headers: authHeaders(token),
      signal,
    }),
  reports: (token?: string | null, signal?: AbortSignal) =>
    api<
      Array<{
        id: string;
        key: string;
        name: string;
        description?: string | null;
      }>
    >(`${REPORT_EMAIL_BASE}/metadata/reports`, {
      headers: authHeaders(token),
      signal,
    }),
  recipients: (token?: string | null, signal?: AbortSignal) =>
    api<Array<{ id: number; name: string; email: string }>>(
      `${REPORT_EMAIL_BASE}/metadata/recipients`,
      { headers: authHeaders(token), signal },
    ),
  definition: (
    token: string | null | undefined,
    reportId: string,
    signal?: AbortSignal,
  ) =>
    api<ReportEmailDefinition>(
      `${REPORT_EMAIL_BASE}/metadata/reports/${reportId}`,
      { headers: authHeaders(token), signal },
    ),
  options: (
    token: string | null | undefined,
    reportId: string,
    parameterName: string,
    signal?: AbortSignal,
  ) =>
    api<ReportParameterOption[]>(
      `${REPORT_EMAIL_BASE}/metadata/reports/${reportId}/parameters/${encodeURIComponent(parameterName)}/options`,
      { headers: authHeaders(token), signal },
    ),
  create: (token: string | null | undefined, body: unknown) =>
    api<ReportEmailSchedule>(REPORT_EMAIL_BASE, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  update: (token: string | null | undefined, id: string, body: unknown) =>
    api<ReportEmailSchedule>(`${REPORT_EMAIL_BASE}/${id}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }),
  remove: (token: string | null | undefined, id: string) =>
    api(`${REPORT_EMAIL_BASE}/${id}`, {
      method: "DELETE",
      headers: authHeaders(token),
    }),
  runNow: (token: string | null | undefined, id: string) =>
    api(`${REPORT_EMAIL_BASE}/${id}/run-now`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({}),
    }),
  preview: (
    token: string | null | undefined,
    body: unknown,
    signal?: AbortSignal,
  ) =>
    api<{
      subject: string;
      body: string;
      recipients: Array<{ id: number; name: string; email: string }>;
      attachmentName: string;
    }>(`${REPORT_EMAIL_BASE}/preview-email`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
      signal,
    }),
};

async function downloadPdf(
  url: string,
  token: string | undefined | null,
  parameters: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const response = await fetch(url, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ parameters }),
    signal,
  });
  if (!response.ok) {
    const raw = await response.text();
    let message = raw || `Falha ao gerar PDF (${response.status}).`;
    try {
      const payload = JSON.parse(raw) as { message?: string | string[] };
      message = Array.isArray(payload.message)
        ? payload.message.join("; ")
        : payload.message || message;
    } catch {
      // Mantém a mensagem textual retornada por proxies/servidores não JSON.
    }
    throw new Error(message);
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="([^"]+)"/.exec(disposition);
  return {
    blob: await response.blob(),
    fileName: match?.[1] ?? "relatorio.pdf",
    executionId: response.headers.get("x-report-execution-id"),
  };
}
