"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DISPLAY_WEATHER_DEFAULTS = void 0;
exports.getDisplayWeatherConfig = getDisplayWeatherConfig;
exports.DISPLAY_WEATHER_DEFAULTS = Object.freeze({
    cacheTtlMs: 15 * 60_000,
    staleFallbackMs: 2 * 60 * 60_000,
    requestTimeoutMs: 8_000,
});
function positiveMillisecondsFromSeconds(value, fallback) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) && seconds > 0
        ? seconds * 1_000
        : fallback;
}
function positiveInteger(value, fallback) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
function getDisplayWeatherConfig(config) {
    return {
        cacheTtlMs: positiveMillisecondsFromSeconds(config.get("DISPLAY_WEATHER_CACHE_TTL_SECONDS"), exports.DISPLAY_WEATHER_DEFAULTS.cacheTtlMs),
        staleFallbackMs: positiveMillisecondsFromSeconds(config.get("DISPLAY_WEATHER_STALE_SECONDS"), exports.DISPLAY_WEATHER_DEFAULTS.staleFallbackMs),
        requestTimeoutMs: positiveInteger(config.get("DISPLAY_WEATHER_HTTP_TIMEOUT_MS"), exports.DISPLAY_WEATHER_DEFAULTS.requestTimeoutMs),
    };
}
//# sourceMappingURL=display-weather.config.js.map