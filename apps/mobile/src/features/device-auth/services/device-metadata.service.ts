import * as Application from "expo-application";
import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  getAppMeta,
  getDeviceAuthState,
  setAppMeta,
} from "@/src/database/repositories";
import {
  buildCustomizedDeviceNamePreference,
  buildDeviceRegistrationMetadata,
  buildInitialDeviceNamePreference,
  isValidDeviceName,
  normalizeDeviceName,
  reconcileDeviceNamePreference,
  type DeviceNamePreference,
} from "@/src/features/device-auth/services/device-name-policy";

const DEVICE_IDENTIFICATION_META_KEY = "device.identification";

export type RemoteDeviceMetadata = {
  name: string;
  deviceModel?: string | null;
};

export type DeviceNameSettingsState = {
  name: string;
  modelName: string | null;
  customized: boolean;
  syncPending: boolean;
  persisted: boolean;
};

function getApplicationName(): string {
  return (
    normalizeDeviceName(Application.applicationName) ||
    normalizeDeviceName(Constants.expoConfig?.name) ||
    "PDT Connect"
  );
}

export function getReadableDeviceModel(): string | null {
  const platformConstants = Platform.constants as {
    Model?: unknown;
  };
  const androidModel =
    Platform.OS === "android" && typeof platformConstants.Model === "string"
      ? platformConstants.Model
      : null;
  const iosModel =
    Platform.OS === "ios" ? Constants.platform?.ios?.model : null;
  const modelName = normalizeDeviceName(androidModel ?? iosModel);
  return isValidDeviceName(modelName) ? modelName : null;
}

function getNativeDeviceName(): string | null {
  const name = normalizeDeviceName(Constants.deviceName);
  return isValidDeviceName(name) ? name : null;
}

function buildFallbackName(installationId: string): string {
  const applicationName = getApplicationName();
  if (isValidDeviceName(applicationName)) return applicationName;

  const prefix = installationId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 6);
  return `PDT Connect ${prefix.toUpperCase()}`;
}

function parseDeviceNamePreference(
  value: string | null | undefined,
  updatedAt: string | null | undefined,
): DeviceNamePreference | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<DeviceNamePreference>;
    if (
      !isValidDeviceName(parsed.name) ||
      typeof parsed.customized !== "boolean" ||
      typeof parsed.syncPending !== "boolean"
    ) {
      return null;
    }
    return {
      name: normalizeDeviceName(parsed.name),
      customized: parsed.customized,
      syncPending: parsed.syncPending,
      updatedAt:
        typeof parsed.updatedAt === "string" && parsed.updatedAt
          ? parsed.updatedAt
          : updatedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

export async function loadDeviceNamePreference(): Promise<DeviceNamePreference | null> {
  const row = await getAppMeta(DEVICE_IDENTIFICATION_META_KEY);
  return parseDeviceNamePreference(row?.value, row?.updated_at);
}

export async function saveDeviceNamePreference(
  preference: DeviceNamePreference,
): Promise<void> {
  await setAppMeta(
    DEVICE_IDENTIFICATION_META_KEY,
    JSON.stringify(preference),
    preference.updatedAt,
  );
}

export async function loadDeviceNameSettingsState(): Promise<DeviceNameSettingsState> {
  const [preference, state] = await Promise.all([
    loadDeviceNamePreference(),
    getDeviceAuthState(),
  ]);
  const modelName = getReadableDeviceModel();
  if (preference) {
    return {
      name: preference.name,
      modelName,
      customized: preference.customized,
      syncPending: preference.syncPending,
      persisted: true,
    };
  }

  const installationId = normalizeDeviceName(state?.installation_id);
  const initial = buildInitialDeviceNamePreference({
    modelName,
    nativeDeviceName: getNativeDeviceName(),
    fallbackName: buildFallbackName(installationId),
    now: new Date().toISOString(),
  });

  if (state?.device_id) {
    return {
      name: initial.name,
      modelName,
      customized: false,
      syncPending: false,
      persisted: false,
    };
  }

  await saveDeviceNamePreference(initial);
  return {
    name: initial.name,
    modelName,
    customized: false,
    syncPending: true,
    persisted: true,
  };
}

export async function saveCustomizedDeviceName(
  name: string,
): Promise<DeviceNamePreference> {
  const preference = buildCustomizedDeviceNamePreference(
    name,
    new Date().toISOString(),
  );
  await saveDeviceNamePreference(preference);
  return preference;
}

export async function prepareDeviceRegistrationMetadata(input: {
  installationId: string;
  existingDeviceId?: string | null;
}): Promise<{
  deviceName: string;
  deviceModel?: string;
  persistedName: string | null;
}> {
  let preference: DeviceNamePreference | null = null;
  try {
    preference = await loadDeviceNamePreference();
  } catch {
    // O cadastro continua com os metadados nativos quando a preferência local
    // não puder ser lida. Nenhuma falha de nome pode bloquear a autenticação.
  }
  const modelName = getReadableDeviceModel();
  const fallbackName = buildFallbackName(input.installationId);

  if (!preference && !input.existingDeviceId) {
    preference = buildInitialDeviceNamePreference({
      modelName,
      nativeDeviceName: getNativeDeviceName(),
      fallbackName,
      now: new Date().toISOString(),
    });
    try {
      await saveDeviceNamePreference(preference);
    } catch {
      // A identidade e a autenticação do dispositivo não podem depender da
      // preferência de nome. O mesmo valor ainda segue no cadastro atual.
    }
  }

  return {
    ...buildDeviceRegistrationMetadata({
      preference,
      modelName,
      nativeDeviceName: getNativeDeviceName(),
      fallbackName,
    }),
    persistedName: preference?.name ?? null,
  };
}

export async function markDeviceNameSyncedIfCurrent(
  expectedName: string,
): Promise<void> {
  const current = await loadDeviceNamePreference();
  if (
    !current ||
    current.name !== normalizeDeviceName(expectedName) ||
    !current.syncPending
  ) {
    return;
  }
  await saveDeviceNamePreference({
    ...current,
    syncPending: false,
    updatedAt: new Date().toISOString(),
  });
}

export async function reconcileDeviceNameFromBootstrap(
  remote: RemoteDeviceMetadata | null | undefined,
): Promise<void> {
  if (!remote) return;

  const state = await getDeviceAuthState();
  const installationId = normalizeDeviceName(state?.installation_id);
  const current = await loadDeviceNamePreference();
  const next = reconcileDeviceNamePreference({
    current,
    serverName: remote.name,
    applicationName: getApplicationName(),
    modelName: getReadableDeviceModel() ?? remote.deviceModel,
    nativeDeviceName: getNativeDeviceName(),
    fallbackName: buildFallbackName(installationId),
    now: new Date().toISOString(),
  });

  if (
    current &&
    current.name === next.name &&
    current.customized === next.customized &&
    current.syncPending === next.syncPending
  ) {
    return;
  }
  await saveDeviceNamePreference(next);
}
