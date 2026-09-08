import assert from "node:assert/strict";
import { it } from "node:test";

import {
  getServerClockObservation,
  observeServerTime,
} from "../display/server-clock.ts";

it("estima a diferença de relógio pelo ponto médio da requisição", () => {
  const requestStartedAt = Date.parse("2026-09-05T12:00:00.000Z");
  const responseReceivedAt = Date.parse("2026-09-05T12:00:02.000Z");
  observeServerTime(
    "2026-09-05T12:00:03.000Z",
    requestStartedAt,
    responseReceivedAt,
  );
  assert.equal(getServerClockObservation()?.offsetMs, 2_000);
});
