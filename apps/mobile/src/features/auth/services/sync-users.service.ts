import {
  syncDeviceBootstrap,
  type DeviceBootstrapCounts,
} from '@/src/features/device-auth/services/device-bootstrap.service';

export async function syncOfflineUsers(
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
  const result = await syncDeviceBootstrap(signal, progress);
  return {
    usersCount: result.usersCount,
    storesCount: result.storesCount,
    permissionsCount: result.permissionsCount,
    syncVersion: result.syncVersion,
    syncedAt: result.syncedAt,
    sessionRevoked: result.sessionRevoked,
  };
}
