import assert from "node:assert/strict";
import test from "node:test";

import {
  publishActiveContent,
  subscribeToActiveContent,
} from "./content-activation.ts";
import type { DisplayContentManifest } from "./content-manifest.ts";

test("publica a ACTIVE vazia ao player e deixa de notificar após desmontagem", async () => {
  const revisions: number[] = [];
  const unsubscribe = subscribeToActiveContent((manifest) => {
    revisions.push(manifest.revision);
  });
  const empty: DisplayContentManifest = {
    displayId: "40000000-0000-4000-8000-000000000001",
    revision: 13,
    timeZone: "America/Sao_Paulo",
    serverTime: "2026-09-05T18:00:00.000Z",
    upToDate: false,
    productsRevision: null,
    productsGeneratedAt: null,
    productsAvailable: false,
    productListings: null,
    playlists: [],
  };

  await publishActiveContent(empty);
  unsubscribe();
  await publishActiveContent({ ...empty, revision: 14 });

  assert.deepEqual(revisions, [13]);
});
