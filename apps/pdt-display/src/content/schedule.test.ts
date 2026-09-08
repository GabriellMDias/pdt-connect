import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { DisplayContentManifest } from "./content-manifest.ts";
import {
  eligiblePlaylists,
  findNextScheduleChange,
  isPlaylistActive,
} from "./schedule.ts";

const weekly = {
  type: "WEEKLY" as const,
  specificStartLocal: null,
  specificEndLocal: null,
  weekdays: [1, 3, 5],
  dailyStartTime: "08:00",
  dailyEndTime: "18:00",
  validFromLocalDate: null,
  validUntilLocalDate: null,
};

describe("offline playlist schedule", () => {
  it("usa início inclusivo e fim exclusivo no período específico", () => {
    const schedule = {
      ...weekly,
      type: "SPECIFIC_PERIOD" as const,
      specificStartLocal: "2026-09-06T12:00",
      specificEndLocal: "2026-09-09T15:00",
      weekdays: [],
      dailyStartTime: null,
      dailyEndTime: null,
    };
    assert.equal(
      isPlaylistActive(
        schedule,
        new Date("2026-09-06T15:00:00Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
    assert.equal(
      isPlaylistActive(
        schedule,
        new Date("2026-09-09T18:00:00Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
  });

  it("avalia recorrência, dia não selecionado e faixa de horário", () => {
    assert.equal(
      isPlaylistActive(
        weekly,
        new Date("2026-09-07T12:00:00Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
    assert.equal(
      isPlaylistActive(
        weekly,
        new Date("2026-09-08T12:00:00Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
    assert.equal(
      isPlaylistActive(
        weekly,
        new Date("2026-09-07T22:00:00Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
  });

  it("considera recorrência sem horário durante o dia inteiro", () => {
    assert.equal(
      isPlaylistActive(
        { ...weekly, weekdays: [2], dailyStartTime: null, dailyEndTime: null },
        new Date("2026-09-09T02:59:59Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
  });

  it("respeita validade semanal e timezone", () => {
    const schedule = {
      ...weekly,
      type: "WEEKLY_WITH_DATE_RANGE" as const,
      weekdays: [1],
      validFromLocalDate: "2026-09-07",
      validUntilLocalDate: "2026-09-07",
    };
    const instant = new Date("2026-09-07T12:00:00Z");
    assert.equal(
      isPlaylistActive(schedule, instant, "America/Sao_Paulo"),
      true,
    );
    assert.equal(
      isPlaylistActive(schedule, instant, "America/Eirunepe"),
      false,
    );
  });

  it("atribui a madrugada ao dia selecionado anterior", () => {
    const schedule = {
      ...weekly,
      weekdays: [1],
      dailyStartTime: "22:00",
      dailyEndTime: "02:00",
    };
    assert.equal(
      isPlaylistActive(
        schedule,
        new Date("2026-09-08T04:00:00Z"),
        "America/Sao_Paulo",
      ),
      true,
    );
    assert.equal(
      isPlaylistActive(
        schedule,
        new Date("2026-09-08T05:00:00Z"),
        "America/Sao_Paulo",
      ),
      false,
    );
  });

  it("mantém a ordem das playlists elegíveis sem consultar API", () => {
    const manifest = manifestWithOrders([2, 0, 1]);
    assert.deepEqual(
      eligiblePlaylists(manifest, new Date("2026-09-07T12:00:00Z")).map(
        (playlist) => playlist.order,
      ),
      [0, 1, 2],
    );
  });

  it("calcula a próxima mudança conhecida no timezone do manifesto", () => {
    const manifest = manifestWithOrders([0]);
    assert.equal(
      findNextScheduleChange(
        manifest,
        new Date("2026-09-07T10:59:00.000Z"),
      ),
      "2026-09-07T11:00:00.000Z",
    );
  });
});

function manifestWithOrders(orders: number[]): DisplayContentManifest {
  return {
    displayId: "00000000-0000-4000-8000-000000000001",
    revision: 1,
    timeZone: "America/Sao_Paulo",
    serverTime: "2026-09-07T12:00:00.000Z",
    upToDate: false,
    productsRevision: null,
    productsGeneratedAt: null,
    productsAvailable: false,
    productListings: null,
    playlists: orders.map((order) => ({
      assignmentId: `00000000-0000-4000-8000-00000000000${order + 2}`,
      playlistId: `10000000-0000-4000-8000-00000000000${order + 2}`,
      title: `Playlist ${order}`,
      order,
      active: true,
      defaultDisplaySeconds: 10,
      schedule: weekly,
      items: [],
    })),
  };
}
