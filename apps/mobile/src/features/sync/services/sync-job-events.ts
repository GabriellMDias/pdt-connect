type SyncJobListener = () => void;

const listeners = new Set<SyncJobListener>();

export function notifySyncJobChanged(): void {
  for (const listener of listeners) listener();
}

export function subscribeToSyncJobChanges(listener: SyncJobListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
