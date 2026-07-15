export type ConnectivityStatus = 'online' | 'offline' | 'unknown';
export type AuthStatus = 'bootstrapping' | 'authenticated' | 'unauthenticated';
export type SessionMode = 'online' | 'offline';

export type BasicPermission = {
  code: string;
};

export type LoginResponse = {
  accessToken: string;
};

export type AccountMeResponse = {
  id: number;
  name: string;
  email: string;
  activeStatus: boolean;
  mobileEnabled: boolean;
  notifyCostCenterType: boolean;
  createdAt: string;
  codigoUsuarioVrMaster?: number | null;
};

export type LocalAuthUser = {
  id: number;
  name: string;
  email: string | null;
  login: string;
  loginNormalized: string;
  active: boolean;
  mobileEnabled: boolean;
  credentialVersion: string | null;
  credentialAlgorithm: string | null;
  credentialParameters: string | null;
  credentialSalt: string | null;
  credentialVerifier: string | null;
  credentialUpdatedAt: string | null;
  deletedAt: string | null;
  permissions: BasicPermission[];
  updatedAt: string;
  syncedAt: string;
  lastLoginAt: string | null;
};

export type LocalAuthSession = {
  userId: number;
  token: string | null;
  tokenExpiresAt: string | null;
  mode: SessionMode;
  lastLoginAt: string;
  createdAt: string;
  updatedAt: string;
};

export type LocalSessionWithUser = {
  session: LocalAuthSession;
  user: LocalAuthUser;
};

export type UsersSyncState = {
  usersSynced: boolean;
  usersSyncVersion: number;
  usersLastSyncedAt: string | null;
};

export type JwtAccessToken = {
  exp?: number;
};
