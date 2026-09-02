import type { SyncDispatchResult } from '@/src/features/mobile-sync/types';
import { enqueuePersistedTransmission } from '@/src/features/transmission/background/transmission-scheduler';
import { resolveTransmissionRoutine } from '@/src/features/transmission/engine/transmission-routines';
import { logTransmissionEvent } from '@/src/features/transmission/services/transmission-telemetry';

type EnqueuePendingSyncOutboxInput = {
  userId: number;
  storeId?: number | null;
  eventTypePrefix?: string | null;
  aggregateKeyPrefix?: string | null;
  scope: string;
  triggerSource: string;
  batchLimit?: number;
};

export async function enqueuePendingSyncOutbox(
  payload: EnqueuePendingSyncOutboxInput,
): Promise<SyncDispatchResult> {
  if (!payload.storeId) {
    throw new Error('Selecione uma loja antes de transmitir os lançamentos.');
  }
  const prefix = payload.eventTypePrefix?.replace(/\.$/, '') ?? '';
  const routine = resolveTransmissionRoutine(prefix);
  if (!routine) {
    throw new Error(`A rotina ${payload.scope} ainda não possui adapter de transmissão.`);
  }
  const result = await enqueuePersistedTransmission({
    routineCode: routine.code,
    routineLabel: routine.label,
    eventTypePrefix: payload.eventTypePrefix ?? routine.eventTypePrefix,
    aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
    triggeredByUserId: payload.userId,
    storeId: payload.storeId,
    triggerSource: payload.triggerSource.includes('auto')
      ? 'auto_after_save'
      : 'user',
  });
  return {
    batchCount: 0,
    eventCount: result.job?.total_items ?? 0,
    processed: 0,
    duplicates: 0,
    temporaryErrors: 0,
    permanentErrors: 0,
  };
}

export function enqueueAutomaticPendingSyncOutbox(
  payload: Omit<EnqueuePendingSyncOutboxInput, 'triggerSource'>,
): void {
  void enqueuePendingSyncOutbox({
    ...payload,
    triggerSource: 'auto_after_create',
  }).catch((error) => {
    // O evento permanece na outbox e podera ser retomado pela proxima tentativa.
    logTransmissionEvent('warn', 'automatic_enqueue_failed', {
      requestedStoreId: payload.storeId ?? null,
      eventTypePrefix: payload.eventTypePrefix ?? null,
      aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
      scope: payload.scope,
    }, error);
  });
}
