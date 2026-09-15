import assert from "node:assert/strict";
import test from "node:test";

import type { DisplayTheme } from "../display/types.ts";
import {
  PRODUCT_HEADER_GRADIENT_LOCATIONS,
  PRODUCT_HEADER_VISUAL,
  PRODUCT_VIEW_THEMES,
  buildProductViewPresentation,
  productHeaderGradientColors,
  productViewTheme,
} from "./product-theme.ts";

const THEMES: DisplayTheme[] = [
  "DEFAULT",
  "BAKERY",
  "ROTISSERIE",
  "PRODUCE",
  "BUTCHERY",
];

test("define uma identidade completa para cada tema persistido", () => {
  assert.deepEqual(Object.keys(PRODUCT_VIEW_THEMES).sort(), [...THEMES].sort());
  for (const theme of THEMES) {
    const tokens = productViewTheme(theme);
    assert.equal(tokens.id, theme);
    assert.ok(tokens.title);
    assert.equal("subtitle" in tokens, false);
    assert.ok(tokens.headerImage);
    assert.match(tokens.header, /^#[0-9A-F]{6}$/i);
    assert.match(tokens.accent, /^#[0-9A-F]{6}$/i);
    assert.match(tokens.footer, /^#[0-9A-F]{6}$/i);
  }
});

test("preserva PRODUCE como valor estável para o tema FLV", () => {
  assert.equal(productViewTheme("PRODUCE").title, "FLV");
});

test("replica os stops e a opacidade oficiais da preview Web no cabeçalho", () => {
  assert.equal(PRODUCT_HEADER_VISUAL.heightPercent, "13.6%");
  assert.equal(PRODUCT_HEADER_VISUAL.photoToneOpacity, 0.14);
  assert.deepEqual(PRODUCT_HEADER_GRADIENT_LOCATIONS, [0, 0.38, 0.72, 1]);
  assert.deepEqual(productHeaderGradientColors("#241F1E"), [
    "#241F1E",
    "#241F1E",
    "#241F1E00",
    "#241F1E00",
  ]);
});

test("aplica logo, rodapé e orientação diretamente da configuração", () => {
  const hiddenLogo = buildProductViewPresentation({
    theme: "BAKERY",
    showLogo: false,
    footerText: "  Padaria aberta até as 20h  ",
    verticalLayout: true,
  });
  assert.equal(hiddenLogo.showLogo, false);
  assert.equal(hiddenLogo.footerText, "Padaria aberta até as 20h");
  assert.equal(hiddenLogo.verticalLayout, true);

  const visibleLogo = buildProductViewPresentation({
    theme: "DEFAULT",
    showLogo: true,
    footerText: null,
    verticalLayout: false,
  });
  assert.equal(visibleLogo.showLogo, true);
  assert.equal(visibleLogo.footerText, "Bem-vindo ao seu supermercado");
  assert.equal(visibleLogo.verticalLayout, false);
});
