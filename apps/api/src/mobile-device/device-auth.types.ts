export const DEVICE_SYNC_SCOPES = [
  "mobile:sync",
  "mobile:bootstrap",
  "mobile:upload",
] as const;

export type DeviceSyncScope = (typeof DEVICE_SYNC_SCOPES)[number];

export type DeviceAccessTokenPayload = {
  typ: "device";
  sub: string;
  deviceId: string;
  installationId: string;
  tokenVersion: number;
  scopes: DeviceSyncScope[];
};

export type DeviceSyncPrincipal = {
  type: "device";
  deviceId: string;
  installationId: string;
  tokenVersion: number;
  authorizationRevision: number;
  scopes: DeviceSyncScope[];
  storeIds: number[];
};
