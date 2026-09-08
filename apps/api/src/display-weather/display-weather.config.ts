import { ConfigService } from "@nestjs/config";

export const DISPLAY_WEATHER_DEFAULTS = Object.freeze({
  cacheTtlMs: 15 * 60_000,
  staleFallbackMs: 2 * 60 * 60_000,
  requestTimeoutMs: 8_000,
});

export type DisplayWeatherConfig = {
  cacheTtlMs: number;
  staleFallbackMs: number;
  requestTimeoutMs: number;
};

function positiveMillisecondsFromSeconds(
  value: unknown,
  fallback: number,
): number {
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds > 0
    ? seconds * 1_000
    : fallback;
}

function positiveInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDisplayWeatherConfig(
  config: ConfigService,
): DisplayWeatherConfig {
  return {
    cacheTtlMs: positiveMillisecondsFromSeconds(
      config.get("DISPLAY_WEATHER_CACHE_TTL_SECONDS"),
      DISPLAY_WEATHER_DEFAULTS.cacheTtlMs,
    ),
    staleFallbackMs: positiveMillisecondsFromSeconds(
      config.get("DISPLAY_WEATHER_STALE_SECONDS"),
      DISPLAY_WEATHER_DEFAULTS.staleFallbackMs,
    ),
    requestTimeoutMs: positiveInteger(
      config.get("DISPLAY_WEATHER_HTTP_TIMEOUT_MS"),
      DISPLAY_WEATHER_DEFAULTS.requestTimeoutMs,
    ),
  };
}
