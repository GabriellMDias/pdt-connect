import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

import { isDisplayConfigurationResponse } from "./display-configuration";
import type {
  LinkedDisplayCredential,
  DisplayRelevantError,
  PendingPairingSession,
  StoredDisplayConfiguration,
  StoredDisplayWeather,
} from "./types";

const storageKeys = {
  deviceIdentifier: "pdt.display.device-identifier.v1",
  pairingSession: "pdt.display.pairing-session.v1",
  linkedCredential: "pdt.display.credential.v1",
  configuration: "pdt.display.configuration.v1",
  lastRelevantError: "pdt.display.last-relevant-error.v1",
  weather: "pdt.display.weather.v1",
} as const;

const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

async function read(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key, secureOptions);
}

async function write(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, secureOptions);
}

async function remove(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key, secureOptions);
}

async function readJson<T>(
  key: string,
  isValid: (value: unknown) => value is T,
): Promise<T | null> {
  const raw = await read(key);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValid(parsed)) return parsed;
  } catch {
    // A entrada corrompida e removida abaixo para permitir recuperacao.
  }

  await remove(key);
  return null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizePendingPairingSession(
  value: unknown,
): PendingPairingSession | null {
  if (!isObject(value)) return null;
  const deviceId =
    typeof value.deviceId === "string"
      ? value.deviceId
      : typeof value.displayId === "string"
        ? value.displayId
        : null;
  if (
    !deviceId ||
    typeof value.deviceIdentifier !== "string" ||
    typeof value.pairingCode !== "string" ||
    typeof value.pairingToken !== "string" ||
    typeof value.expiresAt !== "string" ||
    !Number.isFinite(Date.parse(value.expiresAt))
  ) {
    return null;
  }
  return {
    deviceId,
    deviceIdentifier: value.deviceIdentifier,
    pairingCode: value.pairingCode,
    pairingToken: value.pairingToken,
    expiresAt: value.expiresAt,
  };
}

function isLinkedDisplayCredential(
  value: unknown,
): value is LinkedDisplayCredential {
  return (
    isObject(value) &&
    typeof value.displayId === "string" &&
    typeof value.deviceIdentifier === "string" &&
    typeof value.deviceToken === "string" &&
    value.deviceToken.startsWith("pdt_display_") &&
    (typeof value.name === "string" || value.name === null) &&
    (typeof value.linkedAt === "string" || value.linkedAt === null)
  );
}

function isStoredDisplayConfiguration(
  value: unknown,
): value is StoredDisplayConfiguration {
  if (!isObject(value)) return false;
  const synchronizedAt = value.synchronizedAt;
  return (
    isDisplayConfigurationResponse(value) &&
    typeof synchronizedAt === "string" &&
    Number.isFinite(Date.parse(synchronizedAt))
  );
}

function isDisplayRelevantError(value: unknown): value is DisplayRelevantError {
  return (
    isObject(value) &&
    typeof value.code === "string" &&
    value.code.length > 0 &&
    value.code.length <= 80 &&
    typeof value.message === "string" &&
    value.message.length > 0 &&
    value.message.length <= 500 &&
    typeof value.occurredAt === "string" &&
    Number.isFinite(Date.parse(value.occurredAt))
  );
}

function isStoredDisplayWeather(value: unknown): value is StoredDisplayWeather {
  if (!isObject(value)) return false;
  const weather = value.weather;
  const validWeather =
    weather === null ||
    (isObject(weather) &&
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
      Number.isFinite(Date.parse(weather.fetchedAt)));
  return (
    typeof value.displayId === "string" &&
    typeof value.locationKey === "string" &&
    validWeather &&
    (value.source === null ||
      ["PROVIDER", "CACHE", "STALE_CACHE"].includes(String(value.source))) &&
    (value.lastSuccessfulAt === null ||
      (typeof value.lastSuccessfulAt === "string" &&
        Number.isFinite(Date.parse(value.lastSuccessfulAt)))) &&
    typeof value.lastAttemptAt === "string" &&
    Number.isFinite(Date.parse(value.lastAttemptAt)) &&
    typeof value.lastAttemptSucceeded === "boolean"
  );
}

function withLegacyStoreConfiguration(value: unknown): unknown {
  if (!isObject(value) || !isObject(value.configuration)) return value;
  if (
    Object.hasOwn(value.configuration, "storeId") ||
    Object.hasOwn(value.configuration, "store")
  ) {
    return value;
  }

  return {
    ...value,
    configuration: {
      ...value.configuration,
      storeId: null,
      store: null,
    },
  };
}

export async function getOrCreateDeviceIdentifier(): Promise<string> {
  const stored = await read(storageKeys.deviceIdentifier);
  if (stored) return stored;

  const generated = Crypto.randomUUID().toLowerCase();
  await write(storageKeys.deviceIdentifier, generated);
  return generated;
}

export async function getPendingPairingSession() {
  const raw = await read(storageKeys.pairingSession);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const normalized = normalizePendingPairingSession(parsed);
    if (normalized) {
      if (!isObject(parsed) || parsed.deviceId !== normalized.deviceId) {
        await write(storageKeys.pairingSession, JSON.stringify(normalized));
      }
      return normalized;
    }
  } catch {
    // A entrada corrompida e removida abaixo para permitir recuperação.
  }
  await remove(storageKeys.pairingSession);
  return null;
}

export async function savePendingPairingSession(
  session: PendingPairingSession,
): Promise<void> {
  await write(storageKeys.pairingSession, JSON.stringify(session));
}

export async function clearPendingPairingSession(): Promise<void> {
  await remove(storageKeys.pairingSession);
}

export function getLinkedDisplayCredential() {
  return readJson(storageKeys.linkedCredential, isLinkedDisplayCredential);
}

export async function saveLinkedDisplayCredential(
  credential: LinkedDisplayCredential,
): Promise<void> {
  await write(storageKeys.linkedCredential, JSON.stringify(credential));
}

export async function getStoredDisplayConfiguration() {
  const raw = await read(storageKeys.configuration);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    const normalized = withLegacyStoreConfiguration(parsed);
    if (isStoredDisplayConfiguration(normalized)) {
      if (normalized !== parsed) {
        await write(storageKeys.configuration, JSON.stringify(normalized));
      }
      return normalized;
    }
  } catch {
    // A entrada corrompida e removida abaixo para permitir recuperacao.
  }

  await remove(storageKeys.configuration);
  return null;
}

export async function saveDisplayConfiguration(
  configuration: StoredDisplayConfiguration,
): Promise<void> {
  if (!isStoredDisplayConfiguration(configuration)) {
    throw new Error(
      "A configuração do Display não é válida para persistência.",
    );
  }
  await write(storageKeys.configuration, JSON.stringify(configuration));
}

export function getStoredDisplayWeather() {
  return readJson(storageKeys.weather, isStoredDisplayWeather);
}

export async function saveStoredDisplayWeather(
  weather: StoredDisplayWeather,
): Promise<void> {
  if (!isStoredDisplayWeather(weather)) {
    throw new Error("A previsão do tempo não é válida para persistência.");
  }
  await write(storageKeys.weather, JSON.stringify(weather));
}

export async function clearStoredDisplayWeather(): Promise<void> {
  await remove(storageKeys.weather);
}

export function getLastDisplayRelevantError() {
  return readJson(storageKeys.lastRelevantError, isDisplayRelevantError);
}

export async function saveLastDisplayRelevantError(
  error: DisplayRelevantError,
): Promise<void> {
  if (!isDisplayRelevantError(error)) return;
  await write(storageKeys.lastRelevantError, JSON.stringify(error));
}

export async function clearDisplayLinkState(): Promise<void> {
  await Promise.all([
    remove(storageKeys.pairingSession),
    remove(storageKeys.linkedCredential),
    remove(storageKeys.configuration),
    remove(storageKeys.lastRelevantError),
    remove(storageKeys.weather),
  ]);
}

export async function resetDisplayIdentity(): Promise<void> {
  await Promise.all([
    remove(storageKeys.deviceIdentifier),
    remove(storageKeys.pairingSession),
    remove(storageKeys.linkedCredential),
    remove(storageKeys.configuration),
    remove(storageKeys.lastRelevantError),
    remove(storageKeys.weather),
  ]);
}
