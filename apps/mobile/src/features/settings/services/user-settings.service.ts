import {
  deleteUserPreference,
  getAppMeta,
  getUserPreferenceRow,
  setAppMeta,
  upsertUserPreference,
} from '@/src/database/repositories';
import type { LocalMasterStore } from '@/src/features/bootstrap/types';
import type { AppThemeMode } from '@/src/theme/colors';

const userPreferenceKeys = {
  currentStoreId: 'current_store_id',
  autoTransmitEnabled: 'auto_transmit_enabled',
  legacyRuptureAutoTransmit: 'rupture_auto_transmit',
  appTheme: 'app_theme',
  quantityAutoDecimalShift: 'quantity.autoDecimalShift',
} as const;

const devicePreferenceKeys = {
  appTheme: 'ui.app_theme',
} as const;

export type UserScopedSettings = {
  currentStoreId: number | null;
  autoTransmitEnabled: boolean;
  appTheme: AppThemeMode;
  quantityAutoDecimalShift: boolean;
};

function parsePositiveInt(value: string | null | undefined): number | null {
  const parsed = Number(value ?? 0);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseBoolean(value: string | null | undefined, fallback = false): boolean {
  if (value == null) return fallback;
  return value === '1' || value.toLowerCase() === 'true';
}

function parseAppTheme(
  value: string | null | undefined,
  fallback: AppThemeMode = 'dark',
): AppThemeMode {
  if (value === 'light' || value === 'dark') return value;
  return fallback;
}

export async function loadUserScopedSettings(
  userId: number,
  availableStores?: readonly Pick<LocalMasterStore, 'id'>[],
  fallbackTheme: AppThemeMode = 'dark',
): Promise<UserScopedSettings> {
  const [
    currentStoreRow,
    autoTransmitRow,
    legacyAutoTransmitRow,
    appThemeRow,
    quantityAutoDecimalShiftRow,
  ] = await Promise.all([
    getUserPreferenceRow(userId, userPreferenceKeys.currentStoreId),
    getUserPreferenceRow(userId, userPreferenceKeys.autoTransmitEnabled),
    getUserPreferenceRow(userId, userPreferenceKeys.legacyRuptureAutoTransmit),
    getUserPreferenceRow(userId, userPreferenceKeys.appTheme),
    getUserPreferenceRow(userId, userPreferenceKeys.quantityAutoDecimalShift),
  ]);

  const storedStoreId = parsePositiveInt(currentStoreRow?.preference_value);
  const currentStoreId =
    storedStoreId != null &&
    (!availableStores || availableStores.some((store) => store.id === storedStoreId))
      ? storedStoreId
      : null;

  return {
    currentStoreId,
    autoTransmitEnabled: parseBoolean(
      (autoTransmitRow ?? legacyAutoTransmitRow)?.preference_value,
      false,
    ),
    appTheme: parseAppTheme(appThemeRow?.preference_value, fallbackTheme),
    quantityAutoDecimalShift: parseBoolean(
      quantityAutoDecimalShiftRow?.preference_value,
      false,
    ),
  };
}

export async function setCurrentStoreForUser(
  userId: number,
  storeId: number | null,
): Promise<void> {
  if (storeId == null) {
    await deleteUserPreference(userId, userPreferenceKeys.currentStoreId);
    return;
  }

  const now = new Date().toISOString();
  await upsertUserPreference({
    userId,
    preferenceKey: userPreferenceKeys.currentStoreId,
    preferenceValue: String(storeId),
    createdAt: now,
    updatedAt: now,
  });
}

export async function getCurrentStoreForUser(userId: number): Promise<number | null> {
  const row = await getUserPreferenceRow(userId, userPreferenceKeys.currentStoreId);
  return parsePositiveInt(row?.preference_value);
}

export async function setAutoTransmitEnabledForUser(
  userId: number,
  enabled: boolean,
): Promise<void> {
  const now = new Date().toISOString();
  await upsertUserPreference({
    userId,
    preferenceKey: userPreferenceKeys.autoTransmitEnabled,
    preferenceValue: enabled ? '1' : '0',
    createdAt: now,
    updatedAt: now,
  });
  await deleteUserPreference(userId, userPreferenceKeys.legacyRuptureAutoTransmit);
}

export async function getAutoTransmitEnabledForUser(userId: number): Promise<boolean> {
  const [row, legacyRow] = await Promise.all([
    getUserPreferenceRow(userId, userPreferenceKeys.autoTransmitEnabled),
    getUserPreferenceRow(userId, userPreferenceKeys.legacyRuptureAutoTransmit),
  ]);
  return parseBoolean((row ?? legacyRow)?.preference_value, false);
}

export async function setAppThemeForUser(userId: number, theme: AppThemeMode): Promise<void> {
  const now = new Date().toISOString();
  await upsertUserPreference({
    userId,
    preferenceKey: userPreferenceKeys.appTheme,
    preferenceValue: theme,
    createdAt: now,
    updatedAt: now,
  });
}

export async function getAppThemeForUser(userId: number): Promise<AppThemeMode> {
  const row = await getUserPreferenceRow(userId, userPreferenceKeys.appTheme);
  return parseAppTheme(row?.preference_value);
}

export async function getDeviceAppTheme(): Promise<AppThemeMode> {
  const row = await getAppMeta(devicePreferenceKeys.appTheme);
  return parseAppTheme(row?.value);
}

export async function setDeviceAppTheme(theme: AppThemeMode): Promise<void> {
  await setAppMeta(devicePreferenceKeys.appTheme, theme, new Date().toISOString());
}

export async function setQuantityAutoDecimalShiftForUser(
  userId: number,
  enabled: boolean,
): Promise<void> {
  const now = new Date().toISOString();
  await upsertUserPreference({
    userId,
    preferenceKey: userPreferenceKeys.quantityAutoDecimalShift,
    preferenceValue: enabled ? '1' : '0',
    createdAt: now,
    updatedAt: now,
  });
}

export async function getQuantityAutoDecimalShiftForUser(
  userId: number,
): Promise<boolean> {
  const row = await getUserPreferenceRow(
    userId,
    userPreferenceKeys.quantityAutoDecimalShift,
  );
  return parseBoolean(row?.preference_value, false);
}
