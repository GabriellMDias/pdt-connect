import { ConfigService } from "@nestjs/config";

export const DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS = Object.freeze({
  cacheTtlSeconds: 90,
  imageResolutionConcurrency: 6,
});

export type DisplayProductSnapshotConfig = {
  cacheTtlMs: number;
  imageResolutionConcurrency: number;
};

function positiveSafeInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDisplayProductSnapshotConfig(
  config: ConfigService,
): DisplayProductSnapshotConfig {
  return {
    cacheTtlMs:
      positiveSafeInteger(
        config.get("DISPLAY_PRODUCT_SNAPSHOT_CACHE_TTL_SECONDS"),
        DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS.cacheTtlSeconds,
      ) * 1_000,
    imageResolutionConcurrency: positiveSafeInteger(
      config.get("DISPLAY_PRODUCT_SNAPSHOT_IMAGE_CONCURRENCY"),
      DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS.imageResolutionConcurrency,
    ),
  };
}
