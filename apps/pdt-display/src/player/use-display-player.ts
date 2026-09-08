import { File } from "expo-file-system";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import {
  loadManifest,
  loadMediaIndex,
  loadProgrammingState,
  saveMediaIndex,
} from "../content/content-store";
import { subscribeToActiveContent } from "../content/content-activation";
import { recordRelevantDisplayError } from "../display/display-telemetry";
import type { LocalMediaFile } from "../storage";
import {
  buildPlaybackSequence,
  playbackCandidatesAfter,
  playerTransitionForActiveManifest,
  type ActiveContentPlayerTransition,
  type PlaybackSequenceItem,
} from "./player-domain";
import {
  recordPlayerError,
  recordPlayerSuccess,
  setPlayerIdle,
  setPlayerPlaying,
} from "./player-telemetry";

const NO_SCHEDULE_REEVALUATION_MS = 5_000;
const INVALID_MEDIA_REEVALUATION_MS = 15_000;

export type PlayableItem = PlaybackSequenceItem & { localPath: string };

export type DisplayPlayerViewState =
  | { kind: "loading" }
  | { kind: "idle"; reason: "NO_SCHEDULE" | "NO_VALID_MEDIA" }
  | { kind: "playing"; item: PlayableItem; startedAt: string };

export function useDisplayPlayer(displayId: string) {
  const [state, setState] = useState<DisplayPlayerViewState>({
    kind: "loading",
  });
  const mountedRef = useRef(true);
  const currentRef = useRef<PlayableItem | null>(null);
  const advancingRef = useRef(false);
  const pendingSelectionRef = useRef(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleIdleRetry = useCallback(
    (advance: () => Promise<void>, delay: number) => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => void advance(), delay);
    },
    [],
  );

  const selectNext = useCallback(
    async (previousKey: string | null) => {
      if (!mountedRef.current) return;
      if (advancingRef.current) {
        pendingSelectionRef.current = true;
        return;
      }
      advancingRef.current = true;
      try {
        const programming = await loadProgrammingState();
        const manifest = await loadManifest(
          "active",
          programming.active?.revision,
          displayId,
        );
        if (!mountedRef.current) return;
        if (!manifest) {
          currentRef.current = null;
          setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
          await setPlayerIdle("IDLE_NO_VALID_MEDIA");
          scheduleIdleRetry(
            () => selectNext(null),
            INVALID_MEDIA_REEVALUATION_MS,
          );
          return;
        }

        const sequence = buildPlaybackSequence(manifest, new Date());
        if (sequence.length === 0) {
          currentRef.current = null;
          setState({ kind: "idle", reason: "NO_SCHEDULE" });
          await setPlayerIdle("IDLE_NO_SCHEDULE");
          scheduleIdleRetry(
            () => selectNext(null),
            NO_SCHEDULE_REEVALUATION_MS,
          );
          return;
        }

        const mediaIndex = await loadMediaIndex();
        let changedIndex = false;
        for (const candidate of playbackCandidatesAfter(
          sequence,
          previousKey,
        )) {
          const local = matchingLocalMedia(candidate, mediaIndex);
          if (local && validLocalFile(local)) {
            const startedAt = new Date().toISOString();
            const playable = { ...candidate, localPath: local.localPath };
            if (changedIndex) saveMediaIndex(mediaIndex);
            await setPlayerPlaying(playable, startedAt);
            if (!mountedRef.current) return;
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
        if (changedIndex) saveMediaIndex(mediaIndex);
        currentRef.current = null;
        setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
        await setPlayerIdle("IDLE_NO_VALID_MEDIA");
        scheduleIdleRetry(
          () => selectNext(null),
          INVALID_MEDIA_REEVALUATION_MS,
        );
      } catch (cause) {
        if (!mountedRef.current) return;
        await recordRelevantDisplayError("player", cause);
        currentRef.current = null;
        setState({ kind: "idle", reason: "NO_VALID_MEDIA" });
        await setPlayerIdle("IDLE_NO_VALID_MEDIA");
        scheduleIdleRetry(
          () => selectNext(null),
          INVALID_MEDIA_REEVALUATION_MS,
        );
      } finally {
        advancingRef.current = false;
        if (pendingSelectionRef.current && mountedRef.current) {
          pendingSelectionRef.current = false;
          void selectNext(null);
        }
      }
    },
    [displayId, scheduleIdleRetry],
  );

  const completeCurrent = useCallback(async () => {
    const item = currentRef.current;
    if (!item || advancingRef.current) return;
    currentRef.current = null;
    await recordPlayerSuccess(item, new Date().toISOString());
    await selectNext(item.key);
  }, [selectNext]);

  const failCurrent = useCallback(
    async (code: string, message: string) => {
      const item = currentRef.current;
      if (!item || advancingRef.current) return;
      currentRef.current = null;
      const mediaIndex = await loadMediaIndex();
      const local = matchingLocalMedia(item, mediaIndex);
      if (local) {
        local.status = "INVALID";
        local.requiredForOfflineOperation = false;
        saveMediaIndex(mediaIndex);
      }
      await reportPlaybackError(item, code, message);
      await selectNext(item.key);
    },
    [selectNext],
  );

  useEffect(() => {
    mountedRef.current = true;
    void selectNext(null);
    return () => {
      mountedRef.current = false;
      currentRef.current = null;
      pendingSelectionRef.current = false;
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [selectNext]);

  useEffect(
    () =>
      subscribeToActiveContent(async (manifest) => {
        if (!mountedRef.current) return;
        const current = currentRef.current;
        const transition = playerTransitionForActiveManifest(
          manifest,
          current,
          new Date(),
        );
        if (transition === "KEEP_CURRENT") return;

        if (idleTimerRef.current) {
          clearTimeout(idleTimerRef.current);
          idleTimerRef.current = null;
        }
        currentRef.current = null;
        await transitionAwayFromRemovedContent(transition, setState);
        if (!mountedRef.current) return;

        await selectNext(null);
      }),
    [scheduleIdleRetry, selectNext],
  );

  return { state, completeCurrent, failCurrent };
}

async function transitionAwayFromRemovedContent(
  transition: Exclude<ActiveContentPlayerTransition, "KEEP_CURRENT">,
  setState: Dispatch<SetStateAction<DisplayPlayerViewState>>,
) {
  const hasScheduledItems = transition === "RESET_AND_SELECT";
  setState(
    hasScheduledItems
      ? { kind: "loading" }
      : { kind: "idle", reason: "NO_SCHEDULE" },
  );
  await setPlayerIdle(
    hasScheduledItems ? "STARTING" : "IDLE_NO_SCHEDULE",
  );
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

async function reportPlaybackError(
  item: PlaybackSequenceItem,
  code: string,
  message: string,
) {
  await recordPlayerError(item, code, message);
  await recordRelevantDisplayError("player", { code, message });
}
