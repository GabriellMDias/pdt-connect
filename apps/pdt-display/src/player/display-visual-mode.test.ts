import assert from "node:assert/strict";
import test from "node:test";

import { resolveDisplayVisualMode } from "./display-visual-mode.ts";

test("mídia em reprodução sempre ocupa o modo fullscreen", () => {
  assert.equal(resolveDisplayVisualMode({ kind: "playing" }, false), "MEDIA");
  assert.equal(resolveDisplayVisualMode({ kind: "playing" }, true), "MEDIA");
});

test("estado ocioso usa a visão de produtos quando permitido", () => {
  assert.equal(resolveDisplayVisualMode({ kind: "idle" }, false), "PRODUCTS");
});

test("apenas uso promocional nunca usa a visão de produtos", () => {
  assert.equal(
    resolveDisplayVisualMode({ kind: "idle" }, true),
    "PROMOTIONAL_IDLE",
  );
});

test("carregamento permanece neutro e não monta a visão de produtos", () => {
  assert.equal(resolveDisplayVisualMode({ kind: "loading" }, false), "LOADING");
});
