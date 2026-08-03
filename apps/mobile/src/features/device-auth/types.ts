import type { RemoteUserPermissionScope, RemoteMasterStore } from '@/src/features/bootstrap/types';

export type DeviceAuthStatus =
  | 'NOT_PROVISIONED'
  | 'ACTIVE'
  | 'REAUTH_REQUIRED'
  | 'REVOKED';

export type ProvisionedDeviceResponse = {
  deviceId: string;
  deviceRefreshToken: string;
  deviceVerifierKey: string;
  authorizationRevision: number;
  provisionedAt: string;
};

export type DeviceTokenResponse = {
  deviceAccessToken: string;
  deviceRefreshToken: string;
  expiresAt: string;
  authorizationRevision: number;
};

export type RegisterDevicePayload = {
  installationId: string;
  deviceName: string;
  platform: 'android' | 'ios';
  appVersion?: string;
  deviceModel?: string;
  registrationKey: string;
  storeIds: number[];
};

export type RemoteOfflineCredential = {
  algorithm: 'bcrypt-hmac-sha256';
  parameters: { cost: number; bcryptVersion: string };
  salt: string;
  verifier: string;
  version: number;
};

export type RemoteDeviceBootstrapUser = {
  id: number;
  username: string;
  normalizedUsername: string;
  email: string;
  name: string;
  codigoUsuarioVrMaster: number;
  active: boolean;
  mobileEnabled: boolean;
  credentialVersion: number;
  credentialUpdatedAt: string;
  permissions: RemoteUserPermissionScope[];
  stores: number[];
  offlineCredential: RemoteOfflineCredential;
};

export type RemoteDeviceBootstrap = {
  bootstrapVersion: number;
  authorizationRevision: number;
  cursor: string;
  syncedAt: string;
  replaceAll: boolean;
  device?: {
    name: string;
    deviceModel?: string | null;
  };
  users: RemoteDeviceBootstrapUser[];
  removedUserIds: number[];
  stores: RemoteMasterStore[];
};
