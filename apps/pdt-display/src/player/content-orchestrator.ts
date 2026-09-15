export type ContentPlaybackStrategy =
  | "IDLE"
  | "MEDIA_ONLY"
  | "PRODUCTS_ONLY"
  | "ALTERNATING";

export type ContentPlaybackTurn = "MEDIA" | "PRODUCTS" | null;

export type ContentAvailability = {
  promotionalOnly: boolean;
  hasEligibleMedia: boolean;
  hasEligibleProducts: boolean;
};

export function resolveContentPlaybackStrategy({
  promotionalOnly,
  hasEligibleMedia,
  hasEligibleProducts,
}: ContentAvailability): ContentPlaybackStrategy {
  if (promotionalOnly) return hasEligibleMedia ? "MEDIA_ONLY" : "IDLE";
  if (hasEligibleMedia && hasEligibleProducts) return "ALTERNATING";
  if (hasEligibleMedia) return "MEDIA_ONLY";
  if (hasEligibleProducts) return "PRODUCTS_ONLY";
  return "IDLE";
}

export function reconcileContentPlaybackTurn(
  strategy: ContentPlaybackStrategy,
  currentTurn: ContentPlaybackTurn,
  options: { mediaItemInProgress?: boolean } = {},
): ContentPlaybackTurn {
  // Uma imagem ou um vídeo que apenas perdeu elegibilidade por horário termina
  // normalmente. Remoções da ACTIVE são encerradas pelo player de mídia antes
  // desta reconciliação e, portanto, não chegam aqui como item em andamento.
  if (currentTurn === "MEDIA" && options.mediaItemInProgress) return "MEDIA";

  if (strategy === "MEDIA_ONLY") return "MEDIA";
  if (strategy === "PRODUCTS_ONLY") return "PRODUCTS";
  if (strategy === "ALTERNATING") return currentTurn ?? "PRODUCTS";
  return null;
}

export function contentTurnAfterCompletion(
  strategy: ContentPlaybackStrategy,
  completedTurn: Exclude<ContentPlaybackTurn, null>,
): ContentPlaybackTurn {
  if (strategy === "MEDIA_ONLY") return "MEDIA";
  if (strategy === "PRODUCTS_ONLY") return "PRODUCTS";
  if (strategy === "ALTERNATING") {
    return completedTurn === "MEDIA" ? "PRODUCTS" : "MEDIA";
  }
  return null;
}
