export type LocalAuthorizationChange = {
  userId: number;
  preferredStoreId: number | null;
  reason: 'device_bootstrap_committed' | 'sync_finalized';
};

type SyncDomainListener = (change: LocalAuthorizationChange) => void;

const authorizationListeners = new Set<SyncDomainListener>();

export function notifyLocalAuthorizationChanged(change: LocalAuthorizationChange): void {
  for (const listener of authorizationListeners) listener(change);
}

export function subscribeToLocalAuthorizationChanges(
  listener: SyncDomainListener,
): () => void {
  authorizationListeners.add(listener);
  return () => authorizationListeners.delete(listener);
}
