import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Paths } from "expo-file-system";
import { Dimensions } from "react-native";

import PdtDisplayDeviceHealth from "../../modules/pdt-display-device-health";
import {
  getLastStorageDiagnosticError,
  getDisplayStorageUsage,
} from "../storage";
import {
  getLastDisplayRelevantError,
  getStoredDisplayWeather,
  saveLastDisplayRelevantError,
} from "./display-storage";
import type { DisplayHeartbeatTelemetry, DisplayRelevantError } from "./types";
import { collectContentTelemetry } from "../content/content-sync";
import { loadPlayerTelemetry } from "../player/player-telemetry";
import { resolveStoredWeather } from "../weather/display-weather";
import { getDisplayUpdaterTelemetry } from "../update/display-update-telemetry";

function safeByteCount(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    Number.isFinite(value) &&
    value >= 0
    ? value
    : null;
}

function safeText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized || null;
}

function mostRecentError(
  left: DisplayRelevantError | null,
  right: DisplayRelevantError | null,
): DisplayRelevantError | null {
  if (!left) return right;
  if (!right) return left;
  return Date.parse(left.occurredAt) >= Date.parse(right.occurredAt)
    ? left
    : right;
}

export async function recordRelevantDisplayError(
  source:
    | "configuration"
    | "heartbeat"
    | "storage"
    | "content"
    | "player"
    | "weather",
  cause: unknown,
): Promise<void> {
  const structured =
    typeof cause === "object" && cause !== null
      ? (cause as { code?: unknown; message?: unknown })
      : null;
  const rawCode = safeText(structured?.code);
  const rawMessage =
    cause instanceof Error
      ? cause.message
      : (safeText(structured?.message) ?? "Falha não identificada.");
  const error: DisplayRelevantError = {
    code: `${source}_${rawCode ?? "failure"}`.slice(0, 80),
    message: rawMessage.replace(/\s+/g, " ").trim().slice(0, 500),
    occurredAt: new Date().toISOString(),
  };

  try {
    await saveLastDisplayRelevantError(error);
  } catch {
    // Diagnóstico nunca pode interromper o vínculo ou o player.
  }
}

export async function collectDisplayTelemetry(
  lastConfigurationSyncAt: string | null,
  displayId: string,
): Promise<DisplayHeartbeatTelemetry> {
  const screen = Dimensions.get("screen");
  const widthPixels = safeByteCount(Math.round(screen.width * screen.scale));
  const heightPixels = safeByteCount(Math.round(screen.height * screen.scale));
  const orientation =
    widthPixels === null || heightPixels === null
      ? ("UNKNOWN" as const)
      : widthPixels > heightPixels
        ? ("LANDSCAPE" as const)
        : heightPixels > widthPixels
          ? ("PORTRAIT" as const)
          : ("SQUARE" as const);

  let storage: DisplayHeartbeatTelemetry["storage"] = {
    totalBytes: null,
    availableBytes: null,
    usedBytes: null,
    appBytes: null,
    imagesBytes: null,
    videosBytes: null,
    temporaryBytes: null,
  };
  try {
    const usage = getDisplayStorageUsage();
    const totalBytes = safeByteCount(Paths.totalDiskSpace);
    const availableBytes = safeByteCount(Paths.availableDiskSpace);
    storage = {
      totalBytes,
      availableBytes,
      usedBytes:
        totalBytes !== null &&
        availableBytes !== null &&
        totalBytes >= availableBytes
          ? totalBytes - availableBytes
          : null,
      appBytes: safeByteCount(usage.appBytes),
      imagesBytes: safeByteCount(usage.imagesBytes),
      videosBytes: safeByteCount(usage.videosBytes),
      temporaryBytes: safeByteCount(usage.temporaryBytes),
    };
  } catch (cause) {
    await recordRelevantDisplayError("storage", cause);
  }

  let nativeMemory: {
    totalMemoryBytes: number;
    availableMemoryBytes: number;
    lowMemory: boolean;
  } | null = null;
  try {
    nativeMemory = PdtDisplayDeviceHealth?.getMemoryInfo() ?? null;
  } catch {
    nativeMemory = null;
  }

  let storedError: DisplayRelevantError | null = null;
  try {
    storedError = await getLastDisplayRelevantError();
  } catch {
    storedError = null;
  }
  const storageError = getLastStorageDiagnosticError();
  let content: DisplayHeartbeatTelemetry["content"] = {
    configuredRevision: null,
    activeRevision: null,
    lastSuccessfulSyncAt: null,
    associatedPlaylistCount: 0,
    localPlaylistCount: 0,
    activePlaylistIds: [],
    nextScheduleChangeAt: null,
    timeZone: null,
    observedAt: new Date().toISOString(),
    serverClockOffsetMs: null,
    pendingDownloadCount: 0,
    pendingDownloadBytes: 0,
    insufficientStorage: false,
    storageError: null,
    lastDownloadError: null,
    localImageCount: 0,
    localVideoCount: 0,
    localMediaBytes: 0,
    products: {
      configuredRevision: null,
      activeRevision: null,
      storedListingCount: 0,
      productCount: 0,
      imageCount: 0,
      imageBytes: 0,
      pendingImageDownloads: 0,
      pendingImageBytes: 0,
      lastSuccessfulSyncAt: null,
      lastError: null,
    },
  };
  try {
    content = await collectContentTelemetry(displayId);
  } catch (cause) {
    await recordRelevantDisplayError("content", cause);
  }
  const player = await loadPlayerTelemetry().catch(() => null);
  const storedWeather = await getStoredDisplayWeather().catch(() => null);
  const weather = resolveStoredWeather(
    storedWeather,
    displayId,
    storedWeather?.locationKey ?? null,
  );

  return {
    device: {
      manufacturer: safeText(Device.manufacturer),
      model: safeText(Device.modelName),
      androidVersion: safeText(Device.osVersion),
    },
    application: {
      version:
        safeText(Application.nativeApplicationVersion) ??
        safeText(Constants.expoConfig?.version),
      build:
        safeText(Application.nativeBuildVersion) ??
        (Constants.expoConfig?.android?.versionCode
          ? String(Constants.expoConfig.android.versionCode)
          : null),
    },
    screen: {
      widthPixels,
      heightPixels,
      resolution:
        widthPixels !== null && heightPixels !== null
          ? `${widthPixels}x${heightPixels}`
          : null,
      orientation,
    },
    storage,
    memory: {
      totalBytes:
        safeByteCount(nativeMemory?.totalMemoryBytes) ??
        safeByteCount(Device.totalMemory),
      availableBytes: safeByteCount(nativeMemory?.availableMemoryBytes),
      lowMemory:
        typeof nativeMemory?.lowMemory === "boolean"
          ? nativeMemory.lowMemory
          : null,
    },
    lastConfigurationSyncAt:
      lastConfigurationSyncAt &&
      Number.isFinite(Date.parse(lastConfigurationSyncAt))
        ? lastConfigurationSyncAt
        : null,
    lastError: mostRecentError(storedError, storageError),
    content,
    player,
    weather: {
      state: weather.state,
      lastSuccessfulAt: weather.lastSuccessfulAt,
      ageSeconds: weather.ageSeconds,
      location: weather.location,
    },
    updater: getDisplayUpdaterTelemetry(),
  };
}
