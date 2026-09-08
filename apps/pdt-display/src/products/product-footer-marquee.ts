export const PRODUCT_FOOTER_MARQUEE_SPEED_PX_PER_SECOND = 55;
export const PRODUCT_FOOTER_MARQUEE_GAP_PX = 72;
export const PRODUCT_FOOTER_MARQUEE_INITIAL_DELAY_MS = 900;

export function shouldAnimateProductFooter(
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

export function productFooterMarqueeDurationMs(
  textWidth: number,
  gapWidth = PRODUCT_FOOTER_MARQUEE_GAP_PX,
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
    ((textWidth + gapWidth) / PRODUCT_FOOTER_MARQUEE_SPEED_PX_PER_SECOND) *
      1_000,
  );
}
