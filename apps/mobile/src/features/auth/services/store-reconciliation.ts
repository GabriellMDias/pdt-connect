import type { LocalMasterStore } from '@/src/features/bootstrap/types';

export type CurrentStoreResolutionSource =
  | 'preferred_before_sync'
  | 'persisted_for_user'
  | 'device_scope'
  | 'only_available'
  | 'project_fallback'
  | 'none';

export type CurrentStoreResolution = {
  currentStoreId: number | null;
  currentStore: LocalMasterStore | null;
  source: CurrentStoreResolutionSource;
  preferredStoreRejected: boolean;
};

export function resolveCurrentStore(input: {
  preferredStoreId?: number | null;
  persistedStoreId: number | null;
  deviceStoreId?: number | null;
  availableStores: readonly LocalMasterStore[];
}): CurrentStoreResolution {
  const validStores = input.availableStores.filter(
    (store) => store.id > 0 && store.activeStatus,
  );
  const findValidStore = (storeId: number | null | undefined) =>
    storeId == null
      ? null
      : validStores.find((store) => store.id === storeId) ?? null;

  const preferredStore = findValidStore(input.preferredStoreId);
  if (preferredStore) {
    return {
      currentStoreId: preferredStore.id,
      currentStore: preferredStore,
      source: 'preferred_before_sync',
      preferredStoreRejected: false,
    };
  }

  const persistedStore = findValidStore(input.persistedStoreId);
  if (persistedStore) {
    return {
      currentStoreId: persistedStore.id,
      currentStore: persistedStore,
      source: 'persisted_for_user',
      preferredStoreRejected: input.preferredStoreId != null,
    };
  }

  const deviceStore = findValidStore(input.deviceStoreId);
  if (deviceStore) {
    return {
      currentStoreId: deviceStore.id,
      currentStore: deviceStore,
      source: 'device_scope',
      preferredStoreRejected: input.preferredStoreId != null,
    };
  }

  const fallbackStore = validStores.length === 1 ? validStores[0] : validStores[0] ?? null;
  return {
    currentStoreId: fallbackStore?.id ?? null,
    currentStore: fallbackStore,
    source: fallbackStore
      ? validStores.length === 1
        ? 'only_available'
        : 'project_fallback'
      : 'none',
    preferredStoreRejected: input.preferredStoreId != null,
  };
}

export function reconcileCurrentStoreId(
  persistedStoreId: number | null,
  availableStores: readonly LocalMasterStore[],
  preferredStoreId?: number | null,
): number | null {
  return resolveCurrentStore({
    preferredStoreId,
    persistedStoreId,
    availableStores,
  }).currentStoreId;
}
