import type {
  ConnectivityStatus,
  LocalSessionWithUser,
} from '@/src/features/auth/types';
import { recordBootstrapError, loadBootstrapSnapshot } from '@/src/features/bootstrap/data/bootstrap-db';
import type {
  AppBootstrapTrigger,
  BootstrapPreparationResult,
} from '@/src/features/bootstrap/types';
import { AppBootstrapError as BootstrapError } from '@/src/features/bootstrap/types';

export async function prepareAuthenticatedApp(payload: {
  sessionWithUser: LocalSessionWithUser;
  connectivityStatus: ConnectivityStatus;
  triggerSource: AppBootstrapTrigger;
}): Promise<BootstrapPreparationResult> {
  const { sessionWithUser, connectivityStatus } = payload;
  const { user } = sessionWithUser;
  const cachedSnapshot = await loadBootstrapSnapshot(user.id);

  if (cachedSnapshot.hasMinimumMasterData) {
    return {
      snapshot: cachedSnapshot,
      source: 'cache',
    };
  }

  const localDataError = new BootstrapError(
    connectivityStatus === 'offline' ? 'offline' : 'unknown',
    'Os dados locais deste usuário ainda não foram sincronizados. Inicie a sincronização manualmente.',
  );

  await recordBootstrapError({
    userId: user.id,
    kind: localDataError.kind,
    message: localDataError.message,
    preserveReady: false,
  });

  throw localDataError;
}
