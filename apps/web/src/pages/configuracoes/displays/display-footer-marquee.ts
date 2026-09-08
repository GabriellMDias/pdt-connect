export const DISPLAY_FOOTER_MARQUEE_SPEED_PX_PER_SECOND = 55;
export const DISPLAY_FOOTER_MARQUEE_GAP_PX = 48;
export const DISPLAY_FOOTER_MARQUEE_INITIAL_DELAY_MS = 900;

export function shouldAnimateDisplayFooter(
  textWidth: number,
  containerWidth: number,
): boolean {
  return (
    Number.isFinite(textWidth) &&
    Number.isFinite(containerWidth) &&
    textWidth > 0 &&
    containerWidth > 0 &&
    textWidth > containerWidth
  );
}

export function displayFooterMarqueeDurationMs(
  textWidth: number,
  gapWidth = DISPLAY_FOOTER_MARQUEE_GAP_PX,
): number {
  if (
    !Number.isFinite(textWidth) ||
    !Number.isFinite(gapWidth) ||
    textWidth <= 0 ||
    gapWidth < 0
  ) {
    return 0;
  }

  return Math.round(
    ((textWidth + gapWidth) / DISPLAY_FOOTER_MARQUEE_SPEED_PX_PER_SECOND) *
      1_000,
  );
}
