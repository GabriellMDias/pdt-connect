import { USER_SYNC_VERSION } from '@/src/features/auth/constants';
import { fetchUsersSyncPayload } from '@/src/features/auth/api/sync-api';
import {
  markUsersSynced,
  upsertUsersFromSync,
} from '@/src/features/auth/data/auth-db';
import type { RemoteSyncUser } from '@/src/features/auth/types';

function normalizeRemoteUser(remoteUser: RemoteSyncUser): RemoteSyncUser {
  const permissions = Array.isArray(remoteUser.permissions)
    ? remoteUser.permissions
        .map((permission) => ({ code: String(permission.code ?? '').trim() }))
        .filter((permission) => permission.code.length > 0)
    : [];

  return {
    ...remoteUser,
    login: String(remoteUser.login ?? '').trim(),
    email: String(remoteUser.email ?? '').trim(),
    passwordHash: String(remoteUser.passwordHash ?? '').trim(),
    updatedAt: String(remoteUser.updatedAt ?? '').trim(),
    permissions,
  };
}

export async function syncOfflineUsers(): Promise<{
  usersCount: number;
  syncVersion: number;
  syncedAt: string;
}> {
  const payload = await fetchUsersSyncPayload();
  const remoteUsers = Array.isArray(payload.users)
    ? payload.users.map(normalizeRemoteUser)
    : [];

  if (remoteUsers.some((user) => !user.passwordHash)) {
    throw new Error('A API nao retornou hash de senha para todos os usuarios.');
  }

  const syncedAt = payload.syncedAt || new Date().toISOString();
  const syncVersion =
    Number(payload.syncVersion ?? USER_SYNC_VERSION) || USER_SYNC_VERSION;

  await upsertUsersFromSync(remoteUsers, syncedAt);
  await markUsersSynced(syncVersion, syncedAt);

  return {
    usersCount: remoteUsers.length,
    syncVersion,
    syncedAt,
  };
}
