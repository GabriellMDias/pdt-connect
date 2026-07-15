import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { encodeBase64 } from '@/src/features/auth/data/password-hash';

const keys = {
  deviceRefreshToken: 'pdt.device.refresh-token.v1',
  deviceVerifierKey: 'pdt.device.verifier-key.v1',
  deviceRegistrationKey: 'pdt.device.registration-key.v1',
  userAccessToken: 'pdt.user.access-token.v1',
} as const;

const memoryFallback = new Map<string, string>();

const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function read(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return memoryFallback.get(key) ?? null;
  return SecureStore.getItemAsync(key, secureOptions);
}

async function write(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryFallback.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, secureOptions);
}

async function remove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryFallback.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key, secureOptions);
}

export async function getDeviceRefreshToken(): Promise<string | null> {
  return read(keys.deviceRefreshToken);
}

export async function getDeviceVerifierKey(): Promise<string | null> {
  return read(keys.deviceVerifierKey);
}

export async function getOrCreateDeviceRegistrationKey(): Promise<string> {
  const existing = await read(keys.deviceRegistrationKey);
  if (existing) return existing;
  const generated = encodeBase64(await Crypto.getRandomBytesAsync(32));
  await write(keys.deviceRegistrationKey, generated);
  return generated;
}

export async function saveDeviceSecrets(payload: {
  refreshToken: string;
  verifierKey: string;
}): Promise<void> {
  await write(keys.deviceVerifierKey, payload.verifierKey);
  await write(keys.deviceRefreshToken, payload.refreshToken);
}

export async function rotateDeviceRefreshToken(refreshToken: string): Promise<void> {
  await write(keys.deviceRefreshToken, refreshToken);
}

export async function clearDeviceSecrets(): Promise<void> {
  await Promise.all([
    remove(keys.deviceRefreshToken),
    remove(keys.deviceVerifierKey),
  ]);
}

export async function clearDeviceRegistrationKey(): Promise<void> {
  await remove(keys.deviceRegistrationKey);
}

export async function getStoredUserAccessToken(): Promise<string | null> {
  return read(keys.userAccessToken);
}

export async function saveUserAccessToken(token: string): Promise<void> {
  await write(keys.userAccessToken, token);
}

export async function clearStoredUserAccessToken(): Promise<void> {
  await remove(keys.userAccessToken);
}
