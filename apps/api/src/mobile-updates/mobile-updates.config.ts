import { AppReleaseProduct } from "@prisma/client";

const DEFAULT_APK_MAX_BYTES = 512 * 1024 * 1024;

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function releaseUploadMaxBytes(product: AppReleaseProduct): number {
  return positiveInteger(
    product === AppReleaseProduct.PDT_DISPLAY
      ? process.env.DISPLAY_RELEASE_APK_MAX_BYTES
      : process.env.MOBILE_RELEASE_APK_MAX_BYTES,
    DEFAULT_APK_MAX_BYTES,
  );
}
