import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequestQueue } from "./request-queue";

test("dashboard-wide queue limits concurrency and skips aborted waiting requests", async () => {
  const queue = createRequestQueue(2);
  let running = 0;
  let maximum = 0;
  const release: Array<() => void> = [];
  const request = () =>
    new Promise<number>((resolve) => {
      running++;
      maximum = Math.max(maximum, running);
      release.push(() => {
        running--;
        resolve(1);
      });
    });
  const first = queue(new AbortController().signal, request);
  const second = queue(new AbortController().signal, request);
  const cancelled = new AbortController();
  const third = queue(cancelled.signal, request);
  const fourth = queue(new AbortController().signal, request);
  cancelled.abort();
  await assert.rejects(third, { name: "AbortError" });
  assert.equal(release.length, 2);
  release[0]();
  await first;
  await Promise.resolve();
  assert.equal(release.length, 3);
  release[1]();
  release[2]();
  await Promise.all([second, fourth]);
  assert.equal(maximum, 2);
});

test("a failing query releases its slot", async () => {
  const queue = createRequestQueue(1);
  const failed = queue(new AbortController().signal, async () => {
    throw new Error("SQL failure");
  });
  const next = queue(new AbortController().signal, async () => 42);
  await assert.rejects(failed, /SQL failure/);
  assert.equal(await next, 42);
});
