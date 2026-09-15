import * as Application from "expo-application";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import { File } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { Platform } from "react-native";

import { APK_MIME_TYPE } from "./constants";
import type {
  DisplayReleaseMetadata,
  DownloadedDisplayApk,
  InstalledDisplayVersion,
} from "./types";

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;
const INSTALL_PACKAGE_ACTION = "android.intent.action.INSTALL_PACKAGE";

export function isDisplayUpdaterRuntimeSupported(): boolean {
  return (
    Platform.OS === "android" &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  );
}

export function getInstalledDisplayVersion(): InstalledDisplayVersion {
  const rawBuild =
    Application.nativeBuildVersion ??
    Constants.expoConfig?.android?.versionCode ??
    Constants.expoConfig?.extra?.APP_BUILD_NUMBER;
  return {
    versionName:
      Application.nativeApplicationVersion ??
      Constants.expoConfig?.version ??
      String(Constants.expoConfig?.extra?.APP_VERSION_NAME ?? "0.0.0"),
    versionCode: Number(rawBuild) || 0,
    applicationId: Application.applicationId ?? null,
  };
}

export async function canRequestPackageInstalls(): Promise<boolean> {
  if (!isDisplayUpdaterRuntimeSupported()) return false;
  return Device.isSideLoadingEnabledAsync();
}

export async function openUnknownSourcesSettings(): Promise<void> {
  const applicationId = getInstalledDisplayVersion().applicationId;
  await IntentLauncher.startActivityAsync(
    IntentLauncher.ActivityAction.MANAGE_UNKNOWN_APP_SOURCES,
    {
      data: applicationId ? `package:${applicationId}` : undefined,
      flags: FLAG_ACTIVITY_NEW_TASK,
    },
  );
}

export async function launchDisplayApkInstaller(
  apk: DownloadedDisplayApk,
  metadata: Pick<DisplayReleaseMetadata, "fileSizeBytes" | "versionCode">,
): Promise<void> {
  const file = new File(apk.fileUri);
  console.info(
    `[PDT Display] APK path exists=${file.exists} antes de abrir instalador build ${metadata.versionCode}`,
  );
  if (
    !file.exists ||
    file.size !== metadata.fileSizeBytes ||
    !apk.fileUri.toLowerCase().endsWith(".apk")
  ) {
    throw new Error("A APK validada não está mais disponível.");
  }
  const contentUri = await FileSystem.getContentUriAsync(file.uri);
  if (!contentUri.startsWith("content://")) {
    throw new Error("A APK não possui uma URI segura para o instalador Android.");
  }
  await IntentLauncher.startActivityAsync(INSTALL_PACKAGE_ACTION, {
    data: contentUri,
    type: APK_MIME_TYPE,
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });
}
