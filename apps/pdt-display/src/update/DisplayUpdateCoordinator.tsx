import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { ENV } from "../config/env";
import { DisplayApiError, getDisplayAppRelease } from "../display/display-api";
import type { LinkedDisplayCredential } from "../display/types";
import {
  DISPLAY_UPDATE_CHECK_INTERVAL_MS,
  DISPLAY_UPDATE_DISMISS_INTERVAL_MS,
  DISPLAY_UPDATE_INITIAL_DELAY_MS,
} from "./constants";
import {
  hasDisplayUpdate,
  parseDisplayReleaseMetadata,
} from "./display-update-domain";
import {
  canRequestPackageInstalls,
  getInstalledDisplayVersion,
  isDisplayUpdaterRuntimeSupported,
  launchDisplayApkInstaller,
  openUnknownSourcesSettings,
} from "./display-update-installer";
import {
  clearPersistedDisplayUpdate,
  loadPersistedDisplayUpdate,
  savePersistedDisplayUpdate,
} from "./display-update-persistence";
import {
  cleanupDisplayUpdateFiles,
  downloadDisplayApk,
  verifyReadyDisplayApk,
} from "./display-update-storage";
import { setDisplayUpdaterTelemetry } from "./display-update-telemetry";
import {
  DisplayUpdateModal,
  DisplayUpdateProgress,
  type DisplayUpdateModalPhase,
} from "./DisplayUpdateModal";
import type {
  DisplayReleaseMetadata,
  DownloadedDisplayApk,
  InstalledDisplayVersion,
  PersistedDisplayUpdate,
} from "./types";

function summarizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Falha não identificada.";
  return message.replace(/\s+/g, " ").trim().slice(0, 500);
}

export function DisplayUpdateCoordinator({
  credential,
}: {
  credential: LinkedDisplayCredential | null;
}) {
  const [installed, setInstalled] = useState<InstalledDisplayVersion | null>(null);
  const [release, setRelease] = useState<DisplayReleaseMetadata | null>(null);
  const [downloaded, setDownloaded] = useState<DownloadedDisplayApk | null>(null);
  const [phase, setPhase] = useState<DisplayUpdateModalPhase>("AVAILABLE");
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const persistedRef = useRef<PersistedDisplayUpdate | null>(null);
  const checkInFlightRef = useRef(false);
  const downloadInFlightRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const mountedRef = useRef(true);

  const publishTelemetry = useCallback(
    (
      state: "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY" | "ERROR",
      nextRelease: DisplayReleaseMetadata | null,
      lastError: string | null = null,
    ) => {
      setDisplayUpdaterTelemetry({
        available: Boolean(nextRelease),
        availableVersion: nextRelease?.versionName ?? null,
        availableBuild: nextRelease?.versionCode ?? null,
        state,
        lastError,
      });
    },
    [],
  );

  const acceptRelease = useCallback(
    async (
      next: DisplayReleaseMetadata,
      installedVersion: InstalledDisplayVersion,
      showWhenDue: boolean,
    ) => {
      if (!hasDisplayUpdate(installedVersion, next)) {
        persistedRef.current = null;
        cleanupDisplayUpdateFiles();
        await clearPersistedDisplayUpdate();
        if (!mountedRef.current) return;
        setRelease(null);
        setDownloaded(null);
        setVisible(false);
        publishTelemetry("IDLE", null);
        return;
      }

      const previous = persistedRef.current;
      let ready: DownloadedDisplayApk | null = null;
      if (previous?.metadata.versionCode === next.versionCode && previous.readyFileUri) {
        ready = await verifyReadyDisplayApk(next, previous.readyFileUri);
      }
      if (previous?.readyFileUri && !ready) {
        cleanupDisplayUpdateFiles();
      }
      const dismissedUntil =
        previous?.metadata.versionCode === next.versionCode
          ? previous.dismissedUntil
          : null;
      const persisted: PersistedDisplayUpdate = {
        metadata: next,
        readyFileUri: ready?.fileUri ?? null,
        dismissedUntil,
      };
      persistedRef.current = persisted;
      await savePersistedDisplayUpdate(persisted);
      if (!mountedRef.current) return;
      setRelease(next);
      setDownloaded(ready);
      setPhase(ready ? "READY" : "AVAILABLE");
      setError(null);
      publishTelemetry(ready ? "READY" : "AVAILABLE", next);
      const isDismissed =
        dismissedUntil !== null && Date.parse(dismissedUntil) > Date.now();
      if (showWhenDue && !isDismissed) setVisible(true);
    },
    [publishTelemetry],
  );

  const checkForUpdate = useCallback(
    async (showWhenDue = true) => {
      if (
        !credential ||
        !installed ||
        !isDisplayUpdaterRuntimeSupported() ||
        checkInFlightRef.current
      ) {
        return;
      }
      checkInFlightRef.current = true;
      lastCheckAtRef.current = Date.now();
      try {
        const raw = await getDisplayAppRelease(credential);
        const next = parseDisplayReleaseMetadata(raw, ENV.API_URL);
        if (!next) throw new Error("A API retornou dados inválidos da atualização.");
        await acceptRelease(next, installed, showWhenDue);
      } catch (cause) {
        if (cause instanceof DisplayApiError && cause.status === 404) return;
        // Falha de rede/servidor não invalida APK pronta nem interrompe o player.
      } finally {
        checkInFlightRef.current = false;
      }
    },
    [acceptRelease, credential, installed],
  );

  useEffect(() => {
    mountedRef.current = true;
    const installedVersion = getInstalledDisplayVersion();
    setInstalled(installedVersion);
    if (!credential) {
      setVisible(false);
      return () => {
        mountedRef.current = false;
      };
    }
    void (async () => {
      const persisted = await loadPersistedDisplayUpdate();
      persistedRef.current = persisted;
      cleanupDisplayUpdateFiles(persisted?.readyFileUri ?? null);
      if (!persisted || !hasDisplayUpdate(installedVersion, persisted.metadata)) {
        if (persisted) {
          cleanupDisplayUpdateFiles();
          await clearPersistedDisplayUpdate();
        }
        publishTelemetry("IDLE", null);
        return;
      }
      const ready = persisted.readyFileUri
        ? await verifyReadyDisplayApk(persisted.metadata, persisted.readyFileUri)
        : null;
      if (persisted.readyFileUri && !ready) {
        cleanupDisplayUpdateFiles();
      }
      const normalized = { ...persisted, readyFileUri: ready?.fileUri ?? null };
      persistedRef.current = normalized;
      await savePersistedDisplayUpdate(normalized);
      if (!mountedRef.current) return;
      setRelease(normalized.metadata);
      setDownloaded(ready);
      setPhase(ready ? "READY" : "AVAILABLE");
      publishTelemetry(ready ? "READY" : "AVAILABLE", normalized.metadata);
      const dismissed =
        normalized.dismissedUntil !== null &&
        Date.parse(normalized.dismissedUntil) > Date.now();
      if (!dismissed) setVisible(true);
    })();
    return () => {
      mountedRef.current = false;
    };
  }, [credential?.displayId, publishTelemetry]);

  useEffect(() => {
    if (!credential || !installed || !isDisplayUpdaterRuntimeSupported()) return;
    const initial = setTimeout(
      () => void checkForUpdate(true),
      DISPLAY_UPDATE_INITIAL_DELAY_MS,
    );
    const interval = setInterval(
      () => void checkForUpdate(true),
      DISPLAY_UPDATE_CHECK_INTERVAL_MS,
    );
    const subscription = AppState.addEventListener("change", (state) => {
      if (
        state === "active" &&
        Date.now() - lastCheckAtRef.current >= DISPLAY_UPDATE_CHECK_INTERVAL_MS
      ) {
        void checkForUpdate(true);
      }
    });
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      subscription.remove();
    };
  }, [checkForUpdate, credential, installed]);

  async function handleLater() {
    setVisible(false);
    if (!release) return;
    const persisted: PersistedDisplayUpdate = {
      metadata: release,
      readyFileUri: downloaded?.fileUri ?? persistedRef.current?.readyFileUri ?? null,
      dismissedUntil: new Date(
        Date.now() + DISPLAY_UPDATE_DISMISS_INTERVAL_MS,
      ).toISOString(),
    };
    persistedRef.current = persisted;
    await savePersistedDisplayUpdate(persisted).catch(() => undefined);
  }

  async function handleDownload() {
    if (!release || downloadInFlightRef.current) return;
    downloadInFlightRef.current = true;
    setVisible(false);
    setProgress(0);
    setError(null);
    publishTelemetry("DOWNLOADING", release);
    try {
      const apk = await downloadDisplayApk({ metadata: release, onProgress: setProgress });
      const persisted: PersistedDisplayUpdate = {
        metadata: release,
        readyFileUri: apk.fileUri,
        dismissedUntil: null,
      };
      persistedRef.current = persisted;
      await savePersistedDisplayUpdate(persisted);
      if (!mountedRef.current) return;
      setDownloaded(apk);
      setPhase("READY");
      setVisible(true);
      publishTelemetry("READY", release);
    } catch (cause) {
      const message = summarizeError(cause);
      if (!mountedRef.current) return;
      setPhase("ERROR");
      setError(message);
      setVisible(true);
      publishTelemetry("ERROR", release, message);
    } finally {
      downloadInFlightRef.current = false;
    }
  }

  async function handleInstall() {
    if (!downloaded || !release) return;
    try {
      if (!(await canRequestPackageInstalls())) {
        setPhase("PERMISSION");
        setVisible(true);
        return;
      }
      await launchDisplayApkInstaller(downloaded);
    } catch (cause) {
      const message = summarizeError(cause);
      setPhase("ERROR");
      setError(message);
      publishTelemetry("ERROR", release, message);
    }
  }

  async function handleOpenPermission() {
    try {
      await openUnknownSourcesSettings();
    } catch (cause) {
      const message = summarizeError(cause);
      setError(message);
      if (release) publishTelemetry("ERROR", release, message);
    }
  }

  return (
    <>
      {downloadInFlightRef.current ? <DisplayUpdateProgress progress={progress} /> : null}
      <DisplayUpdateModal
        visible={visible}
        phase={phase}
        installed={installed}
        release={release}
        error={error}
        onLater={() => void handleLater()}
        onDownload={() => void handleDownload()}
        onInstall={() => void handleInstall()}
        onOpenPermission={() => void handleOpenPermission()}
      />
    </>
  );
}
