import { Directory, File } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";

import PdtDisplayDeviceHealth from "../../modules/pdt-display-device-health";
import { DISPLAY_STORAGE_PATHS, canAllocate } from "../storage";
import {
  DISPLAY_UPDATE_DIRECTORY_NAME,
  DISPLAY_UPDATE_DOWNLOAD_TIMEOUT_MS,
  DISPLAY_UPDATE_PROGRESS_MIN_INTERVAL_MS,
} from "./constants";
import {
  displayUpdateFilename,
  validateDownloadedArtifact,
} from "./display-update-domain";
import type {
  DisplayReleaseMetadata,
  DownloadedDisplayApk,
} from "./types";

const updateDirectory = new Directory(
  DISPLAY_STORAGE_PATHS.temporary,
  DISPLAY_UPDATE_DIRECTORY_NAME,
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

export async function verifyReadyDisplayApk(
  metadata: DisplayReleaseMetadata,
  fileUri: string,
): Promise<DownloadedDisplayApk | null> {
  ensureUpdateDirectory();
  if (!fileUri.startsWith(updateDirectory.uri) || !fileUri.endsWith(".apk")) {
    return null;
  }
  const file = new File(fileUri);
  try {
    if (!(await validateFile(file, metadata))) return null;
    const contentUri = await FileSystem.getContentUriAsync(file.uri);
    return contentUri.startsWith("content://")
      ? { fileUri: file.uri, contentUri }
      : null;
  } catch {
    return null;
  }
}

export function cleanupDisplayUpdateFiles(
  keepFileUri: string | null = null,
): void {
  ensureUpdateDirectory();
  for (const entry of updateDirectory.list()) {
    if (!(entry instanceof File)) continue;
    const isKeep = keepFileUri === entry.uri;
    if (isKeep) continue;
    deleteFileIfPresent(entry);
  }
}

export async function downloadDisplayApk(params: {
  metadata: DisplayReleaseMetadata;
  onProgress?: (fraction: number) => void;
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
    if (await validateFile(finalFile, params.metadata)) {
      const contentUri = await FileSystem.getContentUriAsync(finalFile.uri);
      return { fileUri: finalFile.uri, contentUri };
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
      params.onProgress?.(
        expected > 0
          ? Math.max(0, Math.min(1, progress.totalBytesWritten / expected))
          : 0,
      );
    },
  );

  let timeout: ReturnType<typeof setTimeout> | null = null;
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

    const actualSha256 = await sha256File(partialFile.uri);
    const failure = validateDownloadedArtifact({
      actualBytes: partialFile.size,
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

    partialFile.move(finalFile);
    const contentUri = await FileSystem.getContentUriAsync(finalFile.uri);
    if (!contentUri.startsWith("content://")) {
      throw new Error("O Android não disponibilizou a APK para instalação.");
    }
    cleanupDisplayUpdateFiles(finalFile.uri);
    params.onProgress?.(1);
    return { fileUri: finalFile.uri, contentUri };
  } catch (error) {
    deleteFileIfPresent(partialFile);
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
