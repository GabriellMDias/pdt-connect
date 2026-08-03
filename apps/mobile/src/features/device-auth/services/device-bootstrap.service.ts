import {
  applyDeviceBootstrapTransactionally,
  clearAuthSession,
  getAuthSessionRow,
  getAuthUserRowById,
  getDeviceAuthState,
  recordLocalAuthAudit,
} from '@/src/database/repositories';
import { clearToken } from '@/src/core/security/token-vault';
import { clearStoredUserAccessToken } from '@/src/core/security/secure-auth-vault';
import type { RemoteDeviceBootstrap } from '@/src/features/device-auth/types';
import {
  deviceRequest,
  getDeviceVerifierSecret,
} from '@/src/features/device-auth/services/device-credential.service';
import { reconcileDeviceNameFromBootstrap } from '@/src/features/device-auth/services/device-metadata.service';
import { syncPendingDeviceNameBestEffort } from '@/src/features/device-auth/services/device-name-sync.service';
import { throwIfSyncSignalAborted } from '@/src/features/sync/engine/sync-cancellation';

export type DeviceBootstrapCounts = {
  users: number;
  stores: number;
  permissions: number;
};

export async function syncDeviceBootstrap(
  signal?: AbortSignal,
  progress?: {
    onManifest?: (counts: DeviceBootstrapCounts) => void | Promise<void>;
    onCommitted?: (counts: DeviceBootstrapCounts) => void | Promise<void>;
  },
): Promise<{
  usersCount: number;
  storesCount: number;
  permissionsCount: number;
  syncVersion: number;
  syncedAt: string;
  sessionRevoked: boolean;
}> {
  const state = await getDeviceAuthState();
  const payload = await deviceRequest<RemoteDeviceBootstrap>({
    method: 'GET',
    url: '/mobile/sync/bootstrap',
    params: state?.last_bootstrap_cursor
      ? { cursor: state.last_bootstrap_cursor }
      : undefined,
    signal,
  });
  const counts: DeviceBootstrapCounts = {
    users: payload.users.length,
    stores: payload.stores.length,
    permissions: payload.users.reduce(
      (total, user) => total + user.permissions.length,
      0,
    ),
  };
  await progress?.onManifest?.(counts);

  throwIfSyncSignalAborted(signal);
  const verifierKey = await getDeviceVerifierSecret();
  throwIfSyncSignalAborted(signal);
  await applyDeviceBootstrapTransactionally(payload, verifierKey);
  await progress?.onCommitted?.(counts);
  throwIfSyncSignalAborted(signal);

  try {
    await reconcileDeviceNameFromBootstrap(payload.device);
  } catch {
    // Metadados de identificação não fazem parte do bootstrap crítico.
  }
  void syncPendingDeviceNameBestEffort(signal);

  let sessionRevoked = false;
  const session = await getAuthSessionRow();
  if (session) {
    const user = await getAuthUserRowById(session.user_id);
    if (!user || user.active !== 1 || user.mobile_enabled !== 1 || user.deleted_at) {
      await clearAuthSession();
      await clearStoredUserAccessToken();
      clearToken();
      sessionRevoked = true;
      await recordLocalAuthAudit({
        eventType: 'current_user_access_revoked',
        userId: session.user_id,
      });
    }
  }

  return {
    usersCount: payload.users.length,
    storesCount: counts.stores,
    permissionsCount: counts.permissions,
    syncVersion: payload.bootstrapVersion,
    syncedAt: payload.syncedAt,
    sessionRevoked,
  };
}
