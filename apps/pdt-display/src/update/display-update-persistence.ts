import * as SecureStore from "expo-secure-store";

import { ENV } from "../config/env";
import { parseDisplayReleaseMetadata } from "./display-update-domain";
import type { PersistedDisplayUpdate } from "./types";

const UPDATE_STORAGE_KEY = "pdt.display.app-update.v1";
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

function parsePersistedUpdate(value: unknown): PersistedDisplayUpdate | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  const metadata = parseDisplayReleaseMetadata(candidate.metadata, ENV.API_URL);
  if (!metadata) return null;
  if (
    candidate.readyFileUri !== null &&
    typeof candidate.readyFileUri !== "string"
  ) {
    return null;
  }
  if (
    candidate.dismissedUntil !== null &&
    (typeof candidate.dismissedUntil !== "string" ||
      !Number.isFinite(Date.parse(candidate.dismissedUntil)))
  ) {
    return null;
  }
  return {
    metadata,
    readyFileUri: candidate.readyFileUri,
    dismissedUntil: candidate.dismissedUntil,
  };
}

export async function loadPersistedDisplayUpdate(): Promise<PersistedDisplayUpdate | null> {
  const raw = await SecureStore.getItemAsync(UPDATE_STORAGE_KEY, secureOptions);
  if (!raw) return null;
  try {
    const parsed = parsePersistedUpdate(JSON.parse(raw));
    if (parsed) return parsed;
  } catch {
    // Remove o estado inválido abaixo.
  }
  await clearPersistedDisplayUpdate();
  return null;
}

export function savePersistedDisplayUpdate(
  value: PersistedDisplayUpdate,
): Promise<void> {
  return SecureStore.setItemAsync(
    UPDATE_STORAGE_KEY,
    JSON.stringify(value),
    secureOptions,
  );
}

export function clearPersistedDisplayUpdate(): Promise<void> {
  return SecureStore.deleteItemAsync(UPDATE_STORAGE_KEY, secureOptions);
}
