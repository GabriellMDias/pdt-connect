import { File } from "expo-file-system";

import PdtDisplayDeviceHealth from "../../modules/pdt-display-device-health";
import { ENV } from "../config/env";
import { getDisplayContentManifest } from "../display/display-api";
import { getServerClockObservation } from "../display/server-clock";
import type {
  DisplayHeartbeatTelemetry,
  DisplayRelevantError,
  LinkedDisplayCredential,
} from "../display/types";
import {
  DISPLAY_STORAGE_PATHS,
  DisplayStorageError,
  activateValidatedStaging,
  beginStagingRevision,
  canAllocate,
  clearDisplayContentStorage,
  contentAddressedMediaPath,
  contentAddressedProductImagePath,
  markStagingValidated,
  planSafeCleanup,
  recordStorageError,
  type LocalMediaFile,
} from "../storage";
import {
  deleteFileIfPresent,
  loadContentDiagnostics,
  loadManifest,
  loadMediaIndex,
  loadProgrammingState,
  saveContentDiagnostics,
  saveManifest,
  saveMediaIndex,
  saveProgrammingState,
  type PersistedContentDiagnostics,
} from "./content-store";
import {
  uniqueManifestMedia,
  type ContentMedia,
  type DisplayContentManifest,
} from "./content-manifest";
import { publishActiveContent } from "./content-activation";
import {
  buildContentSyncPlan,
  reconcileMediaIndexWithManifest,
} from "./content-sync-planner";
import { eligiblePlaylists, findNextScheduleChange } from "./schedule";
import { loadPlayerTelemetry } from "../player/player-telemetry";
import {
  activateProductSnapshot,
  cleanupOrphanedProductImages,
  clearProductDatabase,
  loadActiveProductSnapshot,
  loadLocalProductImages,
  loadProductSyncDiagnostics,
  markProductImageDownloading,
  markProductImageInvalid,
  markProductImageValidated,
  saveProductSyncProgress,
  stageProductSnapshot,
} from "./product-database";
import {
  buildProductSyncPlan,
  isProductSnapshotComplete,
  shouldStageProductSnapshot,
  type LocalProductImage,
  type ProductImageDownload,
} from "./product-sync-planner";

export type ContentSynchronizationResult = {
  revision: number;
  changed: boolean;
  downloadedMediaCount: number;
  reusedMediaCount: number;
  downloadedProductImageCount: number;
  reusedProductImageCount: number;
};

export async function synchronizeDisplayContent(
  credential: LinkedDisplayCredential,
): Promise<ContentSynchronizationResult> {
  const initialState = await loadProgrammingState();
  const [activeManifest, indexedMedia, activeProducts] = await Promise.all([
    loadManifest("active", initialState.active?.revision, credential.displayId),
    loadMediaIndex(),
    loadActiveProductSnapshot(),
  ]);
  const activeIsComplete = Boolean(
    initialState.active &&
      activeManifest &&
      initialState.active.mediaIds.every((mediaId) => {
        const indexed = indexedMedia.find((media) => media.id === mediaId);
        if (!indexed || indexed.status !== "VALIDATED") return false;
        const file = new File(indexed.localPath);
        return file.exists && file.size === indexed.sizeBytes;
      }),
  );
  const verifiedProductImages = activeProducts
    ? await verifiedLocalProductImages(await loadLocalProductImages())
    : [];
  const activeProductsAreComplete = Boolean(
    activeProducts &&
      isProductSnapshotComplete(activeProducts.listings, verifiedProductImages),
  );
  const response = await getDisplayContentManifest(
    credential,
    activeIsComplete ? (initialState.active?.revision ?? null) : null,
    activeProductsAreComplete ? (activeProducts?.revision ?? null) : null,
  );
  let diagnostics = await loadContentDiagnostics();
  diagnostics = {
    ...diagnostics,
    configuredRevision: response.revision,
    associatedPlaylistCount: response.upToDate
      ? diagnostics.associatedPlaylistCount
      : response.playlists.length,
  };
  saveContentDiagnostics(diagnostics);

  if (response.upToDate) {
    if (!activeManifest) {
      throw new Error(
        "A API confirmou uma revisão inexistente no armazenamento local.",
      );
    }
    const reconciledMedia = reconcileMediaIndexWithManifest(
      activeManifest,
      indexedMedia,
    );
    saveMediaIndex(reconciledMedia);
    await publishActiveContent(activeManifest);
    await cleanupOrphanedMedia(initialState, reconciledMedia);
    const synchronizedAt = new Date().toISOString();
    saveContentDiagnostics({
      ...diagnostics,
      lastSuccessfulSyncAt: synchronizedAt,
      pendingDownloadCount: 0,
      pendingDownloadBytes: 0,
      insufficientStorage: false,
      storageError: null,
    });
    return {
      revision: response.revision,
      changed: false,
      downloadedMediaCount: 0,
      reusedMediaCount: initialState.active?.mediaIds.length ?? 0,
      downloadedProductImageCount: 0,
      reusedProductImageCount: (await loadProductSyncDiagnostics()).imageCount,
    };
  }

  if (initialState.active && response.revision < initialState.active.revision) {
    throw new Error(
      "A API retornou uma revisão de conteúdo anterior à ACTIVE.",
    );
  }

  return installManifest(
    credential,
    response,
    initialState,
    activeProducts,
    diagnostics,
  );
}

async function installManifest(
  credential: LinkedDisplayCredential,
  manifest: DisplayContentManifest,
  initialState: Awaited<ReturnType<typeof loadProgrammingState>>,
  activeProducts: Awaited<ReturnType<typeof loadActiveProductSnapshot>>,
  diagnostics: PersistedContentDiagnostics,
): Promise<ContentSynchronizationResult> {
  const revisionId = `content-${manifest.revision}`;
  const expectedMedia = uniqueManifestMedia(manifest);
  let localMedia = await verifiedLocalMedia(await loadMediaIndex());
  const syncPlan = buildContentSyncPlan(manifest, localMedia);
  const productsAreAvailable =
    manifest.productsAvailable &&
    manifest.productsRevision !== null &&
    manifest.productListings !== null;
  const shouldInstallProducts =
    productsAreAvailable &&
    shouldStageProductSnapshot(
      activeProducts?.revision ?? null,
      manifest.productsRevision!,
    );
  let localProductImages: LocalProductImage[] = [];
  let productSyncPlan = {
    reusableImageHashes: [] as string[],
    downloads: [] as ProductImageDownload[],
    pendingBytes: 0,
  };
  if (productsAreAvailable) {
    localProductImages = await verifiedLocalProductImages(
      await loadLocalProductImages(),
    );
    productSyncPlan = buildProductSyncPlan(
      manifest.productListings!,
      localProductImages,
    );
    if (shouldInstallProducts) {
      await stageProductSnapshot(
        manifest.productsRevision!,
        manifest.productsGeneratedAt,
        manifest.productListings!,
      );
    }
    await saveProductSyncProgress({
      configuredRevision: manifest.productsRevision!,
      pendingImageDownloads: productSyncPlan.downloads.length,
      pendingImageBytes: productSyncPlan.pendingBytes,
    });
  }
  let state = beginStagingRevision(initialState, {
    id: revisionId,
    revision: manifest.revision,
    mediaIds: expectedMedia.map((media) => media.id),
  });
  saveManifest("staging", manifest);
  saveProgrammingState(state);

  diagnostics = {
    ...diagnostics,
    configuredRevision: manifest.revision,
    associatedPlaylistCount: manifest.playlists.length,
    pendingDownloadCount: syncPlan.downloadMediaIds.length,
    pendingDownloadBytes: syncPlan.pendingBytes,
    insufficientStorage: false,
    storageError: null,
  };
  saveContentDiagnostics(diagnostics);

  let productPendingCount = productSyncPlan.downloads.length;
  let productPendingBytes = productSyncPlan.pendingBytes;
  const totalPendingBytes =
    syncPlan.pendingBytes + productSyncPlan.pendingBytes;
  if (!Number.isSafeInteger(totalPendingBytes)) {
    const error = new DisplayStorageError(
      "INVALID_ALLOCATION_REQUEST",
      "O total pendente excede o limite seguro de armazenamento.",
    );
    await persistProductSynchronizationFailure(
      productsAreAvailable,
      manifest.productsRevision,
      productPendingCount,
      productPendingBytes,
      error,
    );
    throw error;
  }
  if (totalPendingBytes > 0) {
    const allocation = canAllocate(totalPendingBytes);
    if (!allocation.allowed) {
      const error = new DisplayStorageError(
        allocation.reason === "INSUFFICIENT_SPACE"
          ? "INSUFFICIENT_SPACE"
          : "STORAGE_UNAVAILABLE",
        allocation.reason === "INSUFFICIENT_SPACE"
          ? `Espaço seguro insuficiente para ${totalPendingBytes} bytes de conteúdo.`
          : "Não foi possível consultar o armazenamento para sincronizar conteúdo.",
      );
      recordStorageError(error);
      saveContentDiagnostics({
        ...diagnostics,
        insufficientStorage: allocation.reason === "INSUFFICIENT_SPACE",
        storageError: error.message,
      });
      await persistProductSynchronizationFailure(
        productsAreAvailable,
        manifest.productsRevision,
        productPendingCount,
        productPendingBytes,
        error,
      );
      throw error;
    }
  }

  const mediaById = new Map(expectedMedia.map((media) => [media.id, media]));
  let pendingBytes = syncPlan.pendingBytes;
  let pendingCount = syncPlan.downloadMediaIds.length;
  try {
    for (const mediaId of syncPlan.downloadMediaIds) {
      const media = mediaById.get(mediaId)!;
      const allocation = canAllocate(media.sizeBytes);
      if (!allocation.allowed) {
        throw new DisplayStorageError(
          allocation.reason === "INSUFFICIENT_SPACE"
            ? "INSUFFICIENT_SPACE"
            : "STORAGE_UNAVAILABLE",
          `O download de ${media.originalName} não possui espaço seguro disponível.`,
        );
      }
      const temporary = new File(
        DISPLAY_STORAGE_PATHS.stagingFiles,
        `${media.sha256}.download`,
      );
      if (temporary.exists) temporary.delete();
      const downloaded = await File.downloadFileAsync(
        `${ENV.API_URL}${media.downloadUrl}`,
        temporary,
        {
          headers: { Authorization: `Bearer ${credential.deviceToken}` },
          idempotent: true,
        },
      );
      await assertDownloadedMedia(downloaded, media);
      const localPath = contentAddressedMediaPath(media.type, media.sha256);
      deleteFileIfPresent(localPath);
      downloaded.move(new File(localPath));
      localMedia = [
        ...localMedia.filter((item) => item.id !== media.id),
        toLocalMedia(media, localPath, revisionId),
      ];
      saveMediaIndex(localMedia);
      pendingCount -= 1;
      pendingBytes -= media.sizeBytes;
      diagnostics = {
        ...diagnostics,
        pendingDownloadCount: pendingCount,
        pendingDownloadBytes: pendingBytes,
      };
      saveContentDiagnostics(diagnostics);
    }

    for (const image of productSyncPlan.downloads) {
      const allocation = canAllocate(image.sizeBytes);
      if (!allocation.allowed) {
        throw new DisplayStorageError(
          allocation.reason === "INSUFFICIENT_SPACE"
            ? "INSUFFICIENT_SPACE"
            : "STORAGE_UNAVAILABLE",
          `A imagem ${image.imghash} não possui espaço seguro disponível.`,
        );
      }
      await markProductImageDownloading(image.imghash);
      const temporary = new File(
        DISPLAY_STORAGE_PATHS.stagingFiles,
        `product-${image.imghash}.download`,
      );
      if (temporary.exists) temporary.delete();
      try {
        const downloaded = await File.downloadFileAsync(
          `${ENV.API_URL}${image.downloadUrl}`,
          temporary,
          {
            headers: { Authorization: `Bearer ${credential.deviceToken}` },
            idempotent: true,
          },
        );
        assertDownloadedProductImage(downloaded, image);
        const localPath = contentAddressedProductImagePath(image.imghash);
        deleteFileIfPresent(localPath);
        downloaded.move(new File(localPath));
        await markProductImageValidated(image.imghash);
      } catch (cause) {
        await markProductImageInvalid(image.imghash).catch(() => undefined);
        throw cause;
      }
      productPendingCount -= 1;
      productPendingBytes -= image.sizeBytes;
      await saveProductSyncProgress({
        configuredRevision: manifest.productsRevision!,
        pendingImageDownloads: productPendingCount,
        pendingImageBytes: productPendingBytes,
      });
    }

    state = markStagingValidated(state, localMedia);
    if (state.staging?.validationStatus !== "VALIDATED") {
      throw new DisplayStorageError(
        "INVALID_TEMPORARY_FILE",
        "A revisão STAGING não ficou completamente válida.",
      );
    }
    if (productsAreAvailable) {
      const verifiedImages = await verifiedLocalProductImages(
        await loadLocalProductImages(),
      );
      if (
        !isProductSnapshotComplete(manifest.productListings!, verifiedImages)
      ) {
        throw new DisplayStorageError(
          "INVALID_TEMPORARY_FILE",
          "O snapshot STAGING de produtos possui imagens ausentes ou inválidas.",
        );
      }
    }
    saveProgrammingState(state);
    saveManifest("active", manifest);
    if (shouldInstallProducts) {
      await activateProductSnapshot(manifest.productsRevision!);
    }
    state = activateValidatedStaging(state);
    saveProgrammingState(state);

    localMedia = reconcileMediaIndexWithManifest(manifest, localMedia);
    // Persiste a classificação antes da limpeza. Caso a mídia ainda esteja em
    // reprodução, ela permanece como candidata a órfã para a próxima passagem.
    saveMediaIndex(localMedia);
    await publishActiveContent(manifest);
    localMedia = await cleanupOrphanedMedia(state, localMedia);
    if (productsAreAvailable) await cleanupOrphanedProductImages();

    const synchronizedAt = new Date().toISOString();
    saveContentDiagnostics({
      ...diagnostics,
      lastSuccessfulSyncAt: synchronizedAt,
      pendingDownloadCount: 0,
      pendingDownloadBytes: 0,
      insufficientStorage: false,
      storageError: null,
      lastDownloadError: null,
    });
    if (productsAreAvailable) {
      await saveProductSyncProgress({
        configuredRevision: manifest.productsRevision!,
        pendingImageDownloads: 0,
        pendingImageBytes: 0,
        lastSuccessfulSyncAt: synchronizedAt,
        lastError: null,
      });
    }
    return {
      revision: manifest.revision,
      changed: true,
      downloadedMediaCount: syncPlan.downloadMediaIds.length,
      reusedMediaCount: syncPlan.reusableMediaIds.length,
      downloadedProductImageCount: productSyncPlan.downloads.length,
      reusedProductImageCount: productSyncPlan.reusableImageHashes.length,
    };
  } catch (cause) {
    const error = toDownloadError(cause);
    saveContentDiagnostics({
      ...diagnostics,
      pendingDownloadCount: pendingCount,
      pendingDownloadBytes: pendingBytes,
      insufficientStorage:
        cause instanceof DisplayStorageError &&
        cause.code === "INSUFFICIENT_SPACE",
      storageError:
        cause instanceof DisplayStorageError &&
        cause.code === "INSUFFICIENT_SPACE"
          ? cause.message
          : diagnostics.storageError,
      lastDownloadError: error,
    });
    if (productsAreAvailable) {
      await saveProductSyncProgress({
        configuredRevision: manifest.productsRevision!,
        pendingImageDownloads: productPendingCount,
        pendingImageBytes: productPendingBytes,
        lastError: error,
      }).catch(() => undefined);
    }
    throw cause;
  }
}

async function persistProductSynchronizationFailure(
  shouldInstallProducts: boolean,
  revision: string | null,
  pendingImageDownloads: number,
  pendingImageBytes: number,
  cause: unknown,
): Promise<void> {
  if (!shouldInstallProducts || !revision) return;
  await saveProductSyncProgress({
    configuredRevision: revision,
    pendingImageDownloads,
    pendingImageBytes,
    lastError: toDownloadError(cause),
  }).catch(() => undefined);
}

async function cleanupOrphanedMedia(
  state: Awaited<ReturnType<typeof loadProgrammingState>>,
  media: LocalMediaFile[],
): Promise<LocalMediaFile[]> {
  const currentMediaId = (await loadPlayerTelemetry()).current?.mediaId ?? null;
  const cleanup = planSafeCleanup({ state, media, temporaryFiles: [] });
  const removableIds = cleanup.removableMediaIds.filter(
    (mediaId) => mediaId !== currentMediaId,
  );
  for (const mediaId of removableIds) {
    const orphan = media.find((item) => item.id === mediaId);
    if (orphan) deleteFileIfPresent(orphan.localPath);
  }
  const remaining = media.filter((item) => !removableIds.includes(item.id));
  if (remaining.length !== media.length) saveMediaIndex(remaining);
  return remaining;
}

export async function collectContentTelemetry(
  displayId: string,
): Promise<DisplayHeartbeatTelemetry["content"]> {
  const [state, diagnostics, indexedMedia, products] = await Promise.all([
    loadProgrammingState(),
    loadContentDiagnostics(),
    loadMediaIndex(),
    loadProductSyncDiagnostics(),
  ]);
  const manifest = await loadManifest(
    "active",
    state.active?.revision,
    displayId,
  );
  const media = indexedMedia.filter(
    (item) =>
      item.status === "VALIDATED" &&
      new File(item.localPath).exists &&
      new File(item.localPath).size === item.sizeBytes,
  );
  const now = new Date();
  const active = manifest ? eligiblePlaylists(manifest, now) : [];
  const clock = getServerClockObservation();
  return {
    configuredRevision: diagnostics.configuredRevision,
    activeRevision: state.active?.revision ?? null,
    lastSuccessfulSyncAt: diagnostics.lastSuccessfulSyncAt,
    associatedPlaylistCount: diagnostics.associatedPlaylistCount,
    localPlaylistCount: manifest?.playlists.length ?? 0,
    activePlaylistIds: active.map((playlist) => playlist.playlistId),
    nextScheduleChangeAt: manifest
      ? findNextScheduleChange(manifest, now)
      : null,
    timeZone: manifest?.timeZone ?? null,
    observedAt: now.toISOString(),
    serverClockOffsetMs: clock?.offsetMs ?? null,
    pendingDownloadCount: diagnostics.pendingDownloadCount,
    pendingDownloadBytes: diagnostics.pendingDownloadBytes,
    insufficientStorage: diagnostics.insufficientStorage,
    storageError: diagnostics.storageError,
    lastDownloadError: diagnostics.lastDownloadError,
    localImageCount: media.filter((item) => item.type === "IMAGE").length,
    localVideoCount: media.filter((item) => item.type === "VIDEO").length,
    localMediaBytes: media.reduce((total, item) => total + item.sizeBytes, 0),
    products: {
      configuredRevision: products.configuredRevision,
      activeRevision: products.activeRevision,
      storedListingCount: products.storedListingCount,
      productCount: products.productCount,
      imageCount: products.imageCount,
      imageBytes: products.imageBytes,
      pendingImageDownloads: products.pendingImageDownloads,
      pendingImageBytes: products.pendingImageBytes,
      lastSuccessfulSyncAt: products.lastSuccessfulSyncAt,
      lastError: products.lastError,
    },
  };
}

export async function clearContentSynchronization(): Promise<void> {
  clearDisplayContentStorage();
  await clearProductDatabase();
}

async function verifiedLocalMedia(
  media: LocalMediaFile[],
): Promise<LocalMediaFile[]> {
  const verified: LocalMediaFile[] = [];
  for (const item of media) {
    const file = new File(item.localPath);
    if (
      item.status === "VALIDATED" &&
      file.exists &&
      file.size === item.sizeBytes &&
      (await sha256File(file.uri)) === item.sha256.toLowerCase()
    ) {
      verified.push(item);
    }
  }
  saveMediaIndex(verified);
  return verified;
}

async function assertDownloadedMedia(
  file: { exists: boolean; size: number; uri: string },
  media: ContentMedia,
) {
  if (!file.exists || file.size !== media.sizeBytes) {
    throw new DisplayStorageError(
      "INVALID_TEMPORARY_FILE",
      `O tamanho recebido para ${media.originalName} é inválido.`,
    );
  }
  const hash = await sha256File(file.uri);
  if (hash !== media.sha256.toLowerCase()) {
    throw new DisplayStorageError(
      "INVALID_TEMPORARY_FILE",
      `O hash recebido para ${media.originalName} é inválido.`,
    );
  }
}

function assertDownloadedProductImage(
  file: { exists: boolean; size: number },
  image: ProductImageDownload,
): void {
  if (!file.exists || file.size !== image.sizeBytes) {
    throw new DisplayStorageError(
      "INVALID_TEMPORARY_FILE",
      `O tamanho recebido para a imagem ${image.imghash} é inválido.`,
    );
  }
}

async function verifiedLocalProductImages(
  images: LocalProductImage[],
): Promise<LocalProductImage[]> {
  const verified: LocalProductImage[] = [];
  for (const image of images) {
    const file = new File(image.localPath);
    if (
      image.status === "VALIDATED" &&
      file.exists &&
      file.size === image.sizeBytes
    ) {
      verified.push(image);
    } else if (image.status === "VALIDATED") {
      await markProductImageInvalid(image.imghash);
    }
  }
  return verified;
}

async function sha256File(uri: string): Promise<string> {
  if (!PdtDisplayDeviceHealth) {
    throw new DisplayStorageError(
      "STORAGE_READ_ERROR",
      "O cálculo nativo de SHA-256 não está disponível neste build.",
    );
  }
  return (await PdtDisplayDeviceHealth.sha256File(uri)).toLowerCase();
}

function toLocalMedia(
  media: ContentMedia,
  localPath: string,
  revisionId: string,
): LocalMediaFile {
  return {
    id: media.id,
    type: media.type,
    sizeBytes: media.sizeBytes,
    sha256: media.sha256.toLowerCase(),
    localPath,
    status: "VALIDATED",
    revisionIds: [revisionId],
    requiredForOfflineOperation: false,
  };
}

function toDownloadError(cause: unknown): DisplayRelevantError {
  const structured =
    typeof cause === "object" && cause !== null
      ? (cause as { code?: unknown; message?: unknown })
      : null;
  return {
    code:
      typeof structured?.code === "string"
        ? structured.code.slice(0, 80)
        : "content_download_failed",
    message: (cause instanceof Error
      ? cause.message
      : "Falha no download de conteúdo."
    )
      .replace(/\s+/g, " ")
      .slice(0, 500),
    occurredAt: new Date().toISOString(),
  };
}
