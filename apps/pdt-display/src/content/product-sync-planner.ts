import type { ContentProductListing } from "./content-manifest.ts";

export type LocalProductImage = {
  imghash: string;
  localPath: string;
  sizeBytes: number;
  mimeType: string;
  status: "EXPECTED" | "DOWNLOADING" | "VALIDATED" | "INVALID";
};

export type ProductImageDownload = {
  imghash: string;
  downloadUrl: string;
  sizeBytes: number;
  mimeType: string;
};

export type ProductSyncPlan = {
  reusableImageHashes: string[];
  downloads: ProductImageDownload[];
  pendingBytes: number;
};

export function shouldStageProductSnapshot(
  activeRevision: string | null,
  configuredRevision: string,
): boolean {
  return activeRevision !== configuredRevision;
}

export function isProductSnapshotComplete(
  listings: ContentProductListing[],
  localImages: LocalProductImage[],
): boolean {
  const localByHash = new Map(
    localImages.map((image) => [image.imghash.toLowerCase(), image]),
  );
  return uniqueSnapshotImages(listings).every((expected) => {
    const local = localByHash.get(expected.imghash);
    return (
      local?.status === "VALIDATED" &&
      local.sizeBytes === expected.sizeBytes &&
      local.mimeType === expected.mimeType
    );
  });
}

export function uniqueSnapshotImages(
  listings: ContentProductListing[],
): ProductImageDownload[] {
  const images = new Map<string, ProductImageDownload>();
  for (const listing of listings) {
    for (const product of listing.products) {
      if (
        !product.possuiImagem ||
        !product.imghash ||
        !product.imageDownloadUrl ||
        !product.imageSizeBytes ||
        !product.imageMimeType
      ) {
        continue;
      }
      const current = images.get(product.imghash);
      const image = {
        imghash: product.imghash.toLowerCase(),
        downloadUrl: product.imageDownloadUrl,
        sizeBytes: product.imageSizeBytes,
        mimeType: product.imageMimeType,
      };
      if (
        current &&
        (current.sizeBytes !== image.sizeBytes ||
          current.mimeType !== image.mimeType)
      ) {
        throw new Error(
          `O imghash ${image.imghash} possui metadados conflitantes.`,
        );
      }
      images.set(image.imghash, image);
    }
  }
  return [...images.values()];
}

export function buildProductSyncPlan(
  listings: ContentProductListing[],
  localImages: LocalProductImage[],
): ProductSyncPlan {
  const localByHash = new Map(
    localImages.map((image) => [image.imghash.toLowerCase(), image]),
  );
  const reusableImageHashes: string[] = [];
  const downloads: ProductImageDownload[] = [];
  let pendingBytes = 0;
  for (const image of uniqueSnapshotImages(listings)) {
    const local = localByHash.get(image.imghash);
    if (
      local &&
      (local.sizeBytes !== image.sizeBytes || local.mimeType !== image.mimeType)
    ) {
      throw new Error(
        `O imghash ${image.imghash} mudou de tamanho ou MIME type.`,
      );
    }
    if (
      local?.status === "VALIDATED" &&
      local.sizeBytes === image.sizeBytes &&
      local.mimeType === image.mimeType
    ) {
      reusableImageHashes.push(image.imghash);
    } else {
      downloads.push(image);
      pendingBytes += image.sizeBytes;
    }
  }
  if (!Number.isSafeInteger(pendingBytes)) {
    throw new RangeError(
      "O total de imagens de produtos excede o limite seguro.",
    );
  }
  return { reusableImageHashes, downloads, pendingBytes };
}
