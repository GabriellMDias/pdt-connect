import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';
import { AxiosError } from 'axios';
import * as Network from 'expo-network';
import { bootstrapDatabase } from '@/src/database/migrator';
import { clearToken, setToken } from '@/src/core/security/token-vault';
import {
  clearStoredUserAccessToken,
  saveUserAccessToken,
} from '@/src/core/security/secure-auth-vault';
import { fetchCurrentAccount, loginOnline } from '@/src/features/auth/api/auth-api';
import {
  clearSession,
  getSessionWithUser,
  getUserById,
  getUsersSyncState,
  saveSession,
  touchUserLastLogin,
  upsertSingleUser,
} from '@/src/features/auth/data/auth-db';
import { authenticateOffline } from '@/src/features/auth/services/offline-auth.service';
import { resolveCurrentStore } from '@/src/features/auth/services/store-reconciliation';
import type {
  AuthStatus,
  ConnectivityStatus,
  JwtAccessToken,
  LocalAuthUser,
  SessionMode,
  UsersSyncState,
} from '@/src/features/auth/types';
import { initializeDeviceIdentity } from '@/src/features/device-auth/services/device-credential.service';
import {
  extractErrorMessage,
  resolveConnectivityStatus,
  resolveStoredAuthBootstrap,
} from '@/src/features/bootstrap/services/auth-bootstrap';
import { prepareAuthenticatedApp } from '@/src/features/bootstrap/services/app-readiness';
import type {
  AppBootstrapTrigger,
  AppReadinessStatus,
  BootstrapErrorKind,
  LocalMasterStore,
  LocalPermissionScope,
  LocalUserContext,
} from '@/src/features/bootstrap/types';
import {
  AppBootstrapError as BootstrapPreparationError,
  InvalidSessionError as InvalidStoredSessionError,
} from '@/src/features/bootstrap/types';
import { loadBootstrapSnapshot } from '@/src/features/bootstrap/data/bootstrap-db';
import { enqueuePersistedSync } from '@/src/features/sync/background/sync-scheduler';
import {
  getDeviceAuthState,
  getMasterStoreRows,
  recordLocalAuthAudit,
  setLastDeviceOperator,
} from '@/src/database/repositories';
import {
  getDeviceAppTheme,
  getCurrentStoreForUser,
  loadUserScopedSettings,
  setAutoTransmitEnabledForUser,
  setAppThemeForUser,
  setCurrentStoreForUser,
  setDeviceAppTheme,
  setQuantityAutoDecimalShiftForUser,
} from '@/src/features/settings/services/user-settings.service';
import type { AppThemeMode } from '@/src/theme/colors';
import { useProductScanStore } from '@/src/features/shared/products/store/use-product-scan-store';

type SyncTriggerSource = 'manual' | 'sidebar_sync' | 'settings_sync';

type AuthStoreState = {
  status: AuthStatus;
  connectivityStatus: ConnectivityStatus;
  isLoggingIn: boolean;
  errorMessage: string | null;
  usersSynced: boolean;
  usersSyncVersion: number;
  usersLastSyncedAt: string | null;
  sessionMode: SessionMode | null;
  currentUser: LocalAuthUser | null;
  currentUserContext: LocalUserContext | null;
  availableStores: LocalMasterStore[];
  permissionScopes: LocalPermissionScope[];
  currentStoreId: number | null;
  currentStore: LocalMasterStore | null;
  storeSelectionNotice: string | null;
  autoTransmitEnabled: boolean;
  quantityAutoDecimalShift: boolean;
  appTheme: AppThemeMode;
  appReadinessStatus: AppReadinessStatus;
  appReadinessErrorKind: BootstrapErrorKind | null;
  appReadinessMessage: string | null;
  appLastPreparedAt: string | null;
  bootstrap: () => Promise<void>;
  revalidateLocalSession: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  prepareApp: (triggerSource?: AppBootstrapTrigger) => Promise<boolean>;
  syncAppData: (storeId: number, triggerSource?: SyncTriggerSource) => Promise<boolean>;
  startSyncWithoutSession: () => Promise<boolean>;
  setCurrentStoreId: (storeId: number | null) => Promise<void>;
  reconcileCurrentStoreAfterSync: (input: {
    expectedUserId: number;
    preferredStoreId: number | null;
  }) => Promise<boolean>;
  clearStoreSelectionNotice: () => void;
  clearErrorMessage: () => void;
  setAutoTransmitEnabled: (enabled: boolean) => Promise<void>;
  setQuantityAutoDecimalShift: (enabled: boolean) => Promise<void>;
  setAppTheme: (theme: AppThemeMode) => Promise<void>;
  startNetworkMonitor: () => Promise<void>;
  stopNetworkMonitor: () => void;
};

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase();
}

function resolveTokenExpiration(token: string): string | null {
  try {
    const payload = jwtDecode<JwtAccessToken>(token);
    if (!payload.exp) return null;
    return new Date(payload.exp * 1000).toISOString();
  } catch {
    return null;
  }
}

function mergeUserContext(
  user: LocalAuthUser,
  userContext: LocalUserContext | null,
): LocalAuthUser {
  if (!userContext) return user;

  return {
    ...user,
    name: userContext.name || user.name,
    email: userContext.email ?? user.email,
  };
}

function resetAuthenticatedContextState() {
  return {
    currentUserContext: null,
    availableStores: [] as LocalMasterStore[],
    permissionScopes: [] as LocalPermissionScope[],
    currentStoreId: null as number | null,
    currentStore: null as LocalMasterStore | null,
    storeSelectionNotice: null as string | null,
    autoTransmitEnabled: false,
    quantityAutoDecimalShift: false,
    appReadinessStatus: 'idle' as AppReadinessStatus,
    appReadinessErrorKind: null as BootstrapErrorKind | null,
    appReadinessMessage: null as string | null,
    appLastPreparedAt: null as string | null,
  };
}

function buildEmptyUsersSyncState(): UsersSyncState {
  return {
    usersSynced: false,
    usersSyncVersion: 0,
    usersLastSyncedAt: null,
  };
}

async function resolveUserScopedState(
  userId: number,
  stores: readonly LocalMasterStore[],
  preferredStoreId?: number | null,
  fallbackTheme: AppThemeMode = 'dark',
): Promise<
  Pick<
    AuthStoreState,
    | 'currentStoreId'
    | 'currentStore'
    | 'autoTransmitEnabled'
    | 'quantityAutoDecimalShift'
    | 'appTheme'
  > & { preferredStoreRejected: boolean }
> {
  const settings = await loadUserScopedSettings(userId, undefined, fallbackTheme);
  const resolution = resolveCurrentStore({
    preferredStoreId,
    persistedStoreId: settings.currentStoreId,
    availableStores: stores,
  });
  if (resolution.currentStoreId !== settings.currentStoreId) {
    await setCurrentStoreForUser(userId, resolution.currentStoreId);
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.debug('[StoreSelection] reconciled', {
      availableStoreIds: stores.map((store) => store.id),
      preferredStoreId: preferredStoreId ?? null,
      persistedStoreIdBefore: settings.currentStoreId,
      persistedStoreIdAfter: resolution.currentStoreId,
      stateStoreId: resolution.currentStoreId,
      source: resolution.source,
    });
  }

  return {
    currentStoreId: resolution.currentStoreId,
    currentStore: resolution.currentStore,
    autoTransmitEnabled: settings.autoTransmitEnabled,
    quantityAutoDecimalShift: settings.quantityAutoDecimalShift,
    appTheme: settings.appTheme,
    preferredStoreRejected: resolution.preferredStoreRejected,
  };
}

async function ensureLocalUserRecord(payload: {
  account: Awaited<ReturnType<typeof fetchCurrentAccount>>;
  normalizedIdentifier: string;
}): Promise<LocalAuthUser> {
  let localUser = await getUserById(payload.account.id);

  if (!localUser) {
    const fallbackLogin = payload.account.email || payload.normalizedIdentifier;
    const nowIso = new Date().toISOString();

    await upsertSingleUser({
      id: payload.account.id,
      name: payload.account.name,
      email: payload.account.email || null,
      login: fallbackLogin,
      permissions: [],
      updatedAt: nowIso,
      syncedAt: nowIso,
    });

    localUser = await getUserById(payload.account.id);
  }

  if (!localUser) {
    throw new Error('Não foi possível persistir o usuário localmente.');
  }

  return localUser;
}

function isConnectivityFailure(error: unknown): boolean {
  return (
    error instanceof AxiosError &&
    (!error.response || error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
  );
}

async function persistOfflineSession(
  identifier: string,
  password: string,
  startedAt: string,
): Promise<LocalAuthUser> {
  const localUser = await authenticateOffline(identifier, password);
  await saveSession({
    userId: localUser.id,
    token: null,
    tokenExpiresAt: null,
    mode: 'offline',
    lastLoginAt: startedAt,
  });
  await touchUserLastLogin(localUser.id, startedAt);
  clearToken();
  await clearStoredUserAccessToken();
  return (await getUserById(localUser.id)) ?? localUser;
}

async function refreshUsersSyncState(): Promise<UsersSyncState> {
  return getUsersSyncState().catch(buildEmptyUsersSyncState);
}

let networkSubscription: { remove: () => void } | null = null;
let appPreparationPromise: Promise<boolean> | null = null;

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  status: 'bootstrapping',
  connectivityStatus: 'unknown',
  isLoggingIn: false,
  errorMessage: null,
  usersSynced: false,
  usersSyncVersion: 0,
  usersLastSyncedAt: null,
  sessionMode: null,
  currentUser: null,
  currentUserContext: null,
  availableStores: [],
  permissionScopes: [],
  currentStoreId: null,
  currentStore: null,
  storeSelectionNotice: null,
  autoTransmitEnabled: false,
  quantityAutoDecimalShift: false,
  appTheme: 'dark',
  appReadinessStatus: 'idle',
  appReadinessErrorKind: null,
  appReadinessMessage: null,
  appLastPreparedAt: null,

  bootstrap: async () => {
    set({
      status: 'bootstrapping',
      errorMessage: null,
      ...resetAuthenticatedContextState(),
    });

    try {
      await bootstrapDatabase();
      await initializeDeviceIdentity();
      const deviceTheme = await getDeviceAppTheme();

      const { connectivityStatus, usersSyncState, sessionWithUser } =
        await resolveStoredAuthBootstrap();

      const nextBaseState: Partial<AuthStoreState> = {
        connectivityStatus,
        usersSynced: usersSyncState.usersSynced,
        usersSyncVersion: usersSyncState.usersSyncVersion,
        usersLastSyncedAt: usersSyncState.usersLastSyncedAt,
      };

      if (!sessionWithUser) {
        set({
          ...nextBaseState,
          status: 'unauthenticated',
          currentUser: null,
          sessionMode: null,
          ...resetAuthenticatedContextState(),
          appTheme: deviceTheme,
        });
        return;
      }

      const earlyUserSettings = await loadUserScopedSettings(
        sessionWithUser.user.id,
        undefined,
        deviceTheme,
      );

      set({
        ...nextBaseState,
        status: 'authenticated',
        currentUser: sessionWithUser.user,
        sessionMode: sessionWithUser.session.mode,
        appTheme: earlyUserSettings.appTheme,
        autoTransmitEnabled: earlyUserSettings.autoTransmitEnabled,
        quantityAutoDecimalShift: earlyUserSettings.quantityAutoDecimalShift,
        appReadinessStatus: 'loading',
        appReadinessErrorKind: null,
        appReadinessMessage: null,
        appLastPreparedAt: null,
      });

      void get().prepareApp('session_restore');

    } catch (error) {
      clearToken();
      set({
        status: 'unauthenticated',
        currentUser: null,
        sessionMode: null,
        errorMessage: extractErrorMessage(error),
        ...resetAuthenticatedContextState(),
      });
    }
  },

  startNetworkMonitor: async () => {
    if (networkSubscription) return;

    const initialStatus = await resolveConnectivityStatus().catch(
      () => 'unknown' as ConnectivityStatus,
    );
    set({ connectivityStatus: initialStatus });

    networkSubscription = Network.addNetworkStateListener((networkState) => {
      const connected = Boolean(networkState.isConnected);
      const internetReachable = networkState.isInternetReachable !== false;
      set({ connectivityStatus: connected && internetReachable ? 'online' : 'offline' });
    });
  },

  stopNetworkMonitor: () => {
    networkSubscription?.remove();
    networkSubscription = null;
  },

  revalidateLocalSession: async () => {
    const currentUser = get().currentUser;
    if (!currentUser) return;

    const storedSession = await getSessionWithUser();
    if (
      storedSession &&
      storedSession.user.id === currentUser.id &&
      storedSession.user.active &&
      storedSession.user.mobileEnabled &&
      !storedSession.user.deletedAt
    ) {
      return;
    }

    await clearSession();
    await clearStoredUserAccessToken();
    clearToken();
    set({
      status: 'unauthenticated',
      currentUser: null,
      sessionMode: null,
      errorMessage: 'Seu acesso mobile foi revogado. Entre novamente para continuar.',
      ...resetAuthenticatedContextState(),
    });
  },

  prepareApp: async (triggerSource = 'manual') => {
    if (get().status !== 'authenticated') return false;
    if (appPreparationPromise) {
      return appPreparationPromise;
    }

    appPreparationPromise = (async () => {
      const storedSession = await getSessionWithUser();
      if (!storedSession) {
        clearToken();
        set({
          status: 'unauthenticated',
          currentUser: null,
          sessionMode: null,
          errorMessage: 'Sua sessão não está mais disponível localmente.',
          ...resetAuthenticatedContextState(),
        });
        return false;
      }

      const connectivityStatus =
        get().connectivityStatus === 'unknown'
          ? await resolveConnectivityStatus().catch(() => 'unknown' as ConnectivityStatus)
          : get().connectivityStatus;

      set({
        connectivityStatus,
        appReadinessStatus: 'loading',
        appReadinessErrorKind: null,
        appReadinessMessage: null,
      });

      try {
        const result = await prepareAuthenticatedApp({
          sessionWithUser: storedSession,
          connectivityStatus,
          triggerSource,
        });

        const nextUser = mergeUserContext(storedSession.user, result.snapshot.userContext);
        const userScopedState = await resolveUserScopedState(
          nextUser.id,
          result.snapshot.stores,
          undefined,
          get().appTheme,
        );

        set({
          status: 'authenticated',
          sessionMode: storedSession.session.mode,
          currentUser: nextUser,
          currentUserContext: result.snapshot.userContext,
          availableStores: result.snapshot.stores,
          permissionScopes: result.snapshot.permissionScopes,
          currentStoreId: userScopedState.currentStoreId,
          currentStore: userScopedState.currentStore,
          autoTransmitEnabled: userScopedState.autoTransmitEnabled,
          quantityAutoDecimalShift: userScopedState.quantityAutoDecimalShift,
          appTheme: userScopedState.appTheme,
          appReadinessStatus: 'ready',
          appReadinessErrorKind: null,
          appReadinessMessage: null,
          appLastPreparedAt: result.snapshot.metadata.lastPreparedAt,
        });

        return true;
      } catch (error) {
        if (error instanceof InvalidStoredSessionError) {
          set({
            status: 'unauthenticated',
            currentUser: null,
            sessionMode: null,
            errorMessage: error.message,
            ...resetAuthenticatedContextState(),
          });
          return false;
        }

        const readinessError =
          error instanceof BootstrapPreparationError
            ? error
            : new BootstrapPreparationError('unknown', extractErrorMessage(error));

        set({
          appReadinessStatus: 'error',
          appReadinessErrorKind: readinessError.kind,
          appReadinessMessage: readinessError.message,
          currentUserContext: null,
          availableStores: [],
          permissionScopes: [],
          currentStoreId: null,
          currentStore: null,
          autoTransmitEnabled: false,
          quantityAutoDecimalShift: false,
          appTheme: get().appTheme,
          appLastPreparedAt: null,
        });

        return false;
      }
    })();

    try {
      return await appPreparationPromise;
    } finally {
      appPreparationPromise = null;
    }
  },

  syncAppData: async (storeId, triggerSource = 'manual') => {
    const currentUser = get().currentUser;
    if (
      currentUser &&
      !get().availableStores.some((store) => store.id === storeId)
    ) {
      set({ errorMessage: 'Selecione uma loja válida para sincronizar.' });
      return false;
    }

    set({ errorMessage: null });

    try {
      if (currentUser) {
        await get().setCurrentStoreId(storeId);
      }
      const storeIdBeforeSync = get().currentStoreId ?? storeId;
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.debug('[StoreSelection] sync requested', {
          selectedBeforeSync: storeIdBeforeSync,
          persistedBeforeSync: currentUser ? storeIdBeforeSync : null,
        });
      }
      const deviceState = await getDeviceAuthState();
      await enqueuePersistedSync({
        userId: currentUser?.id ?? deviceState?.last_operator_user_id ?? 0,
        storeId: storeIdBeforeSync,
        jobType: 'full',
        reason: triggerSource,
      });
      return true;
    } catch (error) {
      set({ errorMessage: extractErrorMessage(error) });
      return false;
    }
  },

  startSyncWithoutSession: async () => {
    set({ errorMessage: null });
    try {
      const [deviceState, stores] = await Promise.all([
        getDeviceAuthState(),
        getMasterStoreRows(),
      ]);
      const persistedStoreId = deviceState?.last_operator_user_id
        ? await getCurrentStoreForUser(deviceState.last_operator_user_id)
        : null;
      const preferredStore =
        stores.find(
          (store) =>
            store.id === persistedStoreId &&
            store.id > 0 &&
            store.active_status === 1,
        ) ??
        stores.find((store) => store.id > 0 && store.active_status === 1);
      await enqueuePersistedSync({
        userId: deviceState?.last_operator_user_id ?? 0,
        storeId: preferredStore?.id ?? null,
        jobType: 'full',
        reason: 'unauthenticated_manual_sync',
      });
      return true;
    } catch (error) {
      set({ errorMessage: extractErrorMessage(error) });
      return false;
    }
  },

  setCurrentStoreId: async (storeId) => {
    const currentUser = get().currentUser;
    if (!currentUser) {
      throw new Error('Nenhum usuário autenticado para alterar a loja atual.');
    }

    if (
      storeId != null &&
      !get().availableStores.some((store) => store.id === storeId)
    ) {
      throw new Error('A loja selecionada não está disponível para este usuário.');
    }

    await setCurrentStoreForUser(currentUser.id, storeId);
    const currentStore =
      storeId == null
        ? null
        : get().availableStores.find((store) => store.id === storeId) ?? null;
    set({
      currentStoreId: storeId,
      currentStore,
      storeSelectionNotice: null,
    });
    useProductScanStore.getState().clearScanResult();
  },

  reconcileCurrentStoreAfterSync: async ({
    expectedUserId,
    preferredStoreId,
  }) => {
    if (appPreparationPromise) {
      await appPreparationPromise;
    }

    const storedSession = await getSessionWithUser();
    if (!storedSession || storedSession.user.id !== expectedUserId) {
      return false;
    }

    const snapshot = await loadBootstrapSnapshot(storedSession.user.id);
    const nextUser = mergeUserContext(storedSession.user, snapshot.userContext);
    const userScopedState = await resolveUserScopedState(
      nextUser.id,
      snapshot.stores,
      preferredStoreId,
      get().appTheme,
    );
    const storeSelectionNotice = userScopedState.preferredStoreRejected
      ? 'A loja selecionada não está mais disponível para este usuário. Uma loja válida foi selecionada.'
      : null;

    set({
      status: 'authenticated',
      sessionMode: storedSession.session.mode,
      currentUser: nextUser,
      currentUserContext: snapshot.userContext,
      availableStores: [...snapshot.stores],
      permissionScopes: [...snapshot.permissionScopes],
      currentStoreId: userScopedState.currentStoreId,
      currentStore: userScopedState.currentStore,
      autoTransmitEnabled: userScopedState.autoTransmitEnabled,
      quantityAutoDecimalShift: userScopedState.quantityAutoDecimalShift,
      appTheme: userScopedState.appTheme,
      storeSelectionNotice,
      appReadinessStatus: 'ready',
      appReadinessErrorKind: null,
      appReadinessMessage: null,
      appLastPreparedAt: snapshot.metadata.lastPreparedAt,
    });
    useProductScanStore.getState().clearScanResult();
    return true;
  },

  clearStoreSelectionNotice: () => {
    set({ storeSelectionNotice: null });
  },

  clearErrorMessage: () => {
    set({ errorMessage: null });
  },

  setAutoTransmitEnabled: async (enabled) => {
    const currentUser = get().currentUser;
    if (!currentUser) {
      throw new Error(
        'Nenhum usuário autenticado para alterar a transmissão automática.',
      );
    }

    const previous = get().autoTransmitEnabled;
    set({ autoTransmitEnabled: enabled });
    try {
      await setAutoTransmitEnabledForUser(currentUser.id, enabled);
    } catch (error) {
      set({ autoTransmitEnabled: previous });
      throw error;
    }
  },

  setQuantityAutoDecimalShift: async (enabled) => {
    const currentUser = get().currentUser;
    if (!currentUser) {
      throw new Error(
        'Nenhum usuário autenticado para alterar a digitação de quantidades.',
      );
    }

    const previous = get().quantityAutoDecimalShift;
    set({ quantityAutoDecimalShift: enabled });
    try {
      await setQuantityAutoDecimalShiftForUser(currentUser.id, enabled);
    } catch (error) {
      set({ quantityAutoDecimalShift: previous });
      throw error;
    }
  },

  setAppTheme: async (theme) => {
    const currentUser = get().currentUser;
    const previousTheme = get().appTheme;
    set({ appTheme: theme });
    try {
      await setDeviceAppTheme(theme);
      if (currentUser) await setAppThemeForUser(currentUser.id, theme);
    } catch (error) {
      set({ appTheme: previousTheme });
      throw error;
    }
  },

  login: async (identifier: string, password: string) => {
    const normalizedIdentifier = normalizeIdentifier(identifier);
    const plainPassword = password;

    if (!normalizedIdentifier || !plainPassword) {
      set({ errorMessage: 'Informe login/email e senha.', isLoggingIn: false });
      return;
    }

    set({
      isLoggingIn: true,
      errorMessage: null,
    });

    const startedAt = new Date().toISOString();

    try {
      const connectivityStatus = await resolveConnectivityStatus().catch(
        () => 'unknown' as ConnectivityStatus,
      );
      set({ connectivityStatus });

      let authenticatedUser: LocalAuthUser;
      let sessionMode: SessionMode;

      if (connectivityStatus === 'online') {
        try {
          const loginResponse = await loginOnline(normalizedIdentifier, plainPassword);
          setToken(loginResponse.accessToken);
          await saveUserAccessToken(loginResponse.accessToken);

          const account = await fetchCurrentAccount();
          if (account.mobileEnabled === false) {
            throw new Error('Este usuário não possui acesso ao aplicativo mobile.');
          }
          let localUser = await ensureLocalUserRecord({
            account,
            normalizedIdentifier,
          });

          const tokenExpiresAt = resolveTokenExpiration(loginResponse.accessToken);
          await saveSession({
            userId: localUser.id,
            token: null,
            tokenExpiresAt,
            mode: 'online',
            lastLoginAt: startedAt,
          });
          await touchUserLastLogin(localUser.id, startedAt);
          await setLastDeviceOperator(localUser.id);
          await recordLocalAuthAudit({
            eventType: 'online_login_succeeded',
            userId: localUser.id,
          });
          authenticatedUser = (await getUserById(localUser.id)) ?? localUser;
          sessionMode = 'online';
        } catch (error) {
          if (!isConnectivityFailure(error)) throw error;
          set({ connectivityStatus: 'offline' });
          authenticatedUser = await persistOfflineSession(
            normalizedIdentifier,
            plainPassword,
            startedAt,
          );
          sessionMode = 'offline';
        }
      } else {
        authenticatedUser = await persistOfflineSession(
          normalizedIdentifier,
          plainPassword,
          startedAt,
        );
        sessionMode = 'offline';
      }

      const earlyUserSettings = await loadUserScopedSettings(
        authenticatedUser.id,
        undefined,
        get().appTheme,
      );
      set({
        status: 'authenticated',
        sessionMode,
        currentUser: authenticatedUser,
        appTheme: earlyUserSettings.appTheme,
        autoTransmitEnabled: earlyUserSettings.autoTransmitEnabled,
        quantityAutoDecimalShift: earlyUserSettings.quantityAutoDecimalShift,
        errorMessage: null,
        appReadinessStatus: 'loading',
        appReadinessErrorKind: null,
        appReadinessMessage: null,
        appLastPreparedAt: null,
      });
      await get().prepareApp('post_login');
    } catch (error) {
      clearToken();
      await clearStoredUserAccessToken();
      set({
        status: 'unauthenticated',
        currentUser: null,
        sessionMode: null,
        errorMessage: extractErrorMessage(error),
        ...resetAuthenticatedContextState(),
      });
    } finally {
      const syncState = await refreshUsersSyncState();

      set({
        isLoggingIn: false,
        usersSynced: syncState.usersSynced,
        usersSyncVersion: syncState.usersSyncVersion,
        usersLastSyncedAt: syncState.usersLastSyncedAt,
      });
    }
  },

  logout: async () => {
    const currentUserId = get().currentUser?.id ?? null;
    if (currentUserId != null) {
      await recordLocalAuthAudit({
        eventType: 'user_logged_out',
        userId: currentUserId,
      });
    }
    await clearSession();
    await clearStoredUserAccessToken();
    clearToken();
    set({
      status: 'unauthenticated',
      currentUser: null,
      sessionMode: null,
      errorMessage: null,
      ...resetAuthenticatedContextState(),
    });
  },
}));
