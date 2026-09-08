import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LocalMediaFile } from "../storage/media-models.ts";
import type { DisplayContentManifest } from "./content-manifest.ts";
import {
  buildContentSyncPlan,
  reconcileMediaIndexWithManifest,
} from "./content-sync-planner.ts";

describe("content sync planner", () => {
  it("reaproveita hash/tamanho válidos e soma somente bytes ausentes", () => {
    const manifest = makeManifest();
    const local: LocalMediaFile[] = [
      {
        id: manifest.playlists[0].items[0].media.id,
        type: "IMAGE",
        sizeBytes: 100,
        sha256: "a".repeat(64),
        localPath: "/media/a",
        status: "VALIDATED",
        revisionIds: ["content-1"],
        requiredForOfflineOperation: true,
      },
    ];
    assert.deepEqual(buildContentSyncPlan(manifest, local), {
      reusableMediaIds: [manifest.playlists[0].items[0].media.id],
      downloadMediaIds: [manifest.playlists[0].items[1].media.id],
      pendingBytes: 250,
    });
  });

  it("não reaproveita arquivo com hash divergente", () => {
    const manifest = makeManifest();
    const media = manifest.playlists[0].items[0].media;
    const local: LocalMediaFile[] = [
      {
        id: media.id,
        type: media.type,
        sizeBytes: media.sizeBytes,
        sha256: "f".repeat(64),
        localPath: "/media/wrong",
        status: "VALIDATED",
        revisionIds: [],
        requiredForOfflineOperation: false,
      },
    ];
    assert.equal(buildContentSyncPlan(manifest, local).pendingBytes, 350);
  });

  it("uma ACTIVE vazia marca todo conteúdo anterior como órfão", () => {
    const current = makeManifest();
    const local = current.playlists[0].items.map((item) => ({
      id: item.media.id,
      type: item.media.type,
      sizeBytes: item.media.sizeBytes,
      sha256: item.media.sha256,
      localPath: `/media/${item.media.id}`,
      status: "VALIDATED" as const,
      revisionIds: ["content-1"],
      requiredForOfflineOperation: true,
    }));
    const empty = { ...current, revision: 2, playlists: [] };

    assert.deepEqual(
      reconcileMediaIndexWithManifest(empty, local).map((item) => ({
        id: item.id,
        status: item.status,
        requiredForOfflineOperation: item.requiredForOfflineOperation,
      })),
      local.map((item) => ({
        id: item.id,
        status: "ORPHAN_CANDIDATE",
        requiredForOfflineOperation: false,
      })),
    );
  });
});

function makeManifest(): DisplayContentManifest {
  const media = (suffix: string, sizeBytes: number, sha256: string) => ({
    id: `00000000-0000-4000-8000-0000000000${suffix}`,
    originalName: `${suffix}.png`,
    type: "IMAGE" as const,
    mimeType: "image/png",
    sizeBytes,
    sha256,
    widthPixels: null,
    heightPixels: null,
    durationSeconds: null,
    downloadUrl: `/displays/content/media/00000000-0000-4000-8000-0000000000${suffix}`,
  });
  return {
    displayId: "00000000-0000-4000-8000-000000000001",
    revision: 2,
    timeZone: "America/Sao_Paulo",
    serverTime: "2026-09-05T12:00:00.000Z",
    upToDate: false,
    productsRevision: null,
    productsGeneratedAt: null,
    productsAvailable: false,
    productListings: null,
    playlists: [
      {
        assignmentId: "00000000-0000-4000-8000-000000000002",
        playlistId: "00000000-0000-4000-8000-000000000003",
        title: "Teste",
        order: 0,
        active: true,
        defaultDisplaySeconds: 10,
        schedule: {
          type: "WEEKLY",
          specificStartLocal: null,
          specificEndLocal: null,
          weekdays: [1],
          dailyStartTime: null,
          dailyEndTime: null,
          validFromLocalDate: null,
          validUntilLocalDate: null,
        },
        items: [
          {
            itemId: "10000000-0000-4000-8000-000000000001",
            order: 0,
            media: media("01", 100, "a".repeat(64)),
          },
          {
            itemId: "10000000-0000-4000-8000-000000000002",
            order: 1,
            media: media("02", 250, "b".repeat(64)),
          },
        ],
      },
    ],
  };
}
