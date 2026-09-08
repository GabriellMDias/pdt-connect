import assert from "node:assert/strict";
import test from "node:test";

import type {
  ContentMedia,
  ContentPlaylist,
  DisplayContentManifest,
} from "../content/content-manifest.ts";
import {
  buildPlaybackSequence,
  playbackCandidatesAfter,
  playbackRenderKey,
  playerTransitionForActiveManifest,
} from "./player-domain.ts";

const NOW = new Date("2026-09-07T13:00:00.000Z"); // 10:00 em São Paulo

function media(id: string, name: string): ContentMedia {
  return {
    id,
    originalName: name,
    type: "IMAGE",
    mimeType: "image/png",
    sizeBytes: 100,
    sha256: id.replaceAll("-", "").padEnd(64, "0").slice(0, 64),
    widthPixels: 1920,
    heightPixels: 1080,
    durationSeconds: null,
    downloadUrl: `/displays/content/media/${id}`,
  };
}

function playlist(
  suffix: number,
  order: number,
  names: string[],
  overrides: Partial<ContentPlaylist> = {},
): ContentPlaylist {
  const playlistId = `00000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;
  const assignmentId = `10000000-0000-4000-8000-${String(suffix).padStart(12, "0")}`;
  return {
    assignmentId,
    playlistId,
    title: `Playlist ${suffix}`,
    order,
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
    items: names.map((name, index) => ({
      itemId: `20000000-0000-4000-8000-${String(suffix * 10 + index).padStart(12, "0")}`,
      order: names.length - index,
      media: media(
        `30000000-0000-4000-8000-${String(suffix * 10 + index).padStart(12, "0")}`,
        name,
      ),
    })),
    ...overrides,
  };
}

function manifest(playlists: ContentPlaylist[]): DisplayContentManifest {
  return {
    displayId: "40000000-0000-4000-8000-000000000001",
    revision: 1,
    timeZone: "America/Sao_Paulo",
    serverTime: NOW.toISOString(),
    upToDate: false,
    productsRevision: null,
    productsGeneratedAt: null,
    productsAvailable: false,
    productListings: null,
    playlists,
  };
}

test("combina playlists elegíveis pela ordem da associação e itens pela ordem interna", () => {
  const sequence = buildPlaybackSequence(
    manifest([
      playlist(2, 20, ["B1", "B2", "B3"]),
      playlist(1, 10, ["A1", "A2"]),
    ]),
    NOW,
  );
  assert.deepEqual(
    sequence.map((item) => item.media.originalName),
    ["A2", "A1", "B3", "B2", "B1"],
  );
});

test("ignora associação inativa e playlist fora do agendamento", () => {
  const sequence = buildPlaybackSequence(
    manifest([
      playlist(1, 0, ["inativa"], { active: false }),
      playlist(2, 1, ["terça"], {
        schedule: {
          type: "WEEKLY",
          specificStartLocal: null,
          specificEndLocal: null,
          weekdays: [2],
          dailyStartTime: null,
          dailyEndTime: null,
          validFromLocalDate: null,
          validUntilLocalDate: null,
        },
      }),
    ]),
    NOW,
  );
  assert.deepEqual(sequence, []);
});

test("o próximo ciclo continua após o item atual e volta ao primeiro", () => {
  const sequence = buildPlaybackSequence(
    manifest([playlist(1, 0, ["A", "B"])]),
    NOW,
  );
  assert.equal(
    playbackCandidatesAfter(sequence, sequence[0].key)[0].key,
    sequence[1].key,
  );
  assert.equal(
    playbackCandidatesAfter(sequence, sequence[1].key)[0].key,
    sequence[0].key,
  );
});

test("quando a playlist anterior expira, começa pela primeira ainda elegível", () => {
  const active = playlist(2, 1, ["válida"]);
  const sequence = buildPlaybackSequence(manifest([active]), NOW);
  assert.equal(
    playbackCandidatesAfter(sequence, "assignment-removida:item-removido")[0]
      .media.originalName,
    "válida",
  );
});

test("remove imediatamente a mídia atual quando a nova ACTIVE está vazia", () => {
  const before = manifest([playlist(1, 0, ["video.mp4"])]);
  const current = buildPlaybackSequence(before, NOW)[0];
  current.media.type = "VIDEO";
  current.media.mimeType = "video/mp4";
  const empty = { ...manifest([]), revision: 2 };

  assert.equal(
    playerTransitionForActiveManifest(empty, current, NOW),
    "RESET_TO_IDLE",
  );
  assert.deepEqual(buildPlaybackSequence(empty, NOW), []);
});

test("ao remover uma entre várias playlists mantém somente a mídia ainda associada", () => {
  const playlistA = playlist(1, 0, ["A"]);
  const playlistB = playlist(2, 1, ["B"]);
  const before = manifest([playlistA, playlistB]);
  const [currentA, currentB] = buildPlaybackSequence(before, NOW);
  const after = { ...manifest([playlistB]), revision: 2 };

  assert.equal(
    playerTransitionForActiveManifest(after, currentA, NOW),
    "RESET_AND_SELECT",
  );
  assert.equal(
    playerTransitionForActiveManifest(after, currentB, NOW),
    "KEEP_CURRENT",
  );
  assert.deepEqual(
    buildPlaybackSequence(after, NOW).map((item) => item.media.originalName),
    ["B"],
  );
});

test("cada reprodução usa uma chave nova e não reaproveita o source finalizado", () => {
  const current = buildPlaybackSequence(
    manifest([playlist(1, 0, ["video.mp4"])]),
    NOW,
  )[0];
  const first = playbackRenderKey(current, "2026-09-07T13:00:00.000Z");
  const next = playbackRenderKey(current, "2026-09-07T13:01:00.000Z");

  assert.notEqual(first, next);
});
