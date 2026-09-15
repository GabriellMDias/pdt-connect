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
  canStartDisplayUpdateCheck,
  displayUpdateSingleFlight,
  telemetryStateForUpdaterPhase,
} from "./display-update-machine";
import {
  clearPersistedDisplayUpdate,
  loadPersistedDisplayUpdate,
  savePersistedDisplayUpdate,
} from "./display-update-persistence";
import {
  cleanupDisplayUpdateFiles,
  deleteDisplayUpdateFile,
  downloadDisplayApk,
  inspectReadyDisplayApk,
  isReadyDisplayApkAvailable,
} from "./display-update-storage";
import { setDisplayUpdaterTelemetry } from "./display-update-telemetry";
import {
  DisplayUpdateModal,
  DisplayUpdateProgress,
  type DisplayUpdateModalPhase,
} from "./DisplayUpdateModal";
import type {
  DisplayReleaseMetadata,
  DisplayUpdaterPhase,
  DownloadedDisplayApk,
  InstalledDisplayVersion,
  PersistedDisplayUpdate,
} from "./types";

type CoordinatorState = {
  phase: DisplayUpdaterPhase;
  release: DisplayReleaseMetadata | null;
  downloaded: DownloadedDisplayApk | null;
  visible: boolean;
  progress: number;
  error: string | null;
};

const INITIAL_STATE: CoordinatorState = {
  phase: "IDLE",
  release: null,
  downloaded: null,
  visible: false,
  progress: 0,
  error: null,
};

function summarizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Falha não identificada.";
  return message.replace(/\s+/g, " ").trim().slice(0, 500);
}

function modalPhaseForUpdater(
  phase: DisplayUpdaterPhase,
): DisplayUpdateModalPhase {
  if (phase === "READY_TO_INSTALL" || phase === "OPENING_INSTALLER") {
    return "READY";
  }
  if (phase === "PERMISSION_REQUIRED") return "PERMISSION";
  if (phase === "ERROR") return "ERROR";
  return "AVAILABLE";
}

export function DisplayUpdateCoordinator({
  credential,
}: {
  credential: LinkedDisplayCredential | null;
}) {
  const [installed, setInstalled] = useState<InstalledDisplayVersion | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [updater, setUpdater] = useState<CoordinatorState>(INITIAL_STATE);
  const updaterRef = useRef<CoordinatorState>(INITIAL_STATE);
  const credentialRef = useRef(credential);
  const installedRef = useRef<InstalledDisplayVersion | null>(null);
  const initializedRef = useRef(false);
  const persistedRef = useRef<PersistedDisplayUpdate | null>(null);
  const lastCheckAtRef = useRef(0);
  const mountedRef = useRef(true);
  const bootstrapGenerationRef = useRef(0);

  credentialRef.current = credential;
  initializedRef.current = initialized;

  const transition = useCallback(
    (
      phase: DisplayUpdaterPhase,
      patch: Partial<Omit<CoordinatorState, "phase">> = {},
    ) => {
      const previous = updaterRef.current;
      const next: CoordinatorState = { ...previous, ...patch, phase };
      updaterRef.current = next;
      if (previous.phase !== phase) {
        const build = next.release?.versionCode;
        console.info(
          `[PDT Display] Updater ${previous.phase} -> ${phase}${build ? ` build ${build}` : ""}`,
        );
      }
      if (mountedRef.current) setUpdater(next);
      setDisplayUpdaterTelemetry({
        available: Boolean(next.release),
        availableVersion: next.release?.versionName ?? null,
        availableBuild: next.release?.versionCode ?? null,
        state: telemetryStateForUpdaterPhase(phase),
        lastError: phase === "ERROR" ? next.error : null,
      });
    },
    [],
  );

  const patchUpdater = useCallback(
    (patch: Partial<Omit<CoordinatorState, "phase">>) => {
      const current = updaterRef.current;
      transition(current.phase, patch);
    },
    [transition],
  );

  const clearKnownUpdate = useCallback(
    async (installedVersion: InstalledDisplayVersion) => {
      const previousFile = persistedRef.current?.readyFileUri;
      if (previousFile) deleteDisplayUpdateFile(previousFile);
      cleanupDisplayUpdateFiles(null);
      persistedRef.current = null;
      await clearPersistedDisplayUpdate();
      transition("IDLE", {
        release: null,
        downloaded: null,
        visible: false,
        progress: 0,
        error: null,
      });
      console.info(
        `[PDT Display] Updater sem atualização acima do build ${installedVersion.versionCode}`,
      );
    },
    [transition],
  );

  const acceptRelease = useCallback(
    async (
      next: DisplayReleaseMetadata,
      installedVersion: InstalledDisplayVersion,
      showWhenDue: boolean,
    ) => {
      if (!hasDisplayUpdate(installedVersion, next)) {
        await clearKnownUpdate(installedVersion);
        return;
      }

      const previous = persistedRef.current;
      let ready: DownloadedDisplayApk | null = null;
      let retainedFileUri: string | null = null;
      if (
        previous?.metadata.versionCode === next.versionCode &&
        previous.readyFileUri
      ) {
        const inspection = await inspectReadyDisplayApk(
          next,
          previous.readyFileUri,
        );
        if (inspection.status === "VALID") {
          ready = inspection.apk;
          retainedFileUri = inspection.apk.fileUri;
        } else if (inspection.status === "UNAVAILABLE") {
          retainedFileUri = previous.readyFileUri;
          cleanupDisplayUpdateFiles(retainedFileUri);
          const persisted: PersistedDisplayUpdate = {
            metadata: next,
            readyFileUri: retainedFileUri,
            dismissedUntil: previous.dismissedUntil,
          };
          persistedRef.current = persisted;
          await savePersistedDisplayUpdate(persisted);
          transition("ERROR", {
            release: next,
            downloaded: null,
            visible: showWhenDue,
            error: summarizeError(inspection.error),
          });
          return;
        } else {
          deleteDisplayUpdateFile(previous.readyFileUri);
        }
      } else if (previous?.readyFileUri) {
        deleteDisplayUpdateFile(previous.readyFileUri);
      }

      cleanupDisplayUpdateFiles(retainedFileUri);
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

      const isDismissed =
        dismissedUntil !== null && Date.parse(dismissedUntil) > Date.now();
      const phase: DisplayUpdaterPhase = ready
        ? "READY_TO_INSTALL"
        : isDismissed
          ? "DEFERRED"
          : "AVAILABLE";
      transition(phase, {
        release: next,
        downloaded: ready,
        visible: showWhenDue && !isDismissed,
        progress: ready ? 1 : 0,
        error: null,
      });
    },
    [clearKnownUpdate, transition],
  );

  const checkForUpdate = useCallback(
    async (showWhenDue = true) => {
      const currentCredential = credentialRef.current;
      const installedVersion = installedRef.current;
      const currentUpdater = updaterRef.current;
      const currentPhase = currentUpdater.phase;
      if (currentPhase === "DEFERRED" && currentUpdater.downloaded) {
        const dismissedUntil = persistedRef.current?.dismissedUntil;
        if (!dismissedUntil || Date.parse(dismissedUntil) <= Date.now()) {
          transition("READY_TO_INSTALL", { visible: true, error: null });
        }
        return;
      }
      if (
        !initializedRef.current ||
        !currentCredential ||
        !installedVersion ||
        !isDisplayUpdaterRuntimeSupported() ||
        !canStartDisplayUpdateCheck(currentPhase) ||
        !displayUpdateSingleFlight.tryStart("CHECK")
      ) {
        return;
      }

      lastCheckAtRef.current = Date.now();
      transition("CHECKING", { visible: false, error: null });
      try {
        const raw = await getDisplayAppRelease(currentCredential);
        const next = parseDisplayReleaseMetadata(raw, ENV.API_URL);
        if (!next) throw new Error("A API retornou dados inválidos da atualização.");
        await acceptRelease(next, installedVersion, showWhenDue);
      } catch (cause) {
        if (cause instanceof DisplayApiError && cause.status === 404) {
          await clearKnownUpdate(installedVersion);
        } else {
          // Rede/servidor não invalida APK pronta e não interrompe o player.
          transition(currentPhase === "DEFERRED" ? "DEFERRED" : "IDLE", {
            visible: false,
            error: null,
          });
        }
      } finally {
        displayUpdateSingleFlight.finish("CHECK");
      }
    },
    [acceptRelease, clearKnownUpdate, transition],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const generation = ++bootstrapGenerationRef.current;
    const installedVersion = getInstalledDisplayVersion();
    installedRef.current = installedVersion;
    setInstalled(installedVersion);
    initializedRef.current = false;
    setInitialized(false);

    if (!credential) {
      transition("IDLE", { visible: false });
      initializedRef.current = true;
      setInitialized(true);
      return;
    }

    void (async () => {
      const persisted = await loadPersistedDisplayUpdate();
      if (generation !== bootstrapGenerationRef.current) return;
      persistedRef.current = persisted;

      if (!persisted || !hasDisplayUpdate(installedVersion, persisted.metadata)) {
        if (persisted?.readyFileUri) {
          deleteDisplayUpdateFile(persisted.readyFileUri);
        }
        cleanupDisplayUpdateFiles(null);
        if (persisted) await clearPersistedDisplayUpdate();
        persistedRef.current = null;
        transition("IDLE", {
          release: null,
          downloaded: null,
          visible: false,
          progress: 0,
          error: null,
        });
      } else if (persisted.readyFileUri) {
        const inspection = await inspectReadyDisplayApk(
          persisted.metadata,
          persisted.readyFileUri,
        );
        if (generation !== bootstrapGenerationRef.current) return;
        if (inspection.status === "VALID") {
          cleanupDisplayUpdateFiles(inspection.apk.fileUri);
          transition("READY_TO_INSTALL", {
            release: persisted.metadata,
            downloaded: inspection.apk,
            visible: true,
            progress: 1,
            error: null,
          });
        } else if (inspection.status === "UNAVAILABLE") {
          cleanupDisplayUpdateFiles(persisted.readyFileUri);
          transition("ERROR", {
            release: persisted.metadata,
            downloaded: null,
            visible: true,
            error: summarizeError(inspection.error),
          });
        } else {
          deleteDisplayUpdateFile(persisted.readyFileUri);
          cleanupDisplayUpdateFiles(null);
          const normalized = { ...persisted, readyFileUri: null };
          persistedRef.current = normalized;
          await savePersistedDisplayUpdate(normalized);
          const dismissed =
            normalized.dismissedUntil !== null &&
            Date.parse(normalized.dismissedUntil) > Date.now();
          transition(dismissed ? "DEFERRED" : "AVAILABLE", {
            release: normalized.metadata,
            downloaded: null,
            visible: !dismissed,
            progress: 0,
            error: null,
          });
        }
      } else {
        cleanupDisplayUpdateFiles(null);
        const dismissed =
          persisted.dismissedUntil !== null &&
          Date.parse(persisted.dismissedUntil) > Date.now();
        transition(dismissed ? "DEFERRED" : "AVAILABLE", {
          release: persisted.metadata,
          downloaded: null,
          visible: !dismissed,
          progress: 0,
          error: null,
        });
      }

      initializedRef.current = true;
      if (mountedRef.current) setInitialized(true);
    })().catch((cause) => {
      if (generation !== bootstrapGenerationRef.current) return;
      transition("ERROR", {
        visible: false,
        error: summarizeError(cause),
      });
      initializedRef.current = true;
      if (mountedRef.current) setInitialized(true);
    });
  }, [credential?.deviceToken, credential?.displayId, transition]);

  useEffect(() => {
    if (
      !credential ||
      !installed ||
      !initialized ||
      !isDisplayUpdaterRuntimeSupported()
    ) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (delay: number) => {
      timer = setTimeout(async () => {
        await checkForUpdate(true);
        if (!cancelled) schedule(DISPLAY_UPDATE_CHECK_INTERVAL_MS);
      }, delay);
    };
    schedule(DISPLAY_UPDATE_INITIAL_DELAY_MS);

    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (
        updaterRef.current.phase === "PERMISSION_REQUIRED" &&
        updaterRef.current.downloaded
      ) {
        transition("READY_TO_INSTALL", { visible: true, error: null });
        return;
      }
      if (
        Date.now() - lastCheckAtRef.current >=
        DISPLAY_UPDATE_CHECK_INTERVAL_MS
      ) {
        void checkForUpdate(true);
      }
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [checkForUpdate, credential?.displayId, initialized, installed, transition]);

  async function handleLater() {
    const current = updaterRef.current;
    if (
      !current.release ||
      ["DOWNLOADING", "VALIDATING", "OPENING_INSTALLER"].includes(
        current.phase,
      )
    ) {
      return;
    }
    const persisted: PersistedDisplayUpdate = {
      metadata: current.release,
      readyFileUri:
        current.downloaded?.fileUri ?? persistedRef.current?.readyFileUri ?? null,
      dismissedUntil: new Date(
        Date.now() + DISPLAY_UPDATE_DISMISS_INTERVAL_MS,
      ).toISOString(),
    };
    persistedRef.current = persisted;
    await savePersistedDisplayUpdate(persisted).catch(() => undefined);
    transition("DEFERRED", { visible: false, error: null });
  }

  async function handleDownload() {
    const current = updaterRef.current;
    const target = current.release;
    if (
      !target ||
      !["AVAILABLE", "ERROR"].includes(current.phase) ||
      !displayUpdateSingleFlight.tryStart("DOWNLOAD", target.versionCode)
    ) {
      return;
    }

    transition("DOWNLOADING", {
      visible: false,
      downloaded: null,
      progress: 0,
      error: null,
    });
    try {
      const apk = await downloadDisplayApk({
        metadata: target,
        onProgress: (progress) => patchUpdater({ progress }),
        onValidating: () =>
          transition("VALIDATING", {
            visible: false,
            progress: 1,
            error: null,
          }),
      });
      if (!isReadyDisplayApkAvailable(target, apk.fileUri)) {
        throw new Error("A APK validada não ficou disponível no caminho final.");
      }
      const persisted: PersistedDisplayUpdate = {
        metadata: target,
        readyFileUri: apk.fileUri,
        dismissedUntil: null,
      };
      persistedRef.current = persisted;
      await savePersistedDisplayUpdate(persisted);
      transition("READY_TO_INSTALL", {
        release: target,
        downloaded: apk,
        visible: true,
        progress: 1,
        error: null,
      });
    } catch (cause) {
      const previousFile = persistedRef.current?.readyFileUri;
      const retainedFile =
        previousFile && isReadyDisplayApkAvailable(target, previousFile)
          ? previousFile
          : null;
      const persisted: PersistedDisplayUpdate = {
        metadata: target,
        readyFileUri: retainedFile,
        dismissedUntil: null,
      };
      persistedRef.current = persisted;
      await savePersistedDisplayUpdate(persisted).catch(() => undefined);
      transition("ERROR", {
        release: target,
        downloaded: null,
        visible: true,
        error: summarizeError(cause),
      });
    } finally {
      displayUpdateSingleFlight.finish("DOWNLOAD", target.versionCode);
    }
  }

  async function handleInstall() {
    const current = updaterRef.current;
    const apk = current.downloaded;
    const target = current.release;
    if (
      !apk ||
      !target ||
      !displayUpdateSingleFlight.tryStart("INSTALL", target.versionCode)
    ) {
      return;
    }

    try {
      if (!(await canRequestPackageInstalls())) {
        transition("PERMISSION_REQUIRED", { visible: true, error: null });
        return;
      }
      transition("OPENING_INSTALLER", { visible: false, error: null });
      if (!isReadyDisplayApkAvailable(target, apk.fileUri)) {
        throw new Error("A APK validada não está mais disponível.");
      }
      await launchDisplayApkInstaller(apk, target);
      transition("READY_TO_INSTALL", {
        downloaded: apk,
        visible: true,
        error: null,
      });
    } catch (cause) {
      const stillAvailable = isReadyDisplayApkAvailable(target, apk.fileUri);
      if (!stillAvailable) {
        const persisted: PersistedDisplayUpdate = {
          metadata: target,
          readyFileUri: null,
          dismissedUntil: null,
        };
        persistedRef.current = persisted;
        await savePersistedDisplayUpdate(persisted).catch(() => undefined);
        transition("ERROR", {
          downloaded: null,
          visible: true,
          error: summarizeError(cause),
        });
      } else {
        // Falha ao abrir o Intent não invalida nem remove a APK já validada.
        transition("READY_TO_INSTALL", {
          downloaded: apk,
          visible: true,
          error: summarizeError(cause),
        });
      }
    } finally {
      displayUpdateSingleFlight.finish("INSTALL", target.versionCode);
    }
  }

  async function handleOpenPermission() {
    const target = updaterRef.current.release;
    if (
      !target ||
      !displayUpdateSingleFlight.tryStart("INSTALL", target.versionCode)
    ) {
      return;
    }
    try {
      await openUnknownSourcesSettings();
    } catch (cause) {
      transition("PERMISSION_REQUIRED", {
        visible: true,
        error: summarizeError(cause),
      });
    } finally {
      displayUpdateSingleFlight.finish("INSTALL", target.versionCode);
    }
  }

  const showProgress =
    updater.phase === "DOWNLOADING" || updater.phase === "VALIDATING";
  return (
    <>
      {showProgress ? <DisplayUpdateProgress progress={updater.progress} /> : null}
      <DisplayUpdateModal
        visible={updater.visible}
        phase={modalPhaseForUpdater(updater.phase)}
        installed={installed}
        release={updater.release}
        error={updater.error}
        onLater={() => void handleLater()}
        onDownload={() => void handleDownload()}
        onInstall={() => void handleInstall()}
        onOpenPermission={() => void handleOpenPermission()}
      />
    </>
  );
}
