import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  getLatestSyncJobForUser,
  getVisibleSyncJob,
} from '@/src/database/repositories';
import type { SyncJobRow } from '@/src/database/types';
import { subscribeToSyncJobChanges } from '@/src/features/sync/services/sync-job-events';

export function usePersistedSyncJob(
  userId: number | null,
  global = false,
): {
  job: SyncJobRow | null;
  errorMessage: string | null;
  refresh: () => Promise<void>;
} {
  const [job, setJob] = useState<SyncJobRow | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isActive = Boolean(
    job &&
      [
        'pending',
        'running',
        'waiting_network',
        'waiting_auth',
        'retry',
        'cancelling',
      ].includes(job.status),
  );

  const refresh = useCallback(async () => {
    if (!global && userId == null) {
      setJob(null);
      return;
    }
    try {
      setJob(
        global
          ? await getVisibleSyncJob()
          : await getLatestSyncJobForUser(userId as number),
      );
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível consultar o estado da sincronização.',
      );
    }
  }, [global, userId]);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, isActive ? 1_000 : 5_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    const unsubscribeFromChanges = subscribeToSyncJobChanges(() => {
      void refresh();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
      unsubscribeFromChanges();
    };
  }, [isActive, refresh]);

  return { job, errorMessage, refresh };
}
