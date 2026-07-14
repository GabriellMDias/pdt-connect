import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getLatestSyncJobForUser } from '@/src/database/repositories';
import type { SyncJobRow } from '@/src/database/types';

export function usePersistedSyncJob(userId: number | null): {
  job: SyncJobRow | null;
  errorMessage: string | null;
  refresh: () => Promise<void>;
} {
  const [job, setJob] = useState<SyncJobRow | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isActive = Boolean(
    job && ['pending', 'running', 'waiting_network', 'waiting_auth', 'retry'].includes(job.status),
  );

  const refresh = useCallback(async () => {
    if (!userId) {
      setJob(null);
      return;
    }
    try {
      setJob(await getLatestSyncJobForUser(userId));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Nao foi possivel consultar o estado da sincronizacao.',
      );
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, isActive ? 1_000 : 5_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [isActive, refresh]);

  return { job, errorMessage, refresh };
}
