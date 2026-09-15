import { useEventListener } from "expo";
import { useKeepAwake } from "expo-keep-awake";
import { VideoView, useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import type {
  DisplayConfiguration,
  LinkedDisplayCredential,
} from "../display/types";
import { ProductView } from "../products/ProductView";
import { useActiveProductView } from "../products/use-active-product-view";
import { colors } from "../theme";
import {
  contentTurnAfterCompletion,
  reconcileContentPlaybackTurn,
  resolveContentPlaybackStrategy,
  type ContentPlaybackStrategy,
  type ContentPlaybackTurn,
} from "./content-orchestrator";
import { resolveDisplayVisualMode } from "./display-visual-mode";
import type { PlayableItem } from "./use-display-player";
import { useDisplayPlayer } from "./use-display-player";
import { playbackRenderKey } from "./player-domain";
import { useDisplayWeather } from "../weather/use-display-weather";

type Props = {
  displayId: string;
  credential: LinkedDisplayCredential;
  configuration: DisplayConfiguration;
  connection: "checking" | "online" | "offline";
};

export function DisplayPlayer({
  displayId,
  credential,
  configuration,
  connection,
}: Props) {
  useKeepAwake();
  const { width, height } = useWindowDimensions();
  const [turn, setTurn] = useState<ContentPlaybackTurn>(null);
  const strategyRef = useRef<ContentPlaybackStrategy>("IDLE");
  const handleProductPageComplete = useCallback(() => {
    setTurn(
      contentTurnAfterCompletion(strategyRef.current, "PRODUCTS"),
    );
  }, []);
  const handleMediaItemComplete = useCallback(() => {
    const nextTurn = contentTurnAfterCompletion(
      strategyRef.current,
      "MEDIA",
    );
    setTurn(nextTurn);
    return nextTurn === "MEDIA";
  }, []);
  const products = useActiveProductView(configuration.listTransitionSeconds, {
    active: turn === "PRODUCTS",
    onPageComplete: handleProductPageComplete,
  });
  const {
    state,
    availabilityReady: mediaAvailabilityReady,
    hasEligibleMedia,
    completeCurrent,
    failCurrent,
  } = useDisplayPlayer(displayId, {
    active: turn === "MEDIA",
    onItemComplete: handleMediaItemComplete,
  });
  const strategy = resolveContentPlaybackStrategy({
    promotionalOnly: configuration.promotionalOnly,
    hasEligibleMedia,
    hasEligibleProducts: products.hasEligibleProducts,
  });
  strategyRef.current = strategy;
  const availabilityReady = products.ready && mediaAvailabilityReady;

  useEffect(() => {
    setTurn((currentTurn) =>
      reconcileContentPlaybackTurn(strategy, currentTurn, {
        mediaItemInProgress:
          currentTurn === "MEDIA" && state.kind === "playing",
      }),
    );
  }, [state.kind, strategy]);

  const weather = useDisplayWeather(credential, configuration);
  const verticalWidth = Math.min(width, Math.round((height * 9) / 16));
  const visualMode = resolveDisplayVisualMode({
    turn,
    mediaState: state,
    availabilityReady,
  });

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.stage,
          configuration.verticalLayout && { width: verticalWidth },
        ]}
      >
        {visualMode === "MEDIA" && state.kind === "playing" ? (
          <View testID="media-view" style={styles.contentArea}>
            {state.item.media.type === "IMAGE" ? (
              <ImageItem
                key={playbackRenderKey(state.item, state.startedAt)}
                item={state.item}
                onComplete={completeCurrent}
                onError={() =>
                  failCurrent(
                    "image_render_failed",
                    `Não foi possível exibir ${state.item.media.originalName}.`,
                  )
                }
              />
            ) : (
              <VideoItem
                key={playbackRenderKey(state.item, state.startedAt)}
                item={state.item}
                onComplete={completeCurrent}
                onError={(message) =>
                  failCurrent("video_playback_failed", message)
                }
              />
            )}
          </View>
        ) : visualMode === "PRODUCTS" ? (
          <ProductView
            configuration={configuration}
            weather={weather}
            products={products}
          />
        ) : visualMode === "MEDIA_TRANSITION" ? (
          <View testID="media-transition-view" style={styles.mediaTransition} />
        ) : visualMode === "LOADING" ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={colors.brand.secondary} />
            <Text style={styles.emptyTitle}>Preparando conteúdo</Text>
          </View>
        ) : (
          <View testID="empty-content-view" style={styles.emptyState}>
            <Text style={styles.emptyTitle}>
              Nenhum conteúdo programado no momento
            </Text>
            <Text style={styles.emptyText}>
              {configuration.promotionalOnly
                ? "Nenhuma playlist de mídia está elegível agora."
                : "Aguardando uma playlist ou Listagem de Produtos elegível."}
            </Text>
          </View>
        )}
      </View>

      {connection !== "online" && (
        <View pointerEvents="none" style={styles.offlineBadge}>
          <View style={styles.offlineDot} />
          <Text style={styles.offlineText}>
            {connection === "offline" ? "OFFLINE" : "CONECTANDO"}
          </Text>
        </View>
      )}
    </View>
  );
}

function ImageItem({
  item,
  onComplete,
  onError,
}: {
  item: PlayableItem;
  onComplete: () => void | Promise<void>;
  onError: () => void | Promise<void>;
}) {
  const [loaded, setLoaded] = useState(false);
  const completedRef = useRef(false);
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      void onComplete();
    }, item.displaySeconds * 1_000);
    return () => clearTimeout(timer);
  }, [item.displaySeconds, loaded, onComplete]);
  useEffect(() => {
    const watchdog = setTimeout(() => {
      if (loaded || completedRef.current) return;
      completedRef.current = true;
      void onError();
    }, 15_000);
    return () => clearTimeout(watchdog);
  }, [loaded, onError]);

  return (
    <View style={styles.mediaContainer}>
      <Image
        source={{ uri: item.localPath }}
        resizeMode="contain"
        style={styles.media}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (completedRef.current) return;
          completedRef.current = true;
          void onError();
        }}
      />
    </View>
  );
}

function VideoItem({
  item,
  onComplete,
  onError,
}: {
  item: PlayableItem;
  onComplete: () => void | Promise<void>;
  onError: (message: string) => void | Promise<void>;
}) {
  const finishedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const player = useVideoPlayer(
    { uri: item.localPath, contentType: "progressive" },
    (instance) => {
      instance.loop = false;
      instance.keepScreenOnWhilePlaying = true;
      instance.play();
    },
  );

  useEventListener(player, "playToEnd", () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    void onComplete();
  });
  useEventListener(player, "statusChange", ({ status, error }) => {
    if (status === "readyToPlay") {
      setReady(true);
      if (!player.playing) player.play();
    }
    if (status === "error" && !finishedRef.current) {
      finishedRef.current = true;
      void onError(
        error?.message ||
          `Não foi possível reproduzir ${item.media.originalName}.`,
      );
    }
  });

  useEffect(() => {
    const watchdog = setTimeout(() => {
      if (ready || finishedRef.current) return;
      finishedRef.current = true;
      void onError(
        `O vídeo ${item.media.originalName} não iniciou no tempo esperado.`,
      );
    }, 30_000);
    return () => clearTimeout(watchdog);
  }, [item.media.originalName, onError, ready]);

  useEffect(
    () => () => {
      try {
        player.pause();
        player.replace(null);
      } catch {
        // O hook nativo também libera o player durante o unmount.
      }
    },
    [player],
  );

  return (
    <View style={styles.mediaContainer}>
      {!ready && (
        <ActivityIndicator
          style={styles.mediaLoader}
          size="large"
          color={colors.brand.secondary}
        />
      )}
      <VideoView
        player={player}
        style={styles.media}
        nativeControls={false}
        contentFit="contain"
        fullscreenOptions={{ enable: false }}
        requiresLinearPlayback
        onFirstFrameRender={() => setReady(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background.shell,
  },
  stage: {
    width: "100%",
    height: "100%",
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#11110F",
  },
  contentArea: { flex: 1 },
  mediaTransition: { flex: 1, backgroundColor: "#000000" },
  mediaContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000000",
  },
  media: { width: "100%", height: "100%" },
  mediaLoader: { position: "absolute", zIndex: 2 },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background.shell,
    padding: 72,
  },
  emptyTitle: {
    color: colors.text.primary,
    fontSize: 42,
    fontWeight: "800",
    marginTop: 18,
  },
  emptyText: {
    color: colors.text.muted,
    fontSize: 22,
    marginTop: 14,
    textAlign: "center",
  },
  offlineBadge: {
    position: "absolute",
    top: 22,
    right: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    backgroundColor: "rgba(31, 31, 28, 0.86)",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  offlineDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.status.warning,
  },
  offlineText: {
    color: colors.text.secondary,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.3,
  },
});
