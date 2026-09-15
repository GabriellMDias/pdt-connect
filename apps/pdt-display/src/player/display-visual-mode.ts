import type { ContentPlaybackTurn } from "./content-orchestrator";
import type { DisplayPlayerViewState } from "./use-display-player";

export type DisplayVisualMode =
  | "MEDIA"
  | "MEDIA_TRANSITION"
  | "PRODUCTS"
  | "EMPTY"
  | "LOADING";

export function resolveDisplayVisualMode(input: {
  turn: ContentPlaybackTurn;
  mediaState: Pick<DisplayPlayerViewState, "kind">;
  availabilityReady: boolean;
}): DisplayVisualMode {
  if (!input.availabilityReady) return "LOADING";
  if (input.turn === "PRODUCTS") return "PRODUCTS";
  if (input.turn === "MEDIA") {
    return input.mediaState.kind === "playing" ? "MEDIA" : "MEDIA_TRANSITION";
  }
  return "EMPTY";
}
