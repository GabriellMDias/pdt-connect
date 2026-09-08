import assert from "node:assert/strict";
import test from "node:test";

import type { DisplayTheme } from "./types.ts";
import {
  DISPLAY_THEME_PREVIEW_TOKENS,
  DISPLAY_PRODUCT_PREVIEW_PRODUCTS,
  buildDisplayThemePreviewPresentation,
  displayPreviewMode,
  displayThemePreviewTokens,
} from "./display-theme-preview.ts";

const THEMES: DisplayTheme[] = [
  "DEFAULT",
  "BAKERY",
  "ROTISSERIE",
  "PRODUCE",
  "BUTCHERY",
];

test("preview cobre todos os valores estáveis do enum de tema", () => {
  assert.deepEqual(
    Object.keys(DISPLAY_THEME_PREVIEW_TOKENS).sort(),
    [...THEMES].sort(),
  );
  for (const theme of THEMES) {
    const tokens = displayThemePreviewTokens(theme);
    assert.equal(tokens.id, theme);
    assert.equal("subtitle" in tokens, false);
    assert.match(tokens.headerImageUrl, /^\/display-theme-headers\/.+\.jpg$/);
  }
});

test("preview mantém sete produtos demonstrativos", () => {
  assert.equal(DISPLAY_PRODUCT_PREVIEW_PRODUCTS.length, 7);
});

test("tema PRODUCE é apresentado como FLV", () => {
  assert.equal(displayThemePreviewTokens("PRODUCE").title, "FLV");
});

test("apenas uso promocional troca o preview para mídia fullscreen", () => {
  assert.equal(displayPreviewMode(false), "PRODUCTS");
  assert.equal(displayPreviewMode(true), "MEDIA_ONLY");
});

test("preview reflete logo, rodapé e orientação sem salvar o formulário", () => {
  const vertical = buildDisplayThemePreviewPresentation({
    theme: "ROTISSERIE",
    showLogo: false,
    footerText: "  Almoço servido até as 14h  ",
    verticalLayout: true,
    promotionalOnly: false,
  });
  assert.equal(vertical.showLogo, false);
  assert.equal(vertical.footerText, "Almoço servido até as 14h");
  assert.equal(vertical.verticalLayout, true);

  const horizontal = buildDisplayThemePreviewPresentation({
    theme: "DEFAULT",
    showLogo: true,
    footerText: "",
    verticalLayout: false,
    promotionalOnly: false,
  });
  assert.equal(horizontal.showLogo, true);
  assert.equal(horizontal.footerText, "Bem-vindo ao seu supermercado");
  assert.equal(horizontal.verticalLayout, false);
});
