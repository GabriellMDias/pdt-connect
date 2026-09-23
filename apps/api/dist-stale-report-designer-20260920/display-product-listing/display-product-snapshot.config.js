"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS = void 0;
exports.getDisplayProductSnapshotConfig = getDisplayProductSnapshotConfig;
exports.DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS = Object.freeze({
    cacheTtlSeconds: 90,
    imageResolutionConcurrency: 6,
});
function positiveSafeInteger(value, fallback) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
function getDisplayProductSnapshotConfig(config) {
    return {
        cacheTtlMs: positiveSafeInteger(config.get("DISPLAY_PRODUCT_SNAPSHOT_CACHE_TTL_SECONDS"), exports.DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS.cacheTtlSeconds) * 1_000,
        imageResolutionConcurrency: positiveSafeInteger(config.get("DISPLAY_PRODUCT_SNAPSHOT_IMAGE_CONCURRENCY"), exports.DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS.imageResolutionConcurrency),
    };
}
//# sourceMappingURL=display-product-snapshot.config.js.map