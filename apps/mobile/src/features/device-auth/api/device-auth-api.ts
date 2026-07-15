import axios, { type AxiosRequestConfig } from 'axios';
import { ENV } from '@/src/config/env';
import type {
  DeviceTokenResponse,
  ProvisionedDeviceResponse,
  RegisterDevicePayload,
  RemoteDeviceBootstrap,
} from '@/src/features/device-auth/types';

const publicDeviceApi = axios.create({
  baseURL: ENV.API_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

export async function rotateDeviceToken(
  deviceRefreshToken: string,
  signal?: AxiosRequestConfig['signal'],
): Promise<DeviceTokenResponse> {
  const response = await publicDeviceApi.post<DeviceTokenResponse>(
    '/mobile/devices/token',
    { deviceRefreshToken },
    { signal },
  );
  return response.data;
}

export async function registerDevice(
  payload: RegisterDevicePayload,
  signal?: AxiosRequestConfig['signal'],
): Promise<ProvisionedDeviceResponse> {
  const response = await publicDeviceApi.post<ProvisionedDeviceResponse>(
    '/mobile/devices/register',
    payload,
    { signal },
  );
  return response.data;
}

export async function requestWithDeviceToken<T>(
  token: string,
  config: AxiosRequestConfig,
): Promise<T> {
  const response = await publicDeviceApi.request<T>({
    ...config,
    headers: {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    },
  });
  return response.data;
}

export async function fetchDeviceBootstrapWithToken(
  token: string,
  cursor?: string | null,
): Promise<RemoteDeviceBootstrap> {
  return requestWithDeviceToken<RemoteDeviceBootstrap>(token, {
    method: 'GET',
    url: '/mobile/sync/bootstrap',
    params: cursor ? { cursor } : undefined,
  });
}
