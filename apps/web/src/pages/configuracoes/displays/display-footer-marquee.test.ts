import assert from "node:assert/strict";
import test from "node:test";

import {
  DISPLAY_FOOTER_MARQUEE_GAP_PX,
  displayFooterMarqueeDurationMs,
  shouldAnimateDisplayFooter,
} from "./display-footer-marquee.ts";

test("preview não anima texto que cabe ou ocupa exatamente o limite", () => {
  assert.equal(shouldAnimateDisplayFooter(499, 500), false);
  assert.equal(shouldAnimateDisplayFooter(500, 500), false);
});

test("preview anima texto ligeiramente maior e texto muito grande", () => {
  assert.equal(shouldAnimateDisplayFooter(500.01, 500), true);
  assert.equal(shouldAnimateDisplayFooter(2_500, 500), true);
});

test("preview calcula a duração pela largura e pelo espaçamento do loop", () => {
  const first = displayFooterMarqueeDurationMs(550);
  const second = displayFooterMarqueeDurationMs(1_100);

  assert.equal(
    first,
    Math.round(((550 + DISPLAY_FOOTER_MARQUEE_GAP_PX) / 55) * 1_000),
  );
  assert.ok(second > first);
});
