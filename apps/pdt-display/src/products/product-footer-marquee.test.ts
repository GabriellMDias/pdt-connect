import assert from "node:assert/strict";
import test from "node:test";

import {
  PRODUCT_FOOTER_MARQUEE_GAP_PX,
  productFooterMarqueeDurationMs,
  shouldAnimateProductFooter,
} from "./product-footer-marquee.ts";

test("mantém texto estático quando cabe ou ocupa exatamente o limite", () => {
  assert.equal(shouldAnimateProductFooter(399, 400), false);
  assert.equal(shouldAnimateProductFooter(400, 400), false);
});

test("anima somente quando a largura renderizada ultrapassa o rodapé", () => {
  assert.equal(shouldAnimateProductFooter(400.01, 400), true);
  assert.equal(shouldAnimateProductFooter(1_800, 400), true);
  assert.equal(shouldAnimateProductFooter(Number.NaN, 400), false);
});

test("calcula duração pela distância completa, incluindo o espaço do loop", () => {
  const shortDuration = productFooterMarqueeDurationMs(550);
  const longDuration = productFooterMarqueeDurationMs(1_100);

  assert.equal(
    shortDuration,
    Math.round(((550 + PRODUCT_FOOTER_MARQUEE_GAP_PX) / 55) * 1_000),
  );
  assert.ok(longDuration > shortDuration);
});
