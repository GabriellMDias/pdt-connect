import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  getVisibleSyncJob,
  getVisibleTransmissionJob,
} from '@/src/database/repositories';
import type { TransmissionJobRow } from '@/src/database/types';
import { subscribeToSyncJobChanges } from '@/src/features/sync/services/sync-job-events';
import { subscribeToTransmissionJobChanges } from '@/src/features/transmission/services/transmission-job-events';

export function usePersistedTransmissionJob(): {
  job: TransmissionJobRow | null;
  blockedBySync: boolean;
  errorMessage: string | null;
  refresh: () => Promise<void>;
} {
  const [job, setJob] = useState<TransmissionJobRow | null>(null);
  const [blockedBySync, setBlockedBySync] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const active = Boolean(
    job && ['pending', 'running', 'waiting_network', 'retry', 'cancelling'].includes(job.status),
  );

  const refresh = useCallback(async () => {
    try {
      const [transmission, sync] = await Promise.all([
        getVisibleTransmissionJob(),
        getVisibleSyncJob(),
      ]);
      setJob(transmission);
      // Mantem uma unica interface global por vez. Inclusive o resultado de
      // uma sincronizacao deve ser reconhecido antes de revelar a transmissao.
      setBlockedBySync(Boolean(sync));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível consultar o estado da transmissão.',
      );
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), active ? 750 : 5_000);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    const unsubscribeTransmission = subscribeToTransmissionJobChanges(() => void refresh());
    const unsubscribeSync = subscribeToSyncJobChanges(() => void refresh());
    return () => {
      clearInterval(interval);
      appStateSubscription.remove();
      unsubscribeTransmission();
      unsubscribeSync();
    };
  }, [active, refresh]);

  return { job, blockedBySync, errorMessage, refresh };
}
