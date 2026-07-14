import { countPendingSyncOutboxEvents } from '@/src/database/repositories';
import type { SyncDispatchResult } from '@/src/features/mobile-sync/types';
import { enqueuePersistedSync } from '@/src/features/sync/background/sync-scheduler';

export async function enqueuePendingSyncOutbox(payload: {
  userId: number;
  storeId?: number | null;
  eventTypePrefix?: string | null;
  aggregateKeyPrefix?: string | null;
  scope: string;
  triggerSource: string;
  batchLimit?: number;
}): Promise<SyncDispatchResult> {
  const eventCount = await countPendingSyncOutboxEvents({
    userId: payload.userId,
    storeId: payload.storeId,
    eventTypePrefix: payload.eventTypePrefix,
    aggregateKeyPrefix: payload.aggregateKeyPrefix,
  });
  if (eventCount === 0) {
    return {
      batchCount: 0,
      eventCount: 0,
      processed: 0,
      duplicates: 0,
      temporaryErrors: 0,
      permanentErrors: 0,
    };
  }
  await enqueuePersistedSync({
    userId: payload.userId,
    storeId: payload.storeId ?? null,
    jobType: 'push',
    reason: payload.triggerSource || payload.scope,
  });
  return {
    batchCount: 0,
    eventCount,
    processed: 0,
    duplicates: 0,
    temporaryErrors: 0,
    permanentErrors: 0,
  };
}
