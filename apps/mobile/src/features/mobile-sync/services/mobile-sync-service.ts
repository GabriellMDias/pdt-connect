import { AxiosError } from 'axios';
import * as Crypto from 'expo-crypto';
import { ENV } from '@/src/config/env';
import {
  claimSyncOutboxBatch,
  countPendingSyncOutboxEvents,
  countPermanentSyncOutboxFailures,
  finishSyncRun,
  getAppMeta,
  insertSyncRun,
  markSyncOutboxEventFailure,
  markSyncOutboxEventSuccess,
  recoverAbandonedSyncOutboxEvents,
  setAppMeta,
} from '@/src/database/repositories';
import type { SyncOutboxEventRow } from '@/src/database/types';
import { pushMobileSyncEvents } from '@/src/features/mobile-sync/api/mobile-sync-api';
import type { RemoteMobileSyncEventEnvelope, SyncDispatchResult } from '@/src/features/mobile-sync/types';
import {
  computeSyncBackoffMs,
  normalizeSyncExecutionError,
  SyncExecutionError,
  SYNC_JOB_MAX_ATTEMPTS,
  SYNC_OUTBOX_LEASE_MS,
} from '@/src/features/sync/engine/sync-policy';

const SYNC_DEVICE_ID_META_KEY = 'sync.device_id';

type TransportFailureClassification = {
  failureClass: 'temporary' | 'permanent';
  httpStatus: number | null;
  errorCode: string;
  errorMessage: string;
};

export async function ensureSyncDeviceId(): Promise<string> {
  const existing = await getAppMeta(SYNC_DEVICE_ID_META_KEY);
  const currentValue = existing?.value?.trim();

  if (currentValue) {
    return currentValue;
  }

  const nextValue = Crypto.randomUUID();
  await setAppMeta(SYNC_DEVICE_ID_META_KEY, nextValue, new Date().toISOString());
  return nextValue;
}

export async function buildSyncPayloadHash(value: unknown): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    stableStringify(value),
    { encoding: Crypto.CryptoEncoding.HEX },
  );
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left.localeCompare(right),
  );

  return `{${entries
    .map(([key, nestedValue]) => `${JSON.stringify(key)}:${stableStringify(nestedValue)}`)
    .join(',')}}`;
}

function mapOutboxEventToEnvelope(event: SyncOutboxEventRow): RemoteMobileSyncEventEnvelope {
  const payload = JSON.parse(event.payload_json) as Record<string, unknown>;

  return {
    eventId: event.event_id,
    eventType: event.event_type,
    aggregateType: event.aggregate_type,
    aggregateKey: event.aggregate_key,
    storeId: event.store_id,
    deviceId: event.device_id,
    schemaVersion: event.schema_version,
    payload,
  };
}

function computeNextAttemptAt(attemptCount: number): string {
  return new Date(Date.now() + computeSyncBackoffMs(attemptCount)).toISOString();
}

function extractApiErrorMessage(data: unknown): string | null {
  if (typeof data === 'string') {
    return data.trim() || null;
  }

  if (!data || typeof data !== 'object') {
    return null;
  }

  const candidate = data as {
    message?: unknown;
    error?: unknown;
    details?: unknown;
  };

  if (typeof candidate.message === 'string') {
    return candidate.message.trim() || null;
  }

  if (Array.isArray(candidate.message)) {
    const parts = candidate.message
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .map((value) => value.trim());

    if (parts.length > 0) {
      return parts.join(' | ');
    }
  }

  if (typeof candidate.details === 'string' && candidate.details.trim().length > 0) {
    return candidate.details.trim();
  }

  if (typeof candidate.error === 'string' && candidate.error.trim().length > 0) {
    return candidate.error.trim();
  }

  return null;
}

function logDevSyncRejection(payload: {
  scope: string;
  storeId?: number | null;
  eventTypePrefix?: string | null;
  aggregateKeyPrefix?: string | null;
  claimedEvents: SyncOutboxEventRow[];
  error: AxiosError;
}): void {
  if (ENV.IS_PRODUCTION) {
    return;
  }

  console.error(
    '[mobile-sync] API rejected sync batch',
    JSON.stringify(
      {
        scope: payload.scope,
        storeId: payload.storeId ?? null,
        eventTypePrefix: payload.eventTypePrefix ?? null,
        aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
        httpStatus: payload.error.response?.status ?? null,
        responseMessage: extractApiErrorMessage(payload.error.response?.data),
        events: payload.claimedEvents.map((event) => ({
          eventId: event.event_id,
          eventType: event.event_type,
          attemptCount: event.attempt_count,
        })),
      },
      null,
      2,
    ),
  );
}

function classifyTransportFailure(error: unknown): TransportFailureClassification {
  if (error instanceof AxiosError) {
    const httpStatus = error.response?.status ?? null;
    const responseMessage = extractApiErrorMessage(error.response?.data);

    if (httpStatus === 401) {
      return {
        failureClass: 'temporary',
        httpStatus,
        errorCode: 'authentication_required',
        errorMessage: responseMessage ?? 'A sessao expirou durante a sincronizacao.',
      };
    }

    if (httpStatus && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 425 && httpStatus !== 429) {
      return {
        failureClass: 'permanent',
        httpStatus,
        errorCode: 'push_request_rejected',
        errorMessage: responseMessage ?? 'A API rejeitou o lote de sincronizacao.',
      };
    }

    if (!httpStatus) {
      return {
        failureClass: 'temporary',
        httpStatus: null,
        errorCode: 'network_unreachable',
        errorMessage: 'Sem resposta da API. Verifique a internet e tente novamente.',
      };
    }

    return {
      failureClass: 'temporary',
      httpStatus,
      errorCode: 'push_request_failed',
      errorMessage: responseMessage ?? 'A API nao conseguiu processar o lote neste momento.',
    };
  }

  return {
    failureClass: 'temporary',
    httpStatus: null,
    errorCode: 'push_unknown_error',
    errorMessage: error instanceof Error ? error.message : 'Falha ao sincronizar eventos pendentes.',
  };
}

function resolveRunStatus(summary: Pick<SyncDispatchResult, 'processed' | 'duplicates' | 'temporaryErrors' | 'permanentErrors'>): 'success' | 'partial' | 'failed' {
  if (summary.temporaryErrors === 0 && summary.permanentErrors === 0) {
    return 'success';
  }

  if (summary.processed > 0 || summary.duplicates > 0) {
    return 'partial';
  }

  return 'failed';
}

export async function flushPendingSyncOutbox(payload: {
  userId: number;
  storeId?: number | null;
  eventTypePrefix?: string | null;
  aggregateKeyPrefix?: string | null;
  scope: string;
  triggerSource: string;
  batchLimit?: number;
}): Promise<SyncDispatchResult> {
  const startedAt = new Date().toISOString();
  const deviceId = await ensureSyncDeviceId();
  await recoverAbandonedSyncOutboxEvents(startedAt);

  const runId = await insertSyncRun({
    runType: 'push',
    scope: payload.scope,
    storeId: payload.storeId ?? null,
    userId: payload.userId,
    triggerSource: payload.triggerSource,
    startedAt,
    requestPayloadJson: JSON.stringify({
        storeId: payload.storeId ?? null,
        eventTypePrefix: payload.eventTypePrefix ?? null,
        aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
        batchLimit: payload.batchLimit ?? 25,
      }),
  });

  let totalBatchCount = 0;
  let totalEventCount = 0;
  let totalProcessed = 0;
  let totalDuplicates = 0;
  let totalTemporaryErrors = 0;
  let totalPermanentErrors = 0;

  try {
    while (true) {
      const claimedEvents = await claimSyncOutboxBatch({
        userId: payload.userId,
        storeId: payload.storeId ?? null,
        eventTypePrefix: payload.eventTypePrefix ?? null,
        aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
        limit: payload.batchLimit ?? 25,
        batchId: Crypto.randomUUID(),
        lockedBy: deviceId,
        claimedAt: new Date().toISOString(),
        leaseExpiresAt: new Date(Date.now() + SYNC_OUTBOX_LEASE_MS).toISOString(),
      });

      if (claimedEvents.length === 0) {
        break;
      }

      totalBatchCount += 1;
      totalEventCount += claimedEvents.length;

      try {
        const response = await pushMobileSyncEvents({
          events: claimedEvents.map(mapOutboxEventToEnvelope),
        });

        const ackByEventId = new Map(response.acknowledgements.map((ack) => [ack.eventId, ack]));

        totalProcessed += response.summary.processed;
        totalDuplicates += response.summary.duplicates;
        totalTemporaryErrors += response.summary.temporaryErrors;
        totalPermanentErrors += response.summary.permanentErrors;

        for (const event of claimedEvents) {
          const acknowledgement = ackByEventId.get(event.event_id);
          const updatedAt = new Date().toISOString();

          if (!acknowledgement) {
            totalTemporaryErrors += 1;
            const exhausted = event.attempt_count >= SYNC_JOB_MAX_ATTEMPTS;
            await markSyncOutboxEventFailure({
              eventId: event.event_id,
              failureClass: exhausted ? 'permanent' : 'temporary',
              httpStatus: 200,
              errorCode: exhausted ? 'retry_exhausted' : 'ack_missing',
              errorMessage: exhausted
                ? 'Limite de tentativas automaticas atingido sem ACK da API.'
                : 'A API nao retornou ACK para o evento.',
              nextAttemptAt: exhausted ? null : computeNextAttemptAt(event.attempt_count),
              updatedAt,
            });
            continue;
          }

          if (acknowledgement.status === 'processed' || acknowledgement.status === 'duplicate') {
            await markSyncOutboxEventSuccess({
              eventId: event.event_id,
              ackStatus: acknowledgement.status,
              receiptId: acknowledgement.receiptId,
              processedAt: acknowledgement.processedAt,
              httpStatus: 200,
              updatedAt,
            });
            continue;
          }

          const exhausted =
            acknowledgement.status === 'temporary_error' &&
            event.attempt_count >= SYNC_JOB_MAX_ATTEMPTS;
          await markSyncOutboxEventFailure({
            eventId: event.event_id,
            failureClass:
              acknowledgement.status === 'temporary_error' && !exhausted
                ? 'temporary'
                : 'permanent',
            httpStatus: 200,
            errorCode: exhausted ? 'retry_exhausted' : acknowledgement.errorCode,
            errorMessage: exhausted
              ? 'Limite de tentativas automaticas atingido para este evento.'
              : acknowledgement.errorMessage,
            serverAckStatus: exhausted ? 'permanent_error' : acknowledgement.status,
            nextAttemptAt:
              acknowledgement.status === 'temporary_error' && !exhausted
                ? computeNextAttemptAt(event.attempt_count)
                : null,
            updatedAt,
          });
        }
      } catch (error) {
        if (error instanceof AxiosError) {
          logDevSyncRejection({
            scope: payload.scope,
            storeId: payload.storeId ?? null,
            eventTypePrefix: payload.eventTypePrefix ?? null,
            aggregateKeyPrefix: payload.aggregateKeyPrefix ?? null,
            claimedEvents,
            error,
          });
        }

        const classifiedFailure = classifyTransportFailure(error);
        const executionError = normalizeSyncExecutionError(error);
        const updatedAt = new Date().toISOString();

        totalEventCount += 0;
        if (classifiedFailure.failureClass === 'temporary') {
          totalTemporaryErrors += claimedEvents.length;
        } else {
          totalPermanentErrors += claimedEvents.length;
        }

        for (const event of claimedEvents) {
          const exhausted =
            executionError.errorClass !== 'auth' &&
            event.attempt_count >= SYNC_JOB_MAX_ATTEMPTS;
          await markSyncOutboxEventFailure({
            eventId: event.event_id,
            failureClass: exhausted ? 'permanent' : classifiedFailure.failureClass,
            httpStatus: classifiedFailure.httpStatus,
            errorCode: exhausted ? 'retry_exhausted' : classifiedFailure.errorCode,
            errorMessage: exhausted
              ? 'Limite de tentativas automaticas atingido para este evento.'
              : classifiedFailure.errorMessage,
            nextAttemptAt:
              !exhausted && executionError.errorClass === 'auth'
                ? null
                : !exhausted && classifiedFailure.failureClass === 'temporary'
                ? computeNextAttemptAt(event.attempt_count)
                : null,
            updatedAt,
          });
        }

        throw new SyncExecutionError({
          message: classifiedFailure.errorMessage,
          errorClass: executionError.errorClass,
          retryable: executionError.retryable,
          httpStatus: classifiedFailure.httpStatus,
          cause: error,
        });
      }
    }

    const deferredEvents = await countPendingSyncOutboxEvents({
      userId: payload.userId,
      storeId: payload.storeId,
      eventTypePrefix: payload.eventTypePrefix,
      aggregateKeyPrefix: payload.aggregateKeyPrefix,
    });
    totalTemporaryErrors = Math.max(totalTemporaryErrors, deferredEvents);

    if (totalTemporaryErrors > 0) {
      throw new SyncExecutionError({
        message: 'Existem eventos temporariamente pendentes de confirmacao.',
        errorClass: 'http_transient',
        retryable: true,
      });
    }

    const permanentFailures = await countPermanentSyncOutboxFailures({
      userId: payload.userId,
      storeId: payload.storeId,
      eventTypePrefix: payload.eventTypePrefix,
      aggregateKeyPrefix: payload.aggregateKeyPrefix,
    });
    totalPermanentErrors = Math.max(totalPermanentErrors, permanentFailures);

    if (totalPermanentErrors > 0) {
      throw new SyncExecutionError({
        message: 'A API rejeitou um ou mais eventos permanentemente.',
        errorClass: 'http_permanent',
        retryable: false,
      });
    }

    await finishSyncRun(runId, {
      status: resolveRunStatus({
        processed: totalProcessed,
        duplicates: totalDuplicates,
        temporaryErrors: totalTemporaryErrors,
        permanentErrors: totalPermanentErrors,
      }),
      finishedAt: new Date().toISOString(),
      responsePayloadJson: JSON.stringify({
        batchCount: totalBatchCount,
        eventCount: totalEventCount,
        processed: totalProcessed,
        duplicates: totalDuplicates,
        temporaryErrors: totalTemporaryErrors,
        permanentErrors: totalPermanentErrors,
      }),
    });

    return {
      batchCount: totalBatchCount,
      eventCount: totalEventCount,
      processed: totalProcessed,
      duplicates: totalDuplicates,
      temporaryErrors: totalTemporaryErrors,
      permanentErrors: totalPermanentErrors,
    };
  } catch (error) {
    const finishedAt = new Date().toISOString();
    const errorMessage =
      error instanceof Error ? error.message : 'Falha ao sincronizar eventos pendentes.';

    await finishSyncRun(runId, {
      status:
        totalProcessed > 0 || totalDuplicates > 0 || totalTemporaryErrors > 0 || totalPermanentErrors > 0
          ? 'partial'
          : 'failed',
      finishedAt,
      errorCode: 'push_batch_failed',
      errorMessage,
      responsePayloadJson: JSON.stringify({
        batchCount: totalBatchCount,
        eventCount: totalEventCount,
        processed: totalProcessed,
        duplicates: totalDuplicates,
        temporaryErrors: totalTemporaryErrors,
        permanentErrors: totalPermanentErrors,
      }),
    });

    throw error;
  }
}
