import type {
  DisplayConfiguration,
  DisplayWeatherData,
  DisplayWeatherState,
  StoredDisplayWeather,
} from "../display/types";

export const DISPLAY_WEATHER_SYNC_INTERVAL_MS = 15 * 60_000;
export const DISPLAY_WEATHER_STALE_AFTER_MS = 2 * 60 * 60_000;
export const DISPLAY_WEATHER_RETRY_INTERVAL_MS = 15 * 60_000;

export function expectedWeatherLocationKey(
  configuration: DisplayConfiguration,
): string | null {
  return configuration.locationState && configuration.locationCityCode
    ? `${configuration.locationState.trim().toUpperCase()}:${configuration.locationCityCode}`
    : null;
}

export function resolveStoredWeather(
  stored: StoredDisplayWeather | null,
  displayId: string,
  locationKey: string | null,
  now = Date.now(),
): DisplayWeatherState {
  if (
    !stored ||
    !stored.weather ||
    !locationKey ||
    stored.displayId !== displayId ||
    stored.locationKey !== locationKey
  ) {
    return {
      state: "UNAVAILABLE",
      weather: null,
      location: null,
      lastSuccessfulAt: null,
      ageSeconds: null,
    };
  }

  const observedAt = Date.parse(stored.weather.observedAt);
  const ageMs = Number.isFinite(observedAt)
    ? Math.max(0, now - observedAt)
    : NaN;
  const ageSeconds = Number.isFinite(ageMs) ? Math.floor(ageMs / 1_000) : null;
  const location = `${stored.weather.city}/${stored.weather.region}`;
  if (ageSeconds === null || ageMs > DISPLAY_WEATHER_STALE_AFTER_MS) {
    return {
      state: "STALE_HIDDEN",
      weather: null,
      location,
      lastSuccessfulAt: stored.lastSuccessfulAt,
      ageSeconds,
    };
  }

  return {
    state:
      stored.lastAttemptSucceeded && stored.source === "PROVIDER"
        ? "UPDATED"
        : "CACHED",
    weather: stored.weather,
    location,
    lastSuccessfulAt: stored.lastSuccessfulAt,
    ageSeconds,
  };
}

export function weatherSymbol(weather: DisplayWeatherData): string {
  const code = weather.conditionCode;
  if (code === 1000) return weather.isDay ? "☀" : "☾";
  if ([1003, 1006, 1009].includes(code)) return "☁";
  if ([1030, 1135, 1147].includes(code)) return "≋";
  if ([1063, 1150, 1153, 1180, 1183, 1186, 1189, 1192, 1195].includes(code)) {
    return "☂";
  }
  if ([1087, 1273, 1276].includes(code)) return "ϟ";
  if (
    [
      1066, 1069, 1072, 1114, 1117, 1204, 1207, 1210, 1213, 1216, 1219, 1222,
      1225,
    ].includes(code)
  ) {
    return "❄";
  }
  return weather.isDay ? "◉" : "◐";
}
