export const MOBILE_DEVICE_NAME_MAX_LENGTH = 120;

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/u;

export type DeviceNamePreference = {
  name: string;
  customized: boolean;
  syncPending: boolean;
  updatedAt: string;
};

export type DeviceNameSyncResult =
  | "not_pending"
  | "synced"
  | "deferred";

export function normalizeDeviceName(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

export function getDeviceNameValidationError(
  value: string,
): string | null {
  const normalized = normalizeDeviceName(value);
  if (!normalized) {
    return "Informe o nome do dispositivo.";
  }
  if (normalized.length > MOBILE_DEVICE_NAME_MAX_LENGTH) {
    return `Use no máximo ${MOBILE_DEVICE_NAME_MAX_LENGTH} caracteres.`;
  }
  if (CONTROL_CHARACTERS.test(normalized)) {
    return "O nome contém caracteres não permitidos.";
  }
  return null;
}

export function isValidDeviceName(
  value: string | null | undefined,
): value is string {
  return (
    typeof value === "string" &&
    getDeviceNameValidationError(value) === null
  );
}

export function isLegacyGenericDeviceName(
  value: string | null | undefined,
  applicationName: string | null | undefined,
): boolean {
  const normalized = normalizeDeviceName(value).toLocaleLowerCase();
  if (!normalized) return false;

  const knownGenericNames = [applicationName, "PDT Connect"]
    .map((entry) => normalizeDeviceName(entry).toLocaleLowerCase())
    .filter(Boolean);
  return knownGenericNames.includes(normalized);
}

function firstValidName(
  ...values: (string | null | undefined)[]
): string {
  for (const value of values) {
    const normalized = normalizeDeviceName(value);
    if (isValidDeviceName(normalized)) return normalized;
  }
  throw new Error("Não foi possível determinar um nome válido para o dispositivo.");
}

export function buildInitialDeviceNamePreference(input: {
  modelName?: string | null;
  nativeDeviceName?: string | null;
  fallbackName: string;
  now: string;
}): DeviceNamePreference {
  return {
    name: firstValidName(
      input.modelName,
      input.nativeDeviceName,
      input.fallbackName,
    ),
    customized: false,
    syncPending: true,
    updatedAt: input.now,
  };
}

export function buildCustomizedDeviceNamePreference(
  name: string,
  now: string,
): DeviceNamePreference {
  const validationError = getDeviceNameValidationError(name);
  if (validationError) throw new Error(validationError);

  return {
    name: normalizeDeviceName(name),
    customized: true,
    syncPending: true,
    updatedAt: now,
  };
}

export function reconcileDeviceNamePreference(input: {
  current: DeviceNamePreference | null;
  serverName: string | null | undefined;
  applicationName: string | null | undefined;
  modelName?: string | null;
  nativeDeviceName?: string | null;
  fallbackName: string;
  now: string;
}): DeviceNamePreference {
  const serverName = normalizeDeviceName(input.serverName);
  const hasValidServerName = isValidDeviceName(serverName);
  const hasMeaningfulServerName =
    hasValidServerName &&
    !isLegacyGenericDeviceName(serverName, input.applicationName);

  if (input.current && isValidDeviceName(input.current.name)) {
    if (input.current.customized) {
      const syncPending =
        input.current.syncPending ||
        (hasValidServerName && input.current.name !== serverName);
      return syncPending === input.current.syncPending
        ? input.current
        : { ...input.current, syncPending, updatedAt: input.now };
    }

    if (hasMeaningfulServerName) {
      if (
        input.current.name === serverName &&
        !input.current.syncPending
      ) {
        return input.current;
      }
      return {
        name: serverName,
        customized: false,
        syncPending: false,
        updatedAt: input.now,
      };
    }

    const syncPending =
      input.current.syncPending ||
      (hasValidServerName && input.current.name !== serverName);
    return syncPending === input.current.syncPending
      ? input.current
      : { ...input.current, syncPending, updatedAt: input.now };
  }

  if (hasMeaningfulServerName) {
    return {
      name: serverName,
      customized: false,
      syncPending: false,
      updatedAt: input.now,
    };
  }

  const initial = buildInitialDeviceNamePreference({
    modelName: input.modelName,
    nativeDeviceName: input.nativeDeviceName,
    fallbackName: input.fallbackName,
    now: input.now,
  });
  return {
    ...initial,
    syncPending: !hasValidServerName || initial.name !== serverName,
  };
}

export function buildDeviceRegistrationMetadata(input: {
  preference: DeviceNamePreference | null;
  modelName?: string | null;
  nativeDeviceName?: string | null;
  fallbackName: string;
}): {
  deviceName: string;
  deviceModel?: string;
} {
  const modelName = normalizeDeviceName(input.modelName);
  return {
    deviceName:
      input.preference?.name ??
      firstValidName(
        modelName,
        input.nativeDeviceName,
        input.fallbackName,
      ),
    deviceModel: isValidDeviceName(modelName) ? modelName : undefined,
  };
}

export async function synchronizePendingDeviceName(input: {
  load: () => Promise<DeviceNamePreference | null>;
  save: (preference: DeviceNamePreference) => Promise<void>;
  updateRemote: (name: string) => Promise<{ name: string }>;
  now: () => string;
}): Promise<DeviceNameSyncResult> {
  try {
    const pending = await input.load();
    if (!pending?.syncPending) return "not_pending";

    const response = await input.updateRemote(pending.name);
    const remoteName = normalizeDeviceName(response.name);
    if (!isValidDeviceName(remoteName) || remoteName !== pending.name) {
      return "deferred";
    }

    const current = await input.load();
    if (!current || current.name !== pending.name) {
      return "deferred";
    }
    if (current.syncPending) {
      await input.save({
        ...current,
        syncPending: false,
        updatedAt: input.now(),
      });
    }
    return "synced";
  } catch {
    return "deferred";
  }
}
