import { File } from "expo-file-system";
import { useCallback, useEffect, useRef, useState } from "react";

import { subscribeToActiveContent } from "../content/content-activation";
import type { DisplayContentManifest } from "../content/content-manifest";
import {
  loadManifest,
  loadMediaIndex,
  loadProgrammingState,
  saveMediaIndex,
} from "../content/content-store";
import { recordRelevantDisplayError } from "../display/display-telemetry";
import type { LocalMediaFile } from "../storage";
import {
  buildPlaybackSequence,
  playbackCandidatesAfter,
  playerTransitionForActiveManifest,
  type PlaybackSequenceItem,
} from "./player-domain";
import {
  recordPlayerError,
  recordPlayerSuccess,
  setPlayerIdle,
  setPlayerPlaying,
} from "./player-telemetry";

const MEDIA_ELIGIBILITY_REEVALUATION_MS = 5_000;

export type PlayableItem = PlaybackSequenceItem & { localPath: string };

export type DisplayPlayerViewState =
  | { kind: "loading" }
  | { kind: "idle"; reason: "NO_SCHEDULE" | "NO_VALID_MEDIA" }
  | { kind: "playing"; item: PlayableItem; startedAt: string };

type DisplayPlayerOptions = {
  active?: boolean;
  onItemComplete?: () => boolean;
};

type PlaybackInspection = {
  manifest: DisplayContentManifest | null;
  sequence: PlaybackSequenceItem[];
  mediaIndex: LocalMediaFile[];
  hasPlayableMedia: boolean;
};

export function useDisplayPlayer(
  displayId: string,
  options: DisplayPlayerOptions = {},
) {
  const active = options.active ?? true;
  const [state, setState] = useState<DisplayPlayerViewState>({
    kind: "loading",
  });
  const [availability, setAvailability] = useState({
    ready: false,
    hasEligibleMedia: false,
  });
  const mountedRef = useRef(true);
  const activeRef = useRef(active);
  const onItemCompleteRef = useRef(options.onItemComplete);
  const currentRef = useRef<PlayableItem | null>(null);
  const lastCompletedKeyRef = useRef<string | null>(null);
  const advancingRef = useRef(false);
  const boundaryInProgressRef = useRef(false);
  const pendingSelectionRef = useRef(false);

  activeRef.current = active;
  onItemCompleteRef.current = options.onItemComplete;

  const updateAvailability = useCallback((hasEligibleMedia: boolean) => {
    setAvailability((current) =>
      current.ready && current.hasEligibleMedia === hasEligibleMedia
        ? current
        : { ready: true, hasEligibleMedia },
    );
  }, []);

  const inspectPlayback = useCallback(async (): Promise<PlaybackInspection> => {
    const programming = await loadProgrammingState();
    const manifest = await loadManifest(
      "active",
      programming.active?.revision,
      displayId,
    );
    const mediaIndex = await loadMediaIndex();
    const sequence = manifest
      ? buildPlaybackSequence(manifest, new Date())
      : [];
    return {
      manifest,
      sequence,
      mediaIndex,
      hasPlayableMedia: sequence.some((candidate) =>
        hasValidLocalMedia(candidate, mediaIndex),
      ),
    };
  }, [displayId]);

  const selectNext = useCallback(
    async (previousKey: string | null) => {
      if (
        !mountedRef.current ||
        !activeRef.current ||
        boundaryInProgressRef.current
      ) {
        return;
      }
      if (advancingRef.current) {
        pendingSelectionRef.current = true;
        return;
      }
      advancingRef.current = true;
      setState({ kind: "loading" });
      try {
        const inspection = await inspectPlayback();
        if (!mountedRef.current || !activeRef.current) return;
        updateAvailability(inspection.hasPlayableMedia);

        if (!inspection.manifest) {
          currentRef.current = null;
          setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
          await setPlayerIdle("IDLE_NO_VALID_MEDIA");
          return;
        }
        if (inspection.sequence.length === 0) {
          currentRef.current = null;
          setState({ kind: "idle", reason: "NO_SCHEDULE" });
          await setPlayerIdle("IDLE_NO_SCHEDULE");
          return;
        }

        let changedIndex = false;
        for (const candidate of playbackCandidatesAfter(
          inspection.sequence,
          previousKey,
        )) {
          const local = matchingLocalMedia(candidate, inspection.mediaIndex);
          if (local && validLocalFile(local)) {
            const startedAt = new Date().toISOString();
            const playable = { ...candidate, localPath: local.localPath };
            if (changedIndex) saveMediaIndex(inspection.mediaIndex);
            await setPlayerPlaying(playable, startedAt);
            if (!mountedRef.current || !activeRef.current) return;
            currentRef.current = playable;
            setState({ kind: "playing", item: playable, startedAt });
            return;
          }

          if (local && local.status !== "INVALID") {
            local.status = "INVALID";
            local.requiredForOfflineOperation = false;
            changedIndex = true;
          }
          await reportPlaybackError(
            candidate,
            "local_media_unavailable",
            `A mídia local ${candidate.media.originalName} está ausente ou possui tamanho inválido.`,
          );
        }
        if (changedIndex) saveMediaIndex(inspection.mediaIndex);
        updateAvailability(false);
        currentRef.current = null;
        setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
        await setPlayerIdle("IDLE_NO_VALID_MEDIA");
      } catch (cause) {
        if (!mountedRef.current) return;
        await recordRelevantDisplayError("player", cause);
        currentRef.current = null;
        setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
        await setPlayerIdle("IDLE_NO_VALID_MEDIA");
      } finally {
        advancingRef.current = false;
        if (
          pendingSelectionRef.current &&
          mountedRef.current &&
          activeRef.current &&
          !boundaryInProgressRef.current &&
          !currentRef.current
        ) {
          pendingSelectionRef.current = false;
          void selectNext(lastCompletedKeyRef.current);
        }
      }
    },
    [inspectPlayback, updateAvailability],
  );

  const finishCurrent = useCallback(
    async (item: PlayableItem, succeeded: boolean) => {
      if (boundaryInProgressRef.current) return;
      boundaryInProgressRef.current = true;
      currentRef.current = null;
      lastCompletedKeyRef.current = item.key;
      setState({ kind: "idle", reason: "NO_SCHEDULE" });
      try {
        if (succeeded) {
          await recordPlayerSuccess(item, new Date().toISOString());
        }
        const continueWithMedia = onItemCompleteRef.current?.() ?? true;
        boundaryInProgressRef.current = false;
        if (continueWithMedia && mountedRef.current && activeRef.current) {
          await selectNext(item.key);
        }
      } finally {
        boundaryInProgressRef.current = false;
      }
    },
    [selectNext],
  );

  const completeCurrent = useCallback(async () => {
    const item = currentRef.current;
    if (!item || advancingRef.current) return;
    await finishCurrent(item, true);
  }, [finishCurrent]);

  const failCurrent = useCallback(
    async (code: string, message: string) => {
      const item = currentRef.current;
      if (!item || advancingRef.current) return;
      const mediaIndex = await loadMediaIndex();
      const local = matchingLocalMedia(item, mediaIndex);
      if (local) {
        local.status = "INVALID";
        local.requiredForOfflineOperation = false;
        saveMediaIndex(mediaIndex);
      }
      await reportPlaybackError(item, code, message);
      await finishCurrent(item, false);
    },
    [finishCurrent],
  );

  const refreshAvailability = useCallback(async () => {
    try {
      const inspection = await inspectPlayback();
      if (!mountedRef.current) return;
      updateAvailability(inspection.hasPlayableMedia);
      if (
        activeRef.current &&
        inspection.hasPlayableMedia &&
        !boundaryInProgressRef.current &&
        !currentRef.current &&
        !advancingRef.current
      ) {
        void selectNext(lastCompletedKeyRef.current);
      }
    } catch (cause) {
      if (!mountedRef.current) return;
      await recordRelevantDisplayError("player", cause);
      setAvailability((current) =>
        current.ready ? current : { ready: true, hasEligibleMedia: false },
      );
    }
  }, [inspectPlayback, selectNext, updateAvailability]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      await refreshAvailability();
      if (!cancelled) {
        timer = setTimeout(tick, MEDIA_ELIGIBILITY_REEVALUATION_MS);
      }
    };
    void tick();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      currentRef.current = null;
      boundaryInProgressRef.current = false;
      pendingSelectionRef.current = false;
      if (timer) clearTimeout(timer);
    };
  }, [refreshAvailability]);

  useEffect(() => {
    if (active) {
      if (!currentRef.current) void selectNext(lastCompletedKeyRef.current);
      return;
    }
    currentRef.current = null;
    boundaryInProgressRef.current = false;
    pendingSelectionRef.current = false;
    setState({ kind: "idle", reason: "NO_SCHEDULE" });
    void setPlayerIdle("IDLE_NO_SCHEDULE");
  }, [active, selectNext]);

  useEffect(
    () =>
      subscribeToActiveContent(async (manifest) => {
        if (!mountedRef.current) return;
        const mediaIndex = await loadMediaIndex();
        const sequence = buildPlaybackSequence(manifest, new Date());
        updateAvailability(
          sequence.some((candidate) =>
            hasValidLocalMedia(candidate, mediaIndex),
          ),
        );

        const current = currentRef.current;
        if (!current) {
          if (activeRef.current && !boundaryInProgressRef.current) {
            void selectNext(lastCompletedKeyRef.current);
          }
          return;
        }
        const transition = playerTransitionForActiveManifest(
          manifest,
          current,
          new Date(),
        );
        if (transition === "KEEP_CURRENT") return;

        // Treat replacing ACTIVE as a playback boundary. Without this guard,
        // the periodic eligibility tick can select another media item before
        // the content coordinator has switched to the products turn.
        boundaryInProgressRef.current = true;
        currentRef.current = null;
        setState({
          kind: "idle",
          reason:
            transition === "RESET_TO_IDLE"
              ? "NO_SCHEDULE"
              : "NO_VALID_MEDIA",
        });
        await setPlayerIdle(
          transition === "RESET_TO_IDLE"
            ? "IDLE_NO_SCHEDULE"
            : "STARTING",
        );
        try {
          const continueWithMedia = onItemCompleteRef.current?.() ?? true;
          boundaryInProgressRef.current = false;
          if (continueWithMedia && activeRef.current) {
            void selectNext(lastCompletedKeyRef.current);
          }
        } finally {
          boundaryInProgressRef.current = false;
        }
      }),
    [selectNext, updateAvailability],
  );

  return {
    state,
    availabilityReady: availability.ready,
    hasEligibleMedia: availability.hasEligibleMedia,
    completeCurrent,
    failCurrent,
  };
}

function matchingLocalMedia(
  item: PlaybackSequenceItem,
  media: LocalMediaFile[],
) {
  return media.find(
    (candidate) =>
      candidate.id === item.media.id &&
      candidate.sha256.toLowerCase() === item.media.sha256.toLowerCase() &&
      candidate.sizeBytes === item.media.sizeBytes &&
      candidate.status === "VALIDATED",
  );
}

function validLocalFile(media: LocalMediaFile) {
  const file = new File(media.localPath);
  return file.exists && file.size === media.sizeBytes;
}

function hasValidLocalMedia(
  item: PlaybackSequenceItem,
  media: LocalMediaFile[],
): boolean {
  const local = matchingLocalMedia(item, media);
  return Boolean(local && validLocalFile(local));
}

async function reportPlaybackError(
  item: PlaybackSequenceItem,
  code: string,
  message: string,
) {
  await recordPlayerError(item, code, message);
  await recordRelevantDisplayError("player", { code, message });
}
