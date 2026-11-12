import { deviceRequest } from '@/src/features/device-auth/services/device-credential.service';
import type {
  MobileSyncCatalogDomain,
  RemoteMobileSyncCatalogResponse,
  RemoteMobileSyncEventEnvelope,
  RemoteMobileSyncPushResponse,
} from '@/src/features/mobile-sync/types';
import { limitTransmissionRequestBatch } from '@/src/features/transmission/engine/transmission-policy';
import type { StockWriteOffRoutine } from '@/src/features/shared/stock-write-off/constants';

export async function pushMobileSyncEvents(payload: {
  events: RemoteMobileSyncEventEnvelope[];
  signal?: AbortSignal;
}): Promise<RemoteMobileSyncPushResponse> {
  return deviceRequest<RemoteMobileSyncPushResponse>({
    method: 'POST',
    url: '/mobile/sync/outbox',
    data: { events: limitTransmissionRequestBatch(payload.events) },
    signal: payload.signal,
  });
}

export async function pullMobileSyncCatalog(payload: {
  domain: MobileSyncCatalogDomain;
  storeId: number;
  productRevision?: string | null;
  signal?: AbortSignal;
}): Promise<RemoteMobileSyncCatalogResponse> {
  return deviceRequest<RemoteMobileSyncCatalogResponse>({
    method: 'POST',
    url: '/mobile/sync/catalog/pull',
    data: { domain: payload.domain, storeId: payload.storeId, productRevision: payload.productRevision },
    signal: payload.signal,
  });
}

export function pullWriteOffBalance(routine: StockWriteOffRoutine, data: {
  actorUserId: number;
  storeId: number;
  productId: number;
  reasonId: number;
  movementDate: string;
}, signal: AbortSignal): Promise<{ quantity: number }> {
  return deviceRequest({
    method: 'POST',
    url: `/mobile/sync/${routine}/balance`,
    data,
    signal,
  });
}
