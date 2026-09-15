import { Directory, File } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";

import PdtDisplayDeviceHealth from "../../modules/pdt-display-device-health";
import { DISPLAY_STORAGE_PATHS, canAllocate } from "../storage";
import {
  DISPLAY_UPDATE_DOWNLOAD_TIMEOUT_MS,
  DISPLAY_UPDATE_PROGRESS_MIN_INTERVAL_MS,
} from "./constants";
import {
  displayUpdateFilename,
  shouldDeleteDisplayUpdateEntry,
  validateDownloadedArtifact,
} from "./display-update-domain";
import type {
  DisplayReleaseMetadata,
  DownloadedDisplayApk,
} from "./types";

const updateDirectory = DISPLAY_STORAGE_PATHS.appUpdates;
const legacyUpdateDirectory = new Directory(
  DISPLAY_STORAGE_PATHS.temporary,
  "app-updates",
);

function ensureUpdateDirectory(): void {
  updateDirectory.create({ idempotent: true, intermediates: true });
}

function deleteFileIfPresent(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    // A próxima limpeza tentará novamente; não compromete o player.
  }
}

function isInsideDirectory(fileUri: string, directory: Directory): boolean {
  const baseUri = directory.uri.endsWith("/")
    ? directory.uri
    : `${directory.uri}/`;
  return fileUri.startsWith(baseUri);
}

function notifyProgress(
  callback: ((fraction: number) => void) | undefined,
  fraction: number,
): void {
  try {
    callback?.(fraction);
  } catch {
    // Estado visual não pode invalidar nem remover uma APK já baixada.
  }
}

function notifyValidating(callback: (() => void) | undefined): void {
  try {
    callback?.();
  } catch {
    // Estado visual não pode invalidar nem remover uma APK já baixada.
  }
}

async function sha256File(uri: string): Promise<string> {
  if (!PdtDisplayDeviceHealth) {
    throw new Error("O cálculo nativo de SHA-256 não está disponível neste build.");
  }
  return (await PdtDisplayDeviceHealth.sha256File(uri)).toLowerCase();
}

async function validateFile(
  file: File,
  metadata: DisplayReleaseMetadata,
): Promise<boolean> {
  if (!file.exists) return false;
  const failure = validateDownloadedArtifact({
    actualBytes: file.size,
    actualSha256: await sha256File(file.uri),
    metadata,
  });
  return failure === null;
}

function isManagedApkUri(fileUri: string): boolean {
  return (
    isInsideDirectory(fileUri, updateDirectory) &&
    fileUri.toLowerCase().endsWith(".apk")
  );
}

export function isReadyDisplayApkAvailable(
  metadata: DisplayReleaseMetadata,
  fileUri: string,
): boolean {
  ensureUpdateDirectory();
  if (!isManagedApkUri(fileUri)) return false;
  try {
    const file = new File(fileUri);
    return file.exists && file.size === metadata.fileSizeBytes;
  } catch {
    return false;
  }
}

export type ReadyDisplayApkInspection =
  | { status: "VALID"; apk: DownloadedDisplayApk }
  | { status: "MISSING" | "INVALID" }
  | { status: "UNAVAILABLE"; error: string };

export async function inspectReadyDisplayApk(
  metadata: DisplayReleaseMetadata,
  fileUri: string,
): Promise<ReadyDisplayApkInspection> {
  ensureUpdateDirectory();
  if (!isManagedApkUri(fileUri)) return { status: "INVALID" };
  const file = new File(fileUri);
  try {
    if (!file.exists) return { status: "MISSING" };
    if (file.size !== metadata.fileSizeBytes) return { status: "INVALID" };
    const actualSha256 = await sha256File(file.uri);
    return actualSha256 === metadata.sha256.toLowerCase()
      ? { status: "VALID", apk: { fileUri: file.uri } }
      : { status: "INVALID" };
  } catch (cause) {
    return {
      status: "UNAVAILABLE",
      error:
        cause instanceof Error
          ? cause.message
          : "Não foi possível validar a APK armazenada.",
    };
  }
}

export async function verifyReadyDisplayApk(
  metadata: DisplayReleaseMetadata,
  fileUri: string,
): Promise<DownloadedDisplayApk | null> {
  const inspection = await inspectReadyDisplayApk(metadata, fileUri);
  return inspection.status === "VALID" ? inspection.apk : null;
}

export function deleteDisplayUpdateFile(fileUri: string): void {
  ensureUpdateDirectory();
  if (
    !isInsideDirectory(fileUri, updateDirectory) &&
    !isInsideDirectory(fileUri, legacyUpdateDirectory)
  ) {
    return;
  }
  deleteFileIfPresent(new File(fileUri));
}

export function cleanupDisplayUpdateFiles(
  keepFileUri: string | null = null,
): void {
  ensureUpdateDirectory();
  const keepFileName =
    keepFileUri && isInsideDirectory(keepFileUri, updateDirectory)
      ? new File(keepFileUri).name
      : null;
  for (const entry of updateDirectory.list()) {
    if (!(entry instanceof File)) continue;
    // A URI devolvida por Directory.list pode ter normalização diferente da
    // URI persistida. Dentro deste diretório dedicado, o nome é a identidade
    // estável e evita apagar a APK que deveria ser preservada.
    if (!shouldDeleteDisplayUpdateEntry(entry.name, keepFileName)) continue;
    deleteFileIfPresent(entry);
  }
  if (legacyUpdateDirectory.exists) {
    for (const entry of legacyUpdateDirectory.list()) {
      if (entry instanceof File) deleteFileIfPresent(entry);
    }
  }
}

export async function downloadDisplayApk(params: {
  metadata: DisplayReleaseMetadata;
  onProgress?: (fraction: number) => void;
  onValidating?: () => void;
}): Promise<DownloadedDisplayApk> {
  ensureUpdateDirectory();
  const allocation = canAllocate(params.metadata.fileSizeBytes);
  if (!allocation.allowed) {
    throw new Error(
      allocation.reason === "INSUFFICIENT_SPACE"
        ? "Não há espaço seguro para baixar esta atualização."
        : "O armazenamento não está disponível para a atualização.",
    );
  }

  const filename = displayUpdateFilename(params.metadata);
  const finalFile = new File(updateDirectory, filename);
  if (finalFile.exists) {
    notifyValidating(params.onValidating);
    if (await validateFile(finalFile, params.metadata)) {
      return { fileUri: finalFile.uri };
    }
    deleteFileIfPresent(finalFile);
  }

  const partialFile = new File(updateDirectory, `${filename}.part`);
  deleteFileIfPresent(partialFile);
  let lastProgressAt = 0;
  const task = FileSystem.createDownloadResumable(
    params.metadata.downloadUrl,
    partialFile.uri,
    {},
    (progress) => {
      const now = Date.now();
      if (now - lastProgressAt < DISPLAY_UPDATE_PROGRESS_MIN_INTERVAL_MS) return;
      lastProgressAt = now;
      const expected = progress.totalBytesExpectedToWrite;
      notifyProgress(
        params.onProgress,
        expected > 0
          ? Math.max(0, Math.min(1, progress.totalBytesWritten / expected))
          : 0,
      );
    },
  );

  let timeout: ReturnType<typeof setTimeout> | null = null;
  let promotedToFinal = false;
  try {
    const result = await Promise.race([
      task.downloadAsync(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          void task
            .pauseAsync()
            .catch(() => undefined)
            .finally(() => {
              reject(
                new Error("O download da atualização excedeu o tempo limite."),
              );
            });
        }, DISPLAY_UPDATE_DOWNLOAD_TIMEOUT_MS);
      }),
    ]);
    if (!result?.uri || !partialFile.exists) {
      throw new Error("A atualização baixada não ficou disponível localmente.");
    }

    partialFile.move(finalFile);
    promotedToFinal = true;
    const completedFile = new File(updateDirectory, filename);
    if (!completedFile.exists) {
      throw new Error("A APK final não ficou disponível após o download.");
    }

    notifyValidating(params.onValidating);
    const actualSha256 = await sha256File(completedFile.uri);
    const failure = validateDownloadedArtifact({
      actualBytes: completedFile.size,
      actualSha256,
      metadata: params.metadata,
    });
    if (failure) {
      throw new Error(
        failure === "size_mismatch"
          ? "O tamanho da atualização baixada não confere."
          : "A assinatura SHA-256 da atualização não confere.",
      );
    }

    console.info(
      `[PDT Display] APK validada build ${params.metadata.versionCode}; path exists=${completedFile.exists}`,
    );
    notifyProgress(params.onProgress, 1);
    return { fileUri: completedFile.uri };
  } catch (error) {
    deleteFileIfPresent(partialFile);
    if (promotedToFinal) deleteFileIfPresent(new File(updateDirectory, filename));
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
