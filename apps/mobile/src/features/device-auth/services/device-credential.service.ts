import { AxiosError, type AxiosRequestConfig } from 'axios';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import {
  clearDeviceSecrets,
  clearDeviceRegistrationKey,
  getDeviceRefreshToken,
  getDeviceVerifierKey,
  getOrCreateDeviceRegistrationKey,
  rotateDeviceRefreshToken,
  saveDeviceSecrets,
} from '@/src/core/security/secure-auth-vault';
import {
  ensureDeviceAuthState,
  getDeviceAuthState,
  recordLocalAuthAudit,
  saveProvisionedDeviceState,
  updateDeviceAuthStatus,
} from '@/src/database/repositories';
import { ensureSyncDeviceId } from '@/src/features/mobile-sync/services/mobile-sync-service';
import { api } from '@/src/services/api';
import {
  registerDevice,
  requestWithDeviceToken,
  rotateDeviceToken,
} from '@/src/features/device-auth/api/device-auth-api';
import { prepareDeviceRegistrationMetadata } from '@/src/features/device-auth/services/device-metadata.service';

let accessToken: string | null = null;
let accessTokenExpiresAt = 0;
let refreshPromise: Promise<string> | null = null;
let registrationPromise: Promise<void> | null = null;

export class DeviceReauthorizationRequiredError extends Error {
  constructor(message = 'Este dispositivo precisa ser autorizado novamente com internet.') {
    super(message);
    this.name = 'DeviceReauthorizationRequiredError';
  }
}

export class DeviceBlockedError extends DeviceReauthorizationRequiredError {
  constructor(message = 'Este dispositivo foi bloqueado. Solicite a liberação administrativa.') {
    super(message);
    this.name = 'DeviceBlockedError';
  }
}

function getApiErrorCode(error: unknown): string | null {
  if (!(error instanceof AxiosError) || !error.response?.data) return null;
  const data = error.response.data as { code?: unknown };
  return typeof data.code === 'string' ? data.code : null;
}

function isAdministrativeBlockCode(code: string | null): boolean {
  return [
    'device_blocked',
    'device_revoked',
    'device_refresh_reused',
    'device_registration_key_mismatch',
  ].includes(code ?? '');
}

export async function initializeDeviceIdentity() {
  const installationId = await ensureSyncDeviceId();
  const state = await ensureDeviceAuthState(installationId);
  if (state.status === 'ACTIVE' && !(await getDeviceRefreshToken())) {
    await updateDeviceAuthStatus('REAUTH_REQUIRED');
    await recordLocalAuthAudit({
      eventType: 'device_reauthorization_required',
      details: { reason: 'missing_secure_refresh_token' },
    });
    return { ...state, status: 'REAUTH_REQUIRED' as const };
  }
  return state;
}

async function registerCurrentInstallation(
  storeIds: number[] = [],
  signal?: AxiosRequestConfig['signal'],
): Promise<void> {
  if (registrationPromise) return registrationPromise;
  registrationPromise = (async () => {
    const installationId = await ensureSyncDeviceId();
    const state = await getDeviceAuthState();
    const metadata = await prepareDeviceRegistrationMetadata({
      installationId,
      existingDeviceId: state?.device_id,
    });
    const registrationKey = await getOrCreateDeviceRegistrationKey();
    try {
      const response = await registerDevice(
        {
          installationId,
          deviceName: metadata.deviceName,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          appVersion: Application.nativeApplicationVersion ?? undefined,
          deviceModel: metadata.deviceModel,
          registrationKey,
          storeIds: Array.from(new Set(storeIds.filter((storeId) => storeId > 0))),
        },
        signal,
      );
      await saveDeviceSecrets({
        refreshToken: response.deviceRefreshToken,
        verifierKey: response.deviceVerifierKey,
      });
      await saveProvisionedDeviceState({
        deviceId: response.deviceId,
        installationId,
        provisionedAt: response.provisionedAt,
        authorizationRevision: response.authorizationRevision,
      });
      accessToken = null;
      accessTokenExpiresAt = 0;
      await recordLocalAuthAudit({
        eventType: 'device_automatically_registered',
        details: { storeIds },
      });
    } catch (error) {
      const code = getApiErrorCode(error);
      if (isAdministrativeBlockCode(code)) {
        await updateDeviceAuthStatus('REVOKED');
        await recordLocalAuthAudit({
          eventType: 'device_registration_blocked',
          details: { reason: code },
        });
        throw new DeviceBlockedError(
          code === 'device_revoked'
            ? 'Este dispositivo foi revogado. Solicite a liberação administrativa.'
            : undefined,
        );
      }
      throw error;
    }
  })();
  try {
    await registrationPromise;
  } finally {
    registrationPromise = null;
  }
}

export async function ensureDeviceCredentialForSync(
  storeIds: number[] = [],
  signal?: AxiosRequestConfig['signal'],
): Promise<void> {
  const state = await initializeDeviceIdentity();
  if (state.status === 'REVOKED') {
    // Revalida a mesma installationId e o mesmo binding no servidor. Enquanto
    // ela continuar revogada/bloqueada, /register recusa a emissao. Depois de
    // uma liberacao administrativa explicita, a credencial pode ser reemitida
    // sem criar outra identidade nem apagar a outbox.
    await registerCurrentInstallation(storeIds, signal);
    return;
  }
  if (await hasUsableDeviceCredential()) return;
  await registerCurrentInstallation(storeIds, signal);
}

export async function hasUsableDeviceCredential(): Promise<boolean> {
  const [state, refreshToken, verifierKey] = await Promise.all([
    getDeviceAuthState(),
    getDeviceRefreshToken(),
    getDeviceVerifierKey(),
  ]);
  return Boolean(state?.status === 'ACTIVE' && refreshToken && verifierKey);
}

export async function getDeviceVerifierSecret(): Promise<string> {
  const key = await getDeviceVerifierKey();
  if (!key) throw new DeviceReauthorizationRequiredError();
  return key;
}

export async function getDeviceAccessToken(
  signal?: AxiosRequestConfig['signal'],
): Promise<string> {
  if (accessToken && accessTokenExpiresAt - Date.now() > 60_000) return accessToken;
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const state = await getDeviceAuthState();
    const refreshToken = await getDeviceRefreshToken();
    if (state?.status === 'REVOKED') {
      throw new DeviceBlockedError();
    }
    if (state?.status !== 'ACTIVE' || !refreshToken) {
      await registerCurrentInstallation([], signal);
    }

    try {
      const currentRefreshToken = await getDeviceRefreshToken();
      if (!currentRefreshToken) throw new DeviceReauthorizationRequiredError();
      const response = await rotateDeviceToken(currentRefreshToken, signal);
      await rotateDeviceRefreshToken(response.deviceRefreshToken);
      accessToken = response.deviceAccessToken;
      accessTokenExpiresAt = new Date(response.expiresAt).getTime();
      return response.deviceAccessToken;
    } catch (error) {
      if (error instanceof AxiosError && error.response?.status === 401) {
        const code = getApiErrorCode(error);
        accessToken = null;
        accessTokenExpiresAt = 0;
        if (
          ['device_refresh_expired', 'device_refresh_invalid'].includes(code ?? '')
        ) {
          await registerCurrentInstallation([], signal);
          const replacement = await getDeviceRefreshToken();
          if (!replacement) throw new DeviceReauthorizationRequiredError();
          const response = await rotateDeviceToken(replacement, signal);
          await rotateDeviceRefreshToken(response.deviceRefreshToken);
          accessToken = response.deviceAccessToken;
          accessTokenExpiresAt = new Date(response.expiresAt).getTime();
          return response.deviceAccessToken;
        }
        if (isAdministrativeBlockCode(code)) {
          await updateDeviceAuthStatus('REVOKED');
          await recordLocalAuthAudit({
            eventType: 'device_reauthorization_blocked',
            details: { reason: code },
          });
          throw new DeviceBlockedError(
            code === 'device_revoked'
              ? 'Este dispositivo foi revogado. Solicite a liberação administrativa.'
              : undefined,
          );
        }
        await updateDeviceAuthStatus('REAUTH_REQUIRED');
        await recordLocalAuthAudit({
          eventType: 'device_reauthorization_required',
          details: { reason: 'refresh_rejected' },
        });
        throw new DeviceReauthorizationRequiredError();
      }
      throw error;
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function deviceRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const token = await getDeviceAccessToken(config.signal);
  try {
    return await requestWithDeviceToken<T>(token, config);
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 401) {
      accessToken = null;
      accessTokenExpiresAt = 0;
      return requestWithDeviceToken<T>(await getDeviceAccessToken(config.signal), config);
    }
    throw error;
  }
}

export async function unlinkDeviceLocally(): Promise<void> {
  accessToken = null;
  accessTokenExpiresAt = 0;
  await clearDeviceSecrets();
  await clearDeviceRegistrationKey();
  await updateDeviceAuthStatus('REVOKED');
}

export async function revokeAndUnlinkCurrentDevice(): Promise<void> {
  const state = await getDeviceAuthState();
  if (!state?.device_id) {
    await unlinkDeviceLocally();
    return;
  }
  await api.post(`/mobile/devices/${state.device_id}/revoke`);
  await unlinkDeviceLocally();
}
