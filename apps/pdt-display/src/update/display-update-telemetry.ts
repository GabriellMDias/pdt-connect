import type { DisplayUpdaterTelemetry } from "./types";

let current: DisplayUpdaterTelemetry = {
  available: false,
  availableVersion: null,
  availableBuild: null,
  state: "IDLE",
  lastError: null,
};

export function setDisplayUpdaterTelemetry(
  next: DisplayUpdaterTelemetry,
): void {
  current = { ...next };
}

export function getDisplayUpdaterTelemetry(): DisplayUpdaterTelemetry {
  return { ...current };
}
