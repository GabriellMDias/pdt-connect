import { useEffect, useState } from "react";

import { getDisplayWeather } from "../display/display-api";
import {
  clearStoredDisplayWeather,
  getStoredDisplayWeather,
  saveStoredDisplayWeather,
} from "../display/display-storage";
import type {
  DisplayConfiguration,
  DisplayWeatherState,
  LinkedDisplayCredential,
  StoredDisplayWeather,
} from "../display/types";
import {
  DISPLAY_WEATHER_RETRY_INTERVAL_MS,
  DISPLAY_WEATHER_STALE_AFTER_MS,
  DISPLAY_WEATHER_SYNC_INTERVAL_MS,
  expectedWeatherLocationKey,
  resolveStoredWeather,
} from "./display-weather";

const EMPTY_WEATHER: DisplayWeatherState = {
  state: "UNAVAILABLE",
  weather: null,
  location: null,
  lastSuccessfulAt: null,
  ageSeconds: null,
};

export function useDisplayWeather(
  credential: LinkedDisplayCredential,
  configuration: DisplayConfiguration,
): DisplayWeatherState {
  const [weather, setWeather] = useState<DisplayWeatherState>(EMPTY_WEATHER);
  const locationKey = expectedWeatherLocationKey(configuration);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastStored: StoredDisplayWeather | null = null;

    const schedule = (milliseconds: number, callback: () => void) => {
      timer = setTimeout(callback, milliseconds);
    };

    const publish = (stored: StoredDisplayWeather | null) => {
      if (!active) return;
      lastStored = stored;
      setWeather(
        resolveStoredWeather(
          stored,
          credential.displayId,
          locationKey,
          Date.now(),
        ),
      );
    };

    async function synchronize() {
      if (!locationKey) {
        publish(null);
        return;
      }
      try {
        const response = await getDisplayWeather(credential);
        if (!active) return;
        if (response.locationKey !== locationKey) {
          throw new Error("A API retornou clima de outra localização.");
        }
        const now = new Date().toISOString();
        const stored: StoredDisplayWeather = {
          displayId: credential.displayId,
          locationKey,
          weather: response.weather,
          source: response.source,
          lastSuccessfulAt: now,
          lastAttemptAt: now,
          lastAttemptSucceeded: true,
        };
        await saveStoredDisplayWeather(stored);
        publish(stored);
        schedule(DISPLAY_WEATHER_SYNC_INTERVAL_MS, () => void synchronize());
      } catch {
        if (!active) return;
        const now = new Date().toISOString();
        const failed = lastStored
          ? {
              ...lastStored,
              lastAttemptAt: now,
              lastAttemptSucceeded: false,
            }
          : null;
        if (failed)
          await saveStoredDisplayWeather(failed).catch(() => undefined);
        publish(failed);
        schedule(DISPLAY_WEATHER_RETRY_INTERVAL_MS, () => void synchronize());
      }
    }

    async function bootstrap() {
      const stored = await getStoredDisplayWeather().catch(() => null);
      if (!active) return;
      if (
        stored &&
        (stored.displayId !== credential.displayId ||
          stored.locationKey !== locationKey)
      ) {
        await clearStoredDisplayWeather().catch(() => undefined);
        publish(null);
      } else {
        publish(stored);
      }
      void synchronize();
    }

    void bootstrap();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [credential.deviceToken, credential.displayId, locationKey]);

  useEffect(() => {
    if (!weather.weather) return;
    const staleAt =
      Date.parse(weather.weather.observedAt) + DISPLAY_WEATHER_STALE_AFTER_MS;
    const delay = staleAt - Date.now();
    if (delay <= 0) return;
    const timer = setTimeout(() => {
      setWeather((current) =>
        current.weather
          ? {
              ...current,
              state: "STALE_HIDDEN",
              weather: null,
              ageSeconds: Math.floor(
                (Date.now() - Date.parse(current.weather.observedAt)) / 1_000,
              ),
            }
          : current,
      );
    }, delay + 250);
    return () => clearTimeout(timer);
  }, [weather.weather]);

  return weather;
}
