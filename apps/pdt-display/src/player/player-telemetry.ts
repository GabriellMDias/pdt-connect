import { File } from "expo-file-system";

import type { DisplayRelevantError } from "../display/types";
import { DISPLAY_STORAGE_PATHS, initializeDisplayStorage } from "../storage";
import type { PlaybackSequenceItem } from "./player-domain";

export type DisplayPlayerState =
  | "STARTING"
  | "PLAYING"
  | "IDLE_NO_SCHEDULE"
  | "IDLE_NO_VALID_MEDIA";

export type PlayerTelemetryItem = {
  playlistId: string;
  playlistTitle: string;
  mediaId: string;
  mediaName: string;
  mediaType: "IMAGE" | "VIDEO";
  occurredAt: string;
};

export type ProductPageTelemetry = {
  listingId: string;
  listingDescription: string;
  page: number;
  totalPages: number;
  productIds: number[];
  highlightedProductId: number | null;
  occurredAt: string;
};

export type PersistedPlayerTelemetry = {
  state: DisplayPlayerState;
  current: PlayerTelemetryItem | null;
  products: ProductPageTelemetry | null;
  lastSuccessfulItem: PlayerTelemetryItem | null;
  lastError:
    | (DisplayRelevantError & {
        playlistId: string | null;
        mediaId: string | null;
      })
    | null;
};

export const EMPTY_PLAYER_TELEMETRY: PersistedPlayerTelemetry = {
  state: "STARTING",
  current: null,
  products: null,
  lastSuccessfulItem: null,
  lastError: null,
};

const telemetryFile = new File(
  DISPLAY_STORAGE_PATHS.programming,
  "player.json",
);
let telemetryMutation = Promise.resolve();

export async function loadPlayerTelemetry(): Promise<PersistedPlayerTelemetry> {
  initializeDisplayStorage();
  if (!telemetryFile.exists) return EMPTY_PLAYER_TELEMETRY;
  try {
    const parsed: unknown = JSON.parse(await telemetryFile.text());
    return validTelemetry(parsed)
      ? { ...parsed, products: parsed.products ?? null }
      : EMPTY_PLAYER_TELEMETRY;
  } catch {
    return EMPTY_PLAYER_TELEMETRY;
  }
}

export async function setPlayerIdle(
  state: Exclude<DisplayPlayerState, "PLAYING">,
) {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    state,
    current: null,
  }));
}

export async function setPlayerPlaying(
  item: PlaybackSequenceItem,
  startedAt: string,
) {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    state: "PLAYING",
    current: toTelemetryItem(item, startedAt),
    products: null,
  }));
}

export async function recordPlayerSuccess(
  item: PlaybackSequenceItem,
  finishedAt: string,
) {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    current: null,
    lastSuccessfulItem: toTelemetryItem(item, finishedAt),
  }));
}

export async function recordPlayerError(
  item: PlaybackSequenceItem | null,
  code: string,
  message: string,
) {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    current: null,
    lastError: {
      playlistId: item?.playlistId ?? null,
      mediaId: item?.media.id ?? null,
      code: code.slice(0, 80),
      message: message.replace(/\s+/g, " ").trim().slice(0, 500),
      occurredAt: new Date().toISOString(),
    },
  }));
}

export async function setProductPageTelemetry(
  products: ProductPageTelemetry,
): Promise<void> {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    current: null,
    products,
  }));
}

export async function clearProductPageTelemetry(): Promise<void> {
  return mutatePlayerTelemetry((current) => ({
    ...current,
    products: null,
  }));
}

function savePlayerTelemetry(value: PersistedPlayerTelemetry) {
  initializeDisplayStorage();
  telemetryFile.write(JSON.stringify(value));
}

function mutatePlayerTelemetry(
  mutation: (current: PersistedPlayerTelemetry) => PersistedPlayerTelemetry,
): Promise<void> {
  const operation = telemetryMutation.then(async () => {
    const current = await loadPlayerTelemetry();
    savePlayerTelemetry(mutation(current));
  });
  telemetryMutation = operation.catch(() => undefined);
  return operation;
}

function toTelemetryItem(
  item: PlaybackSequenceItem,
  occurredAt: string,
): PlayerTelemetryItem {
  return {
    playlistId: item.playlistId,
    playlistTitle: item.playlistTitle,
    mediaId: item.media.id,
    mediaName: item.media.originalName,
    mediaType: item.media.type,
    occurredAt,
  };
}

function validTelemetry(value: unknown): value is PersistedPlayerTelemetry {
  if (!object(value)) return false;
  return (
    ["STARTING", "PLAYING", "IDLE_NO_SCHEDULE", "IDLE_NO_VALID_MEDIA"].includes(
      String(value.state),
    ) &&
    (value.current === null || validItem(value.current)) &&
    (value.products === undefined ||
      value.products === null ||
      validProductPage(value.products)) &&
    (value.lastSuccessfulItem === null ||
      validItem(value.lastSuccessfulItem)) &&
    (value.lastError === null || validError(value.lastError))
  );
}

function validProductPage(value: unknown): value is ProductPageTelemetry {
  return (
    object(value) &&
    typeof value.listingId === "string" &&
    typeof value.listingDescription === "string" &&
    Number.isSafeInteger(value.page) &&
    (value.page as number) >= 1 &&
    Number.isSafeInteger(value.totalPages) &&
    (value.totalPages as number) >= (value.page as number) &&
    Array.isArray(value.productIds) &&
    value.productIds.length <= 7 &&
    value.productIds.every(
      (id) => Number.isSafeInteger(id) && (id as number) > 0,
    ) &&
    (value.highlightedProductId === null ||
      (Number.isSafeInteger(value.highlightedProductId) &&
        (value.highlightedProductId as number) > 0)) &&
    validDate(value.occurredAt)
  );
}

function validItem(value: unknown): value is PlayerTelemetryItem {
  return (
    object(value) &&
    typeof value.playlistId === "string" &&
    typeof value.playlistTitle === "string" &&
    typeof value.mediaId === "string" &&
    typeof value.mediaName === "string" &&
    (value.mediaType === "IMAGE" || value.mediaType === "VIDEO") &&
    validDate(value.occurredAt)
  );
}

function validError(value: unknown): boolean {
  return (
    object(value) &&
    (value.playlistId === null || typeof value.playlistId === "string") &&
    (value.mediaId === null || typeof value.mediaId === "string") &&
    typeof value.code === "string" &&
    typeof value.message === "string" &&
    validDate(value.occurredAt)
  );
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
