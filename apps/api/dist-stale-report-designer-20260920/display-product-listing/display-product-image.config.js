"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRODUCT_IMAGE_DEFAULTS = void 0;
exports.getDisplayProductImageConfig = getDisplayProductImageConfig;
const path_1 = require("path");
const MEBIBYTE = 1024 * 1024;
exports.PRODUCT_IMAGE_DEFAULTS = Object.freeze({
    cacheTtlSeconds: 24 * 60 * 60,
    requestTimeoutMs: 8_000,
    maxImageBytes: 10 * MEBIBYTE,
    clientCacheSeconds: 60 * 60,
});
function positiveSafeInteger(value, fallback) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
function getDisplayProductImageConfig(config) {
    const displayMediaRoot = config.get("DISPLAY_MEDIA_STORAGE_PATH")?.trim() ||
        "storage/pdt-display-media";
    const storagePath = (0, path_1.resolve)(config.get("PRODUCT_IMAGE_STORAGE_PATH")?.trim() ||
        (0, path_1.join)(displayMediaRoot, "product-images"));
    const cacheTtlSeconds = positiveSafeInteger(config.get("PRODUCT_IMAGE_CACHE_TTL_SECONDS"), exports.PRODUCT_IMAGE_DEFAULTS.cacheTtlSeconds);
    return {
        storagePath,
        cacheTtlMs: cacheTtlSeconds * 1_000,
        requestTimeoutMs: positiveSafeInteger(config.get("PRODUCT_IMAGE_HTTP_TIMEOUT_MS"), exports.PRODUCT_IMAGE_DEFAULTS.requestTimeoutMs),
        maxImageBytes: positiveSafeInteger(config.get("PRODUCT_IMAGE_MAX_BYTES"), exports.PRODUCT_IMAGE_DEFAULTS.maxImageBytes),
        clientCacheSeconds: positiveSafeInteger(config.get("PRODUCT_IMAGE_CLIENT_CACHE_SECONDS"), exports.PRODUCT_IMAGE_DEFAULTS.clientCacheSeconds),
    };
}
//# sourceMappingURL=display-product-image.config.js.map