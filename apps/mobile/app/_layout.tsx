import { useEffect, useRef } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { AppLoadingIndicator } from '@/src/features/bootstrap/components/app-loading-indicator';
import {
  AppThemeProvider,
  useAppTheme,
} from '@/src/theme/theme-provider';
import { AppUpdateCoordinator } from '@/src/features/app-update/components/app-update-coordinator';
import { DEV_LOCAL_SEED_ENABLED } from '@/src/features/dev-seed/config';
import {
  disablePeriodicSyncTask,
  resumePersistedSync,
} from '@/src/features/sync/background/sync-scheduler';
import { BlockingSyncModal } from '@/src/features/sync/components/blocking-sync-modal';
import { BlockingTransmissionModal } from '@/src/features/transmission/components/blocking-transmission-modal';
import { resumePersistedTransmission } from '@/src/features/transmission/background/transmission-scheduler';
import { subscribeToLocalAuthorizationChanges } from '@/src/features/sync/services/sync-domain-events';
import { StoreSelectionNoticeModal } from '@/src/features/auth/components/store-selection-notice-modal';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={rootStyles.gestureRoot}>
      <AppThemeProvider>
        <RootNavigation />
      </AppThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigation() {
  const bootstrap = useAuthStore((state) => state.bootstrap);
  const revalidateLocalSession = useAuthStore(
    (state) => state.revalidateLocalSession,
  );
  const startNetworkMonitor = useAuthStore((state) => state.startNetworkMonitor);
  const stopNetworkMonitor = useAuthStore((state) => state.stopNetworkMonitor);
  const connectivityStatus = useAuthStore((state) => state.connectivityStatus);
  const status = useAuthStore((state) => state.status);
  const previousConnectivityStatus = useRef(connectivityStatus);
  const { isDark } = useAppTheme();

  useEffect(() => {
    void (async () => {
      await bootstrap();
      await resumePersistedSync();
      await resumePersistedTransmission();
    })();
    void startNetworkMonitor();
    void disablePeriodicSyncTask();
    const unsubscribeFromAuthorizationChanges =
      subscribeToLocalAuthorizationChanges((change) => {
        void (async () => {
          await useAuthStore.getState().revalidateLocalSession();
          await useAuthStore.getState().reconcileCurrentStoreAfterSync({
            expectedUserId: change.userId,
            preferredStoreId: change.preferredStoreId,
          });
        })();
      });

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void (async () => {
          await revalidateLocalSession();
          await useAuthStore.getState().prepareApp('app_resume');
          await resumePersistedSync();
          await resumePersistedTransmission();
        })();
      }
    });
    return () => {
      appStateSubscription.remove();
      unsubscribeFromAuthorizationChanges();
      stopNetworkMonitor();
    };
  }, [bootstrap, revalidateLocalSession, startNetworkMonitor, stopNetworkMonitor]);

  useEffect(() => {
    const previous = previousConnectivityStatus.current;
    previousConnectivityStatus.current = connectivityStatus;
    if (previous !== 'offline' || connectivityStatus !== 'online') return;

    void (async () => {
      await resumePersistedSync();
      await resumePersistedTransmission();
    })();
  }, [connectivityStatus]);

  if (status === 'bootstrapping') {
    return (
      <>
        <AppLoadingIndicator />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </>
    );
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="home" />
        <Stack.Screen name="home-favorites" />
        <Stack.Screen name="home-group/[groupId]" />
        <Stack.Screen name="menu-placeholder" />
        <Stack.Screen name="clear-data" />
        {DEV_LOCAL_SEED_ENABLED ? (
          <>
            <Stack.Screen name="debug-performance" />
            <Stack.Screen name="dev-seed" />
          </>
        ) : null}
        <Stack.Screen name="settings" />
        <Stack.Screen name="balanco" />
        <Stack.Screen name="balanco-items" />
        <Stack.Screen name="balanco-collect" />
        <Stack.Screen name="balanco-scan" />
        <Stack.Screen name="entrada" />
        <Stack.Screen name="entrada-items" />
        <Stack.Screen name="entrada-coleta" />
        <Stack.Screen name="entrada-scan" />
        <Stack.Screen name="saida" />
        <Stack.Screen name="saida-items" />
        <Stack.Screen name="saida-coleta" />
        <Stack.Screen name="saida-scan" />
        <Stack.Screen name="producao" />
        <Stack.Screen name="consumo" />
        <Stack.Screen name="consumo-collect" />
        <Stack.Screen name="consumo-scan" />
        <Stack.Screen name="quebra" />
        <Stack.Screen name="quebra-collect" />
        <Stack.Screen name="quebra-scan" />
        <Stack.Screen name="perda" />
        <Stack.Screen name="perda-collect" />
        <Stack.Screen name="perda-scan" />
        <Stack.Screen name="troca" />
        <Stack.Screen name="troca-collect" />
        <Stack.Screen name="troca-scan" />
        <Stack.Screen name="rupture" />
        <Stack.Screen name="rupture-collect" />
        <Stack.Screen name="rupture-scan" />
        <Stack.Screen name="showcase" />
      </Stack>
      <AppUpdateCoordinator />
      <StoreSelectionNoticeModal />
      <BlockingSyncModal />
      <BlockingTransmissionModal />
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </>
  );
}

const rootStyles = {
  gestureRoot: {
    flex: 1,
  },
};
