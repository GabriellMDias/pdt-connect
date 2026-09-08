export type ServerClockObservation = {
  serverTime: string;
  observedAt: string;
  offsetMs: number;
};

let latestObservation: ServerClockObservation | null = null;

export function observeServerTime(
  serverTime: unknown,
  requestStartedAtMs: number,
  responseReceivedAtMs: number,
): void {
  if (typeof serverTime !== "string") return;
  const parsed = Date.parse(serverTime);
  if (!Number.isFinite(parsed)) return;
  const midpoint =
    requestStartedAtMs + (responseReceivedAtMs - requestStartedAtMs) / 2;
  const rawOffset = Math.round(parsed - midpoint);
  const offsetMs = Math.max(-2_147_483_647, Math.min(2_147_483_647, rawOffset));
  if (!Number.isSafeInteger(offsetMs)) return;
  latestObservation = {
    serverTime,
    observedAt: new Date(responseReceivedAtMs).toISOString(),
    offsetMs,
  };
}

export function getServerClockObservation(): ServerClockObservation | null {
  return latestObservation;
}
