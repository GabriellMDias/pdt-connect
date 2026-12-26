import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import * as WebBrowser from 'expo-web-browser';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { ENV } from '@/src/config/env';
import type {
  AndroidReleaseMetadata,
  DownloadedApkInfo,
  InstalledAndroidVersion,
} from '@/src/features/app-update/types';
import { ApkIntegrityError, assertApkMetadata, verifyAndroidApk } from './apk-integrity';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;
const APK_MIME_TYPE = 'application/vnd.android.package-archive';
const INSTALL_PACKAGE_ACTION = 'android.intent.action.INSTALL_PACKAGE';

function getUpdatesDirectory() {
  if (!FileSystem.cacheDirectory?.startsWith('file://')) {
    throw new Error('O diretório de cache do app não está disponível.');
  }
  return `${FileSystem.cacheDirectory}updates/`;
}

async function discardApk(fileUri: string) {
  await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
}

export function isNativeAndroidUpdateRuntimeSupported(): boolean {
  return (
    Platform.OS === 'android' &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

export function getInstalledAndroidVersion(): InstalledAndroidVersion {
  const fallbackVersion = ENV.APP_VERSION_NAME;
  const fallbackBuildNumber = ENV.APP_BUILD_NUMBER;

  return {
    versionName:
      Application.nativeApplicationVersion ??
      Constants.expoConfig?.version ??
      fallbackVersion,
    buildNumber:
      Number(
        Application.nativeBuildVersion ??
          Constants.expoConfig?.android?.versionCode ??
          fallbackBuildNumber,
      ) || 0,
    applicationId:
      Application.applicationId ??
      ENV.ANDROID_PACKAGE ??
      null,
  };
}

export async function downloadAndroidApk(params: {
  metadata: AndroidReleaseMetadata;
  onProgress?: (fraction: number) => void;
}): Promise<DownloadedApkInfo> {
  assertApkMetadata(params.metadata);
  const updatesDirectory = getUpdatesDirectory();
  await FileSystem.makeDirectoryAsync(updatesDirectory, {
    intermediates: true,
  }).catch(() => undefined);

  const sanitizedVersion = params.metadata.versionName.replace(/[^0-9A-Za-z.-]/g, '-');
  const targetFileUri = `${updatesDirectory}pdt-mobile-${sanitizedVersion}+${params.metadata.buildNumber}.apk`;

  const downloadTask = FileSystem.createDownloadResumable(
    params.metadata.downloadUrl,
    targetFileUri,
    {},
    (progress) => {
      if (!params.onProgress) return;
      if (progress.totalBytesExpectedToWrite <= 0) {
        params.onProgress(0);
        return;
      }

      params.onProgress(
        progress.totalBytesWritten / progress.totalBytesExpectedToWrite,
      );
    },
  );

  try {
    const result = await downloadTask.downloadAsync();
    if (!result?.uri || result.status !== 200) {
      throw new ApkIntegrityError('O servidor não entregou a APK completa.');
    }
  } catch (error) {
    await discardApk(targetFileUri);
    throw error;
  }

  return {
    fileUri: targetFileUri,
    sha256: params.metadata.sha256,
    fileSizeBytes: params.metadata.fileSizeBytes,
  };
}

export async function launchAndroidApkInstaller(
  downloadedApk: DownloadedApkInfo,
  callbacks: {
    onProgress?: (fraction: number) => void;
    onVerified?: (apk: DownloadedApkInfo) => void;
  } = {},
): Promise<void> {
  const { fileUri } = downloadedApk;
  const directory = getUpdatesDirectory();
  if (
    !fileUri.startsWith(directory) ||
    !/^pdt-mobile-[\w.+-]+\.apk$/.test(fileUri.slice(directory.length))
  ) {
    throw new ApkIntegrityError('O caminho da APK no cache do app é inválido.');
  }

  try {
    await verifyAndroidApk(new File(fileUri), downloadedApk, callbacks.onProgress);
  } catch (error) {
    await discardApk(fileUri);
    if (error instanceof ApkIntegrityError) throw error;
    throw new ApkIntegrityError('Não foi possível verificar a APK no armazenamento local.');
  }

  callbacks.onVerified?.(downloadedApk);
  const contentUri = await FileSystem.getContentUriAsync(fileUri);
  if (!contentUri?.startsWith('content://')) {
    throw new Error('Não foi possível expor a APK como content:// para o Android.');
  }

  await IntentLauncher.startActivityAsync(INSTALL_PACKAGE_ACTION, {
    data: contentUri,
    type: APK_MIME_TYPE,
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });
}

export async function openUnknownSourcesSettings(): Promise<void> {
  const applicationId = getInstalledAndroidVersion().applicationId;
  await IntentLauncher.startActivityAsync(
    IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
    {
      data: applicationId ? `package:${applicationId}` : undefined,
      flags: FLAG_ACTIVITY_NEW_TASK,
    },
  );
}

export async function openApkDownloadInBrowser(
  metadata: AndroidReleaseMetadata,
): Promise<void> {
  await WebBrowser.openBrowserAsync(metadata.downloadUrl);
}
