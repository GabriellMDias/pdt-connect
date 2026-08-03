import { API_BASE, api, authHeaders } from "../../../services/api";
import type {
  MobileDeviceDetail,
  MobileDeviceFilters,
  MobileDeviceSortField,
  MobileDeviceMutationResult,
  PaginatedMobileDeviceAuditEvents,
  PaginatedMobileDevices,
  SortDirection,
} from "./types";

const DEVICES_BASE = `${API_BASE}/api/mobile/devices`;
const AUDIT_BASE = `${API_BASE}/api/mobile/device-audit-events`;

type ErrorPayload = {
  message?: string | string[];
  code?: string;
};

export class MobileDeviceApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(
    message: string,
    status: number,
    code?: string,
  ) {
    super(message);
    this.name = "MobileDeviceApiError";
    this.status = status;
    this.code = code;
  }
}

async function mutateDevice(
  token: string | null | undefined,
  path: string,
  method: "PATCH" | "POST",
  body: Record<string, unknown>,
) {
  const response = await fetch(`${DEVICES_BASE}/${path}`, {
    method,
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  if (!response.ok) {
    let payload: ErrorPayload = {};
    try {
      payload = raw ? (JSON.parse(raw) as ErrorPayload) : {};
    } catch {
      // Mantém fallback abaixo.
    }
    const message = Array.isArray(payload.message)
      ? payload.message.join("; ")
      : payload.message || raw || `Falha na operação (${response.status}).`;
    throw new MobileDeviceApiError(message, response.status, payload.code);
  }
  if (!raw) {
    throw new MobileDeviceApiError(
      "A API retornou uma resposta vazia para a operação.",
      500,
    );
  }
  return JSON.parse(raw) as MobileDeviceMutationResult;
}

function appendDate(
  params: URLSearchParams,
  key: string,
  value: string | undefined,
) {
  if (value) params.set(key, value);
}

export const mobileDevicesApi = {
  list(
    token: string | null | undefined,
    input: {
      page: number;
      pageSize: number;
      sortBy: MobileDeviceSortField;
      sortDirection: SortDirection;
      filters: MobileDeviceFilters;
    },
  ) {
    const params = new URLSearchParams({
      page: String(input.page),
      pageSize: String(input.pageSize),
      sortBy: input.sortBy,
      sortDirection: input.sortDirection,
    });
    const { filters } = input;

    if (filters.name.trim()) params.set("name", filters.name.trim());
    if (filters.identifier.trim()) {
      params.set("identifier", filters.identifier.trim());
    }
    if (filters.status) params.set("status", filters.status);
    if (filters.platform) params.set("platform", filters.platform);
    if (filters.appVersion.trim()) {
      params.set("appVersion", filters.appVersion.trim());
    }
    if (filters.registrationSource) {
      params.set("registrationSource", filters.registrationSource);
    }
    for (const storeId of filters.storeIds) {
      params.append("storeIds", String(storeId));
    }
    appendDate(params, "lastSeenFrom", filters.lastSeenFrom);
    appendDate(params, "lastSeenTo", filters.lastSeenTo);
    appendDate(params, "lastSyncFrom", filters.lastSyncFrom);
    appendDate(params, "lastSyncTo", filters.lastSyncTo);

    return api<PaginatedMobileDevices>(
      `${DEVICES_BASE}?${params.toString()}`,
      { headers: authHeaders(token) },
    );
  },

  get(token: string | null | undefined, deviceId: string) {
    return api<MobileDeviceDetail>(
      `${DEVICES_BASE}/${encodeURIComponent(deviceId)}`,
      { headers: authHeaders(token) },
    );
  },

  updateStores(
    token: string | null | undefined,
    deviceId: string,
    input: {
      storeIds: number[];
      reason: string;
      expectedAuthorizationRevision: number;
    },
  ) {
    return mutateDevice(
      token,
      `${encodeURIComponent(deviceId)}/stores`,
      "PATCH",
      input,
    );
  },

  revoke(
    token: string | null | undefined,
    deviceId: string,
    input: { reason: string; expectedAuthorizationRevision: number },
  ) {
    return mutateDevice(
      token,
      `${encodeURIComponent(deviceId)}/revoke`,
      "POST",
      input,
    );
  },

  authorize(
    token: string | null | undefined,
    deviceId: string,
    input: {
      reason: string;
      expectedStatus: "REVOKED" | "BLOCKED";
      expectedAuthorizationRevision: number;
    },
  ) {
    return mutateDevice(
      token,
      `${encodeURIComponent(deviceId)}/authorize`,
      "POST",
      input,
    );
  },

  revokeSessions(
    token: string | null | undefined,
    deviceId: string,
    input: { reason: string; expectedAuthorizationRevision: number },
  ) {
    return mutateDevice(
      token,
      `${encodeURIComponent(deviceId)}/sessions/revoke`,
      "POST",
      input,
    );
  },

  listAuditEvents(
    token: string | null | undefined,
    input: {
      deviceId: string;
      initialDate: string;
      finalDate: string;
      eventType?: string;
      page: number;
      pageSize: number;
      sortDirection: SortDirection;
    },
  ) {
    const params = new URLSearchParams({
      deviceId: input.deviceId,
      initialDate: input.initialDate,
      finalDate: input.finalDate,
      page: String(input.page),
      pageSize: String(input.pageSize),
      sortDirection: input.sortDirection,
    });
    if (input.eventType) params.set("eventType", input.eventType);

    return api<PaginatedMobileDeviceAuditEvents>(
      `${AUDIT_BASE}?${params.toString()}`,
      { headers: authHeaders(token) },
    );
  },
};
