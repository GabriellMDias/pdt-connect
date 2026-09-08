import type { DisplayPlayerViewState } from "./use-display-player";

export type DisplayVisualMode =
  | "MEDIA"
  | "PRODUCTS"
  | "PROMOTIONAL_IDLE"
  | "LOADING";

export function resolveDisplayVisualMode(
  state: Pick<DisplayPlayerViewState, "kind">,
  promotionalOnly: boolean,
): DisplayVisualMode {
  if (state.kind === "playing") return "MEDIA";
  if (state.kind === "loading") return "LOADING";
  return promotionalOnly ? "PROMOTIONAL_IDLE" : "PRODUCTS";
}
