import { test } from "node:test";
import assert from "node:assert/strict";
import { DashboardBlockCache, type DashboardBlock } from "./block-cache";

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
const block = (offset: number, total: number, limit = 50): DashboardBlock<number> => ({
  offset,
  limit,
  rows: Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, index) => offset + index),
  hasMore: offset + limit < total,
});

for (const total of [100, 1_000, 10_000, 50_000, 100_000]) {
  test(`continuous cache stays bounded while traversing ${total.toLocaleString("en")} rows`, async () => {
    let queries = 0;
    const cache = new DashboardBlockCache({
      chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 10,
      fetchBlock: async (offset) => { queries += 1; return block(offset, total); },
    });
    cache.setRange(0, 0);
    await settle();
    // Only one block is loaded until a viewport approaches its end.
    assert.equal(queries, 1);
    for (let index = 0; index < total; index += 50) {
      cache.setRange(index, Math.min(index + 45, total - 1));
      await settle();
      const state = cache.getSnapshot();
      assert.ok(state.cacheSize <= 8);
      assert.ok(state.rowsLoaded <= 400);
      assert.equal(cache.getRow(index), index);
    }
    const extent = cache.getSnapshot().count;
    assert.equal(extent, total);
    const previousQueries = queries;
    cache.setRange(0, 10);
    await settle();
    assert.equal(cache.getRow(0), 0);
    assert.equal(cache.getSnapshot().count, extent);
    if (total > 400) assert.ok(queries > previousQueries, "evicted blocks reload when scrolling back");
    cache.dispose();
  });
}

test("restores a distant continuous position using extent metadata, without retaining old rows", async () => {
  const offsets: number[] = [];
  const cache = new DashboardBlockCache({
    chunkSize: 50,
    maxCachedChunks: 8,
    preloadThreshold: 0,
    initialExtent: { count: 50_001, endReached: false },
    fetchBlock: async (offset) => {
      offsets.push(offset);
      return block(offset, 100_000);
    },
  });
  assert.equal(cache.getSnapshot().rowsLoaded, 0);
  cache.setRange(50_000, 50_015);
  await settle();
  assert.deepEqual(offsets, [50_000]);
  assert.equal(cache.getRow(50_000), 50_000);
  assert.equal(cache.getSnapshot().count, 50_051);
  assert.ok(cache.getSnapshot().rowsLoaded <= 50);
  cache.dispose();
});

test("partial and empty final blocks remove the sentinel without duplicate requests", async () => {
  for (const total of [0, 17, 50, 83]) {
    let queries = 0;
    const cache = new DashboardBlockCache({
      chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 10,
      fetchBlock: async (offset) => { queries += 1; return block(offset, total); },
    });
    cache.setRange(0, 49);
    await settle();
    assert.equal(cache.getSnapshot().count, total);
    assert.equal(cache.getSnapshot().loading, false);
    assert.equal(queries, total > 50 ? 2 : 1);
    cache.setRange(0, 49);
    await settle();
    assert.equal(queries, total > 50 ? 2 : 1);
    cache.dispose();
  }
});

test("snapshot identity is stable between mutations and listeners can unsubscribe", async () => {
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 0,
    fetchBlock: async (offset) => block(offset, 100),
  });
  let notifications = 0;
  const unsubscribe = cache.subscribe(() => { notifications += 1; });
  assert.equal(cache.getSnapshot(), cache.getSnapshot());
  cache.setRange(0, 0);
  await settle();
  const snapshot = cache.getSnapshot();
  cache.setRange(0, 0);
  assert.equal(cache.getSnapshot(), snapshot);
  assert.equal(cache.getRow(4), 4);
  assert.equal(cache.getSnapshot(), snapshot);
  assert.ok(notifications > 0);
  const before = notifications;
  unsubscribe();
  cache.setRange(49, 50);
  await settle();
  assert.equal(notifications, before);
  cache.dispose();
});

test("errors stop automatic retries; explicit retry recovers and carries aggregate metadata", async () => {
  let attempts = 0;
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 10,
    fetchBlock: async (offset) => {
      attempts += 1;
      if (attempts === 1) throw new Error("Consulta indisponível");
      return { ...block(offset, 100), aggregates: { amount: 123 } };
    },
  });
  cache.setRange(0, 0);
  await settle();
  assert.equal(attempts, 1);
  assert.equal(cache.getSnapshot().error, "Consulta indisponível");
  cache.setRange(0, 10);
  await settle();
  assert.equal(attempts, 1);
  cache.retry();
  await settle();
  assert.equal(attempts, 2);
  assert.equal(cache.getSnapshot().error, null);
  assert.deepEqual(cache.getSnapshot().aggregates, { amount: 123 });
  cache.dispose();
});

test("obsolete requests are aborted and late responses cannot corrupt a newer request", async () => {
  const pending: { signal: AbortSignal; resolve: (value: DashboardBlock<number>) => void }[] = [];
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 0,
    fetchBlock: (offset, _limit, signal) => offset === 0
      ? Promise.resolve(block(0, 1_000))
      : new Promise<DashboardBlock<number>>((resolve) => pending.push({ signal, resolve })),
  });
  cache.setRange(0, 0);
  await settle();
  cache.setRange(50, 50);
  await settle();
  assert.equal(pending.length, 1);
  cache.setRange(0, 0);
  assert.equal(pending[0].signal.aborted, true);
  cache.setRange(50, 50);
  await settle();
  assert.equal(pending.length, 2);
  pending[0].resolve(block(50, 51));
  await settle();
  assert.equal(cache.getRow(50), undefined);
  assert.equal(cache.getSnapshot().count, 51);
  pending[1].resolve(block(50, 1_000));
  await settle();
  assert.equal(cache.getRow(50), 50);
  assert.equal(cache.getSnapshot().count, 101);
  cache.dispose();
});

test("dispose cancels transport and ignores late results without notifications", async () => {
  let finish!: (value: DashboardBlock<number>) => void;
  let signal!: AbortSignal;
  let notifications = 0;
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 0,
    fetchBlock: (_offset, _limit, requestSignal) => {
      signal = requestSignal;
      return new Promise<DashboardBlock<number>>((resolve) => { finish = resolve; });
    },
  });
  cache.subscribe(() => { notifications += 1; });
  cache.setRange(0, 0);
  await settle();
  cache.dispose();
  const before = notifications;
  assert.equal(signal.aborted, true);
  finish(block(0, 100));
  await settle();
  assert.equal(notifications, before);
  assert.equal(cache.getRow(0), undefined);
});

test("parallel reloads are deduplicated and bounded to two requests", async () => {
  let manual = false;
  let active = 0;
  let peak = 0;
  const pending: (() => void)[] = [];
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 0,
    fetchBlock: async (offset) => {
      if (!manual) return block(offset, 2_000);
      active += 1;
      peak = Math.max(peak, active);
      return new Promise<DashboardBlock<number>>((resolve) => pending.push(() => {
        active -= 1;
        resolve(block(offset, 2_000));
      }));
    },
  });
  for (let index = 0; index <= 1_000; index += 50) {
    cache.setRange(index, index);
    await settle();
  }
  manual = true;
  cache.setRange(0, 199);
  await settle();
  assert.equal(pending.length, 2);
  cache.setRange(0, 199);
  await settle();
  assert.equal(pending.length, 2);
  while (pending.length) {
    pending.shift()!();
    await settle();
  }
  assert.equal(peak, 2);
  assert.equal(cache.getRow(0), 0);
  assert.equal(cache.getRow(199), 199);
  assert.ok(cache.getSnapshot().cacheSize <= 8);
  cache.dispose();
});

test("prefetch does not cascade through the dataset with an oversized threshold", async () => {
  let queries = 0;
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 100_000,
    fetchBlock: async (offset) => { queries += 1; return block(offset, 100_000); },
  });
  cache.setRange(0, 49);
  await settle();
  assert.equal(queries, 2);
  assert.equal(cache.getSnapshot().count, 101);
  cache.dispose();
});

test("invalid partial blocks fail locally instead of repeatedly loading an unresolved sentinel", async () => {
  let queries = 0;
  const cache = new DashboardBlockCache({
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 10,
    fetchBlock: async (offset) => {
      queries += 1;
      return { offset, limit: 50, rows: [], hasMore: true };
    },
  });
  cache.setRange(0, 0);
  await settle();
  assert.equal(queries, 1);
  assert.match(cache.getSnapshot().error!, /inconsistente/);
  assert.equal(cache.getSnapshot().loading, false);
  cache.dispose();
});

test("cache configuration rejects unbounded memory budgets and caps prefetch", () => {
  const options = {
    chunkSize: 50, maxCachedChunks: 8, preloadThreshold: 10,
    fetchBlock: async (offset: number) => block(offset, 100),
  };
  assert.throws(() => new DashboardBlockCache({ ...options, chunkSize: 501 }), RangeError);
  assert.throws(() => new DashboardBlockCache({ ...options, maxCachedChunks: 21 }), RangeError);
  const cache = new DashboardBlockCache({ ...options, chunkSize: 500, preloadThreshold: 1_000 });
  assert.equal(cache.preloadThreshold, 100);
  cache.dispose();
});
