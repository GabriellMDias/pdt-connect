import assert from "node:assert/strict";
import test from "node:test";

import type { StoredDisplayWeather } from "../display/types.ts";
import {
  DISPLAY_WEATHER_STALE_AFTER_MS,
  resolveStoredWeather,
  weatherSymbol,
} from "./display-weather.ts";

const DISPLAY_ID = "10000000-0000-4000-8000-000000000001";
const LOCATION_KEY = "SP:3537907";
const NOW = Date.parse("2026-09-06T12:00:00.000Z");

function stored(
  ageMs: number,
  overrides: Partial<StoredDisplayWeather> = {},
): StoredDisplayWeather {
  return {
    displayId: DISPLAY_ID,
    locationKey: LOCATION_KEY,
    source: "PROVIDER",
    lastSuccessfulAt: new Date(NOW - ageMs).toISOString(),
    lastAttemptAt: new Date(NOW).toISOString(),
    lastAttemptSucceeded: true,
    weather: {
      city: "Pilar do Sul",
      region: "SP",
      temperatureC: 24.4,
      condition: "Céu limpo",
      conditionCode: 1000,
      isDay: true,
      observedAt: new Date(NOW - ageMs).toISOString(),
      fetchedAt: new Date(NOW - ageMs).toISOString(),
    },
    ...overrides,
  };
}

test("reinicialização carrega imediatamente o último clima recente", () => {
  const state = resolveStoredWeather(
    stored(10 * 60_000, { source: "CACHE" }),
    DISPLAY_ID,
    LOCATION_KEY,
    NOW,
  );
  assert.equal(state.state, "CACHED");
  assert.equal(state.weather?.temperatureC, 24.4);
});

test("offline preserva o último clima recente", () => {
  const state = resolveStoredWeather(
    stored(30 * 60_000, { lastAttemptSucceeded: false }),
    DISPLAY_ID,
    LOCATION_KEY,
    NOW,
  );
  assert.equal(state.state, "CACHED");
  assert.ok(state.weather);
});

test("clima acima de duas horas é ocultado sem apagar o snapshot", () => {
  const snapshot = stored(DISPLAY_WEATHER_STALE_AFTER_MS + 1);
  const state = resolveStoredWeather(snapshot, DISPLAY_ID, LOCATION_KEY, NOW);
  assert.equal(state.state, "STALE_HIDDEN");
  assert.equal(state.weather, null);
  assert.equal(snapshot.weather?.city, "Pilar do Sul");
});

test("limite exato de duas horas ainda pode ser exibido", () => {
  const state = resolveStoredWeather(
    stored(DISPLAY_WEATHER_STALE_AFTER_MS),
    DISPLAY_ID,
    LOCATION_KEY,
    NOW,
  );
  assert.ok(state.weather);
});

test("mudança de Cidade/Estado nunca exibe o clima da localização anterior", () => {
  const state = resolveStoredWeather(
    stored(5 * 60_000),
    DISPLAY_ID,
    "SP:3552205",
    NOW,
  );
  assert.equal(state.state, "UNAVAILABLE");
  assert.equal(state.weather, null);
});

test("retorno da conexão volta a marcar consulta direta como atualizada", () => {
  const state = resolveStoredWeather(
    stored(0, { source: "PROVIDER", lastAttemptSucceeded: true }),
    DISPLAY_ID,
    LOCATION_KEY,
    NOW,
  );
  assert.equal(state.state, "UPDATED");
});

test("mapeia condição e dia/noite para símbolos locais", () => {
  const sunny = stored(0).weather!;
  assert.equal(weatherSymbol(sunny), "☀");
  assert.equal(weatherSymbol({ ...sunny, isDay: false }), "☾");
  assert.equal(weatherSymbol({ ...sunny, conditionCode: 1183 }), "☂");
});
