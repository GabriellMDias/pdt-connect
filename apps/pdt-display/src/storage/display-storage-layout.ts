import { Directory, File, Paths } from "expo-file-system";

import { DisplayStorageError, recordStorageError } from "./storage-errors";
import {
  DEFAULT_STORAGE_POLICY,
  calculateStorageCapacity,
  evaluateStorageAllocation,
  type StorageAllocationDecision,
  type StorageCapacity,
  type StoragePolicy,
} from "./storage-policy";

const root = new Directory(Paths.document, "pdt-display");
const programming = new Directory(root, "programming");
const active = new Directory(programming, "active");
const staging = new Directory(programming, "staging");
const stagingFiles = new Directory(staging, "files");
const media = new Directory(root, "media");
const images = new Directory(media, "images");
const productImages = new Directory(images, "products");
const videos = new Directory(media, "videos");
const temporary = new Directory(root, "temporary");
const appUpdates = new Directory(root, "app-updates");

export const DISPLAY_STORAGE_PATHS = Object.freeze({
  root,
  programming,
  active,
  staging,
  stagingFiles,
  media,
  images,
  productImages,
  videos,
  temporary,
  appUpdates,
});

const persistentDirectories = [
  root,
  programming,
  active,
  staging,
  stagingFiles,
  media,
  images,
  productImages,
  videos,
  temporary,
  appUpdates,
];

function createDirectory(directory: Directory): void {
  directory.create({ idempotent: true, intermediates: true });
}

export type DisplayStorageUsage = {
  appBytes: number;
  imagesBytes: number;
  videosBytes: number;
  temporaryBytes: number;
  productImagesBytes: number;
};

type StorageUsageBucket = "images" | "videos" | "temporary" | null;

function scanStorageUsage(): DisplayStorageUsage {
  const usage: DisplayStorageUsage = {
    appBytes: 0,
    imagesBytes: 0,
    videosBytes: 0,
    temporaryBytes: 0,
    productImagesBytes: 0,
  };

  const walk = (directory: Directory, inherited: StorageUsageBucket) => {
    if (!directory.exists) return;
    let bucket = inherited;
    if (directory.uri === DISPLAY_STORAGE_PATHS.images.uri) bucket = "images";
    if (directory.uri === DISPLAY_STORAGE_PATHS.videos.uri) bucket = "videos";
    if (
      directory.uri === DISPLAY_STORAGE_PATHS.temporary.uri ||
      directory.uri === DISPLAY_STORAGE_PATHS.stagingFiles.uri ||
      directory.uri === DISPLAY_STORAGE_PATHS.appUpdates.uri
    ) {
      bucket = "temporary";
    }

    directory.list().forEach((entry) => {
      if (entry instanceof Directory) {
        walk(entry, bucket);
        return;
      }
      if (!(entry instanceof File)) return;
      usage.appBytes += entry.size;
      if (bucket === "images") usage.imagesBytes += entry.size;
      if (directory.uri === DISPLAY_STORAGE_PATHS.productImages.uri) {
        usage.productImagesBytes += entry.size;
      }
      if (bucket === "videos") usage.videosBytes += entry.size;
      if (bucket === "temporary") usage.temporaryBytes += entry.size;
    });
  };

  walk(DISPLAY_STORAGE_PATHS.root, null);
  return usage;
}

export function initializeDisplayStorage(): void {
  try {
    persistentDirectories.forEach(createDirectory);
  } catch (cause) {
    const error = new DisplayStorageError(
      "STORAGE_WRITE_ERROR",
      "Não foi possível preparar o armazenamento persistente do PDT Display.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

export function clearDisplayContentStorage(): void {
  try {
    for (const directory of [programming, media, temporary]) {
      if (directory.exists) directory.delete();
    }
    initializeDisplayStorage();
  } catch (cause) {
    const error = new DisplayStorageError(
      "STORAGE_WRITE_ERROR",
      "Não foi possível remover o conteúdo do vínculo anterior.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

export function getPersistentAppStorageBytes(): number {
  try {
    initializeDisplayStorage();
    return scanStorageUsage().appBytes;
  } catch (cause) {
    if (cause instanceof DisplayStorageError) throw cause;
    const error = new DisplayStorageError(
      "STORAGE_READ_ERROR",
      "Não foi possível calcular o espaço usado pelo PDT Display.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

export function getTemporaryStorageBytes(): number {
  try {
    initializeDisplayStorage();
    return scanStorageUsage().temporaryBytes;
  } catch (cause) {
    if (cause instanceof DisplayStorageError) throw cause;
    const error = new DisplayStorageError(
      "STORAGE_READ_ERROR",
      "Não foi possível calcular os arquivos temporários do PDT Display.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

export function getDisplayStorageUsage(): DisplayStorageUsage {
  try {
    initializeDisplayStorage();
    return scanStorageUsage();
  } catch (cause) {
    if (cause instanceof DisplayStorageError) throw cause;
    const error = new DisplayStorageError(
      "STORAGE_READ_ERROR",
      "Não foi possível detalhar o armazenamento do PDT Display.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

function readLiveCapacityInput() {
  try {
    initializeDisplayStorage();
    const usage = scanStorageUsage();
    return {
      totalBytes: Paths.totalDiskSpace,
      availableBytes: Paths.availableDiskSpace,
      appStorageBytes: usage.appBytes,
      temporaryBytes: usage.temporaryBytes,
    };
  } catch (cause) {
    const error = new DisplayStorageError(
      "STORAGE_UNAVAILABLE",
      "O armazenamento do dispositivo não está disponível.",
      { cause },
    );
    recordStorageError(error);
    throw error;
  }
}

export function getStorageCapacity(
  policy: StoragePolicy = DEFAULT_STORAGE_POLICY,
): StorageCapacity {
  const capacity = calculateStorageCapacity(readLiveCapacityInput(), policy);
  if (!capacity) {
    const error = new DisplayStorageError(
      "STORAGE_UNAVAILABLE",
      "O Android retornou métricas de armazenamento inválidas.",
    );
    recordStorageError(error);
    throw error;
  }
  return capacity;
}

export function canAllocate(
  bytesRequired: number,
  policy: StoragePolicy = DEFAULT_STORAGE_POLICY,
): StorageAllocationDecision {
  let decision: StorageAllocationDecision;
  try {
    decision = evaluateStorageAllocation(
      readLiveCapacityInput(),
      bytesRequired,
      policy,
    );
  } catch (cause) {
    const error =
      cause instanceof DisplayStorageError
        ? cause
        : new DisplayStorageError(
            "STORAGE_UNAVAILABLE",
            "Não foi possível verificar o espaço para a futura mídia.",
            { cause },
          );
    recordStorageError(error);
    return evaluateStorageAllocation(
      {
        totalBytes: null,
        availableBytes: null,
        appStorageBytes: null,
        temporaryBytes: null,
      },
      bytesRequired,
      policy,
    );
  }

  if (!decision.allowed) {
    const code =
      decision.reason === "INSUFFICIENT_SPACE"
        ? "INSUFFICIENT_SPACE"
        : decision.reason === "INVALID_BYTES_REQUIRED"
          ? "INVALID_ALLOCATION_REQUEST"
          : "STORAGE_UNAVAILABLE";
    const message =
      code === "INSUFFICIENT_SPACE"
        ? "Não há espaço seguro para iniciar a alocação solicitada."
        : code === "INVALID_ALLOCATION_REQUEST"
          ? "O tamanho solicitado para alocação é inválido."
          : "O armazenamento do dispositivo não está disponível.";
    recordStorageError(new DisplayStorageError(code, message));
  }

  return decision;
}

export function contentAddressedMediaPath(
  type: "IMAGE" | "VIDEO",
  sha256: string,
): string {
  if (!/^[a-f0-9]{64}$/i.test(sha256)) {
    const error = new DisplayStorageError(
      "INVALID_TEMPORARY_FILE",
      "O hash SHA-256 informado para a mídia é inválido.",
    );
    recordStorageError(error);
    throw error;
  }

  const parent =
    type === "IMAGE"
      ? DISPLAY_STORAGE_PATHS.images
      : DISPLAY_STORAGE_PATHS.videos;
  return new File(parent, sha256.toLowerCase()).uri;
}

export function contentAddressedProductImagePath(imghash: string): string {
  if (!/^[a-f0-9]{32,128}$/i.test(imghash)) {
    const error = new DisplayStorageError(
      "INVALID_TEMPORARY_FILE",
      "O imghash informado para a imagem do produto é inválido.",
    );
    recordStorageError(error);
    throw error;
  }
  return new File(DISPLAY_STORAGE_PATHS.productImages, imghash.toLowerCase())
    .uri;
}
