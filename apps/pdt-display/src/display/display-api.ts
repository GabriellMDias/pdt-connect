import { ENV } from "../config/env";
import { isDisplayConfigurationResponse } from "./display-configuration";
import type {
  DisplayConfigurationResponse,
  DisplayHeartbeatTelemetry,
  DisplayWeatherResponse,
  LinkedDisplayCredential,
  PairingStatusResponse,
  PendingPairingSession,
} from "./types";
import { observeServerTime } from "./server-clock";
import {
  parseContentManifestResponse,
  type DisplayContentManifestResponse,
} from "../content/content-manifest";

const REQUEST_TIMEOUT_MS = 10_000;

type ApiErrorPayload = {
  code?: string;
  message?: string | string[];
};

export class DisplayApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "DisplayApiError";
    this.status = status;
    this.code = code;
  }
}

function errorMessage(payload: ApiErrorPayload, fallback: string): string {
  if (Array.isArray(payload.message)) return payload.message.join("; ");
  return payload.message?.trim() || fallback;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const requestStartedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${ENV.API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
    });
    const raw = await response.text();
    let parsed: unknown = null;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const payload = (parsed ?? {}) as ApiErrorPayload;
      throw new DisplayApiError(
        errorMessage(payload, `Falha na API (${response.status}).`),
        response.status,
        payload.code,
      );
    }

    if (parsed && typeof parsed === "object") {
      observeServerTime(
        (parsed as { serverTime?: unknown }).serverTime,
        requestStartedAt,
        Date.now(),
      );
    }
    return parsed as T;
  } catch (error) {
    if (error instanceof DisplayApiError) throw error;
    const timedOut = error instanceof Error && error.name === "AbortError";
    throw new DisplayApiError(
      timedOut
        ? "A API demorou para responder."
        : "Sem conexão com a API do PDT Connect.",
      0,
      timedOut ? "request_timeout" : "network_unavailable",
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function requestPairing(
  deviceIdentifier: string,
): Promise<PendingPairingSession> {
  const response = await apiRequest<{
    deviceId?: string;
    displayId?: string;
    deviceIdentifier: string;
    status: "PENDING";
    pairingCode: string;
    pairingToken: string;
    expiresAt: string;
  }>("/displays/pairing-requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceIdentifier }),
  });

  const deviceId = response?.deviceId ?? response?.displayId;

  if (
    !deviceId ||
    !response.pairingCode ||
    !response.pairingToken ||
    !response.expiresAt
  ) {
    throw new DisplayApiError(
      "A API retornou uma solicitação de vínculo inválida.",
      0,
      "invalid_pairing_response",
    );
  }

  return {
    deviceId,
    deviceIdentifier: response.deviceIdentifier || deviceIdentifier,
    pairingCode: response.pairingCode,
    pairingToken: response.pairingToken,
    expiresAt: response.expiresAt,
  };
}

export function getPairingStatus(session: PendingPairingSession) {
  const query = new URLSearchParams({
    deviceIdentifier: session.deviceIdentifier,
  });
  return apiRequest<PairingStatusResponse>(
    `/displays/pairing-status?${query.toString()}`,
    {
      headers: {
        "X-Display-Pairing-Token": session.pairingToken,
      },
    },
  );
}

export async function sendHeartbeat(
  credential: LinkedDisplayCredential,
  telemetry: DisplayHeartbeatTelemetry,
): Promise<void> {
  await apiRequest<{
    status: "ok";
    lastSeenAt: string;
    lastHeartbeatAt: string;
    serverTime: string;
  }>("/displays/heartbeat", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${credential.deviceToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(telemetry),
  });
}

export async function getDisplayConfiguration(
  credential: LinkedDisplayCredential,
): Promise<DisplayConfigurationResponse> {
  const response = await apiRequest<unknown>("/displays/configuration", {
    headers: {
      Authorization: `Bearer ${credential.deviceToken}`,
    },
  });

  if (
    !isDisplayConfigurationResponse(response) ||
    response.displayId !== credential.displayId
  ) {
    throw new DisplayApiError(
      "A API retornou uma configuração de Display inválida.",
      0,
      "invalid_display_configuration",
    );
  }

  return response;
}

export async function getDisplayWeather(
  credential: LinkedDisplayCredential,
): Promise<DisplayWeatherResponse> {
  const response = await apiRequest<unknown>("/displays/weather", {
    headers: { Authorization: `Bearer ${credential.deviceToken}` },
  });
  if (!isDisplayWeatherResponse(response)) {
    throw new DisplayApiError(
      "A API retornou uma previsão do tempo inválida.",
      0,
      "invalid_display_weather",
    );
  }
  return response;
}

export function getDisplayAppRelease(
  credential: LinkedDisplayCredential,
): Promise<unknown> {
  return apiRequest<unknown>("/displays/app-release", {
    headers: { Authorization: `Bearer ${credential.deviceToken}` },
  });
}

function isDisplayWeatherResponse(
  value: unknown,
): value is DisplayWeatherResponse {
  if (typeof value !== "object" || value === null) return false;
  const response = value as Record<string, unknown>;
  const location = response.requestedLocation as Record<string, unknown>;
  const weather = response.weather as Record<string, unknown>;
  return (
    typeof response.locationKey === "string" &&
    typeof location === "object" &&
    location !== null &&
    typeof location.city === "string" &&
    typeof location.state === "string" &&
    Number.isInteger(location.cityCode) &&
    typeof weather === "object" &&
    weather !== null &&
    typeof weather.city === "string" &&
    typeof weather.region === "string" &&
    typeof weather.temperatureC === "number" &&
    Number.isFinite(weather.temperatureC) &&
    typeof weather.condition === "string" &&
    Number.isInteger(weather.conditionCode) &&
    typeof weather.isDay === "boolean" &&
    typeof weather.observedAt === "string" &&
    Number.isFinite(Date.parse(weather.observedAt)) &&
    typeof weather.fetchedAt === "string" &&
    Number.isFinite(Date.parse(weather.fetchedAt)) &&
    ["PROVIDER", "CACHE", "STALE_CACHE"].includes(String(response.source)) &&
    typeof response.serverTime === "string" &&
    Number.isFinite(Date.parse(response.serverTime))
  );
}

export async function getDisplayContentManifest(
  credential: LinkedDisplayCredential,
  currentRevision: number | null,
  currentProductsRevision: string | null,
): Promise<DisplayContentManifestResponse> {
  const params = new URLSearchParams();
  if (currentRevision !== null) {
    params.set("revision", String(currentRevision));
  }
  params.set("productsRevision", currentProductsRevision ?? "");
  const query = `?${params.toString()}`;
  const response = await apiRequest<unknown>(
    `/displays/content/manifest${query}`,
    {
      headers: { Authorization: `Bearer ${credential.deviceToken}` },
    },
  );
  const parsed = parseContentManifestResponse(response, credential.displayId);
  if (!parsed) {
    throw new DisplayApiError(
      "A API retornou um manifesto de conteúdo inválido.",
      0,
      "invalid_content_manifest",
    );
  }
  return parsed;
}
