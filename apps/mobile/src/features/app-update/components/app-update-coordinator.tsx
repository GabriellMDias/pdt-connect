import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/src/features/auth/store/use-auth-store';
import { AppUpdateModal } from '@/src/features/app-update/components/app-update-modal';
import { fetchLatestAndroidReleaseMetadata } from '@/src/features/app-update/services/app-update-api';
import { ApkIntegrityError } from '@/src/features/app-update/services/apk-integrity';
import {
  hasAndroidUpdateAvailable,
  resolveUpdateRetry,
} from '@/src/features/app-update/services/app-update-policy';
import {
  downloadAndroidApk,
  getInstalledAndroidVersion,
  isNativeAndroidUpdateRuntimeSupported,
  launchAndroidApkInstaller,
  openApkDownloadInBrowser,
  openUnknownSourcesSettings,
} from '@/src/features/app-update/services/app-update-service';
import type {
  AndroidReleaseMetadata,
  AppUpdateModalPhase,
  DownloadedApkInfo,
  InstalledAndroidVersion,
} from '@/src/features/app-update/types';

export function AppUpdateCoordinator() {
  const status = useAuthStore((state) => state.status);
  const connectivityStatus = useAuthStore((state) => state.connectivityStatus);

  const [modalVisible, setModalVisible] = useState(false);
  const [latestRelease, setLatestRelease] = useState<AndroidReleaseMetadata | null>(null);
  const [installedVersion, setInstalledVersion] = useState<InstalledAndroidVersion | null>(null);
  const [phase, setPhase] = useState<AppUpdateModalPhase>('available');
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadedApk, setDownloadedApk] = useState<DownloadedApkInfo | null>(null);

  const hasCheckedRef = useRef(false);
  const installingRef = useRef(false);
  const dismissedBuildRef = useRef<number | null>(null);

  useEffect(() => {
    if (hasCheckedRef.current) return;
    if (status === 'bootstrapping') return;
    if (connectivityStatus !== 'online') return;
    if (!isNativeAndroidUpdateRuntimeSupported()) return;

    hasCheckedRef.current = true;

    void (async () => {
      try {
        const installed = getInstalledAndroidVersion();
        const latest = await fetchLatestAndroidReleaseMetadata();

        if (!latest) {
          return;
        }

        if (!hasAndroidUpdateAvailable(installed, latest)) {
          return;
        }

        if (dismissedBuildRef.current === latest.buildNumber) {
          return;
        }

        setInstalledVersion(installed);
        setLatestRelease(latest);
        setDownloadedApk(null);
        setProgress(0);
        setErrorMessage(null);
        setPhase('available');
        setModalVisible(true);
      } catch {
        // A falha na consulta inicial não deve interromper a entrada no app.
      }
    })();
  }, [connectivityStatus, status]);

  async function handleInstall(cachedApk?: DownloadedApkInfo) {
    if (!latestRelease || !installedVersion || installingRef.current) return;

    installingRef.current = true;
    setDownloadedApk(null);
    setProgress(0);
    setErrorMessage(null);

    let integrityPending = phase === 'invalid';
    try {
      let apk = cachedApk;
      if (!apk) {
        setPhase('downloading');
        let metadata = latestRelease;
        if (phase === 'error' || phase === 'invalid') {
          const retry = resolveUpdateRetry(
            installedVersion,
            latestRelease,
            await fetchLatestAndroidReleaseMetadata(),
          );
          if (retry.action === 'dismiss') {
            setModalVisible(false);
            return;
          }
          metadata = retry.release;
          setLatestRelease(metadata);
          if (retry.action === 'confirm') {
            setPhase('available');
            return;
          }
        }

        apk = await downloadAndroidApk({ metadata, onProgress: setProgress });
      }

      setProgress(0);
      setPhase('verifying');
      await launchAndroidApkInstaller(apk, {
        onProgress: setProgress,
        onVerified(verified) {
          integrityPending = false;
          setDownloadedApk(verified);
          setPhase('downloaded');
        },
      });
    } catch (error) {
      setPhase(integrityPending || error instanceof ApkIntegrityError ? 'invalid' : 'error');
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível baixar ou abrir a APK.',
      );
    } finally {
      installingRef.current = false;
    }
  }

  async function handleOpenBrowser() {
    if (!latestRelease || phase === 'invalid') return;
    try {
      await openApkDownloadInBrowser(latestRelease);
    } catch {
      setErrorMessage('Não foi possível abrir o navegador.');
    }
  }

  async function handleOpenUnknownSourcesSettings() {
    try {
      await openUnknownSourcesSettings();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível abrir as configurações de instalação.',
      );
    }
  }

  function handleDismiss() {
    if (installingRef.current) return;
    if (latestRelease) {
      dismissedBuildRef.current = latestRelease.buildNumber;
    }

    setModalVisible(false);
  }

  return (
    <AppUpdateModal
      errorMessage={errorMessage}
      canRetryInstall={!!downloadedApk}
      installedVersion={installedVersion}
      latestRelease={latestRelease}
      phase={phase}
      progress={progress}
      visible={modalVisible}
      onConfirmDownload={() => {
        void handleInstall();
      }}
      onDismiss={handleDismiss}
      onOpenBrowser={() => {
        void handleOpenBrowser();
      }}
      onOpenUnknownSourcesSettings={() => {
        void handleOpenUnknownSourcesSettings();
      }}
      onRetryInstall={() => {
        if (downloadedApk) void handleInstall(downloadedApk);
      }}
    />
  );
}
