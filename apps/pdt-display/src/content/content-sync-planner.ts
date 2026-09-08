import type { LocalMediaFile } from "../storage";
import {
  uniqueManifestMedia,
  type DisplayContentManifest,
} from "./content-manifest.ts";

export type ContentSyncPlan = {
  reusableMediaIds: string[];
  downloadMediaIds: string[];
  pendingBytes: number;
};

export function buildContentSyncPlan(
  manifest: DisplayContentManifest,
  localMedia: LocalMediaFile[],
): ContentSyncPlan {
  const localById = new Map(localMedia.map((media) => [media.id, media]));
  const reusableMediaIds: string[] = [];
  const downloadMediaIds: string[] = [];
  let pendingBytes = 0;
  for (const media of uniqueManifestMedia(manifest)) {
    const local = localById.get(media.id);
    if (
      local?.status === "VALIDATED" &&
      local.sha256.toLowerCase() === media.sha256.toLowerCase() &&
      local.sizeBytes === media.sizeBytes
    ) {
      reusableMediaIds.push(media.id);
    } else {
      downloadMediaIds.push(media.id);
      pendingBytes += media.sizeBytes;
    }
  }
  if (!Number.isSafeInteger(pendingBytes)) {
    throw new RangeError("O total de bytes pendentes excede o limite seguro.");
  }
  return { reusableMediaIds, downloadMediaIds, pendingBytes };
}

export function reconcileMediaIndexWithManifest(
  manifest: DisplayContentManifest,
  localMedia: LocalMediaFile[],
): LocalMediaFile[] {
  const revisionId = `content-${manifest.revision}`;
  const activeIds = new Set(uniqueManifestMedia(manifest).map((media) => media.id));
  return localMedia.map((media) =>
    activeIds.has(media.id)
      ? {
          ...media,
          status: "VALIDATED" as const,
          revisionIds: [revisionId],
          requiredForOfflineOperation: true,
        }
      : {
          ...media,
          status: "ORPHAN_CANDIDATE" as const,
          revisionIds: media.revisionIds.filter((id) => id !== revisionId),
          requiredForOfflineOperation: false,
        },
  );
}
