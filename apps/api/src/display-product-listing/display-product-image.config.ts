import { ConfigService } from "@nestjs/config";
import { getStorageLayout } from '../storage/storage-layout';

const MEBIBYTE = 1024 * 1024;

export const PRODUCT_IMAGE_DEFAULTS = Object.freeze({
  cacheTtlSeconds: 24 * 60 * 60,
  requestTimeoutMs: 8_000,
  maxImageBytes: 10 * MEBIBYTE,
  clientCacheSeconds: 60 * 60,
});

export type DisplayProductImageConfig = {
  storagePath: string;
  cacheTtlMs: number;
  requestTimeoutMs: number;
  maxImageBytes: number;
  clientCacheSeconds: number;
};

function positiveSafeInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDisplayProductImageConfig(
  config: ConfigService,
): DisplayProductImageConfig {
  const storagePath = getStorageLayout(config).products;
  const cacheTtlSeconds = positiveSafeInteger(
    config.get("PRODUCT_IMAGE_CACHE_TTL_SECONDS"),
    PRODUCT_IMAGE_DEFAULTS.cacheTtlSeconds,
  );

  return {
    storagePath,
    cacheTtlMs: cacheTtlSeconds * 1_000,
    requestTimeoutMs: positiveSafeInteger(
      config.get("PRODUCT_IMAGE_HTTP_TIMEOUT_MS"),
      PRODUCT_IMAGE_DEFAULTS.requestTimeoutMs,
    ),
    maxImageBytes: positiveSafeInteger(
      config.get("PRODUCT_IMAGE_MAX_BYTES"),
      PRODUCT_IMAGE_DEFAULTS.maxImageBytes,
    ),
    clientCacheSeconds: positiveSafeInteger(
      config.get("PRODUCT_IMAGE_CLIENT_CACHE_SECONDS"),
      PRODUCT_IMAGE_DEFAULTS.clientCacheSeconds,
    ),
  };
}
