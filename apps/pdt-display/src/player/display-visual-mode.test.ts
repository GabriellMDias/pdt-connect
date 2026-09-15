import assert from "node:assert/strict";
import test from "node:test";

import { resolveDisplayVisualMode } from "./display-visual-mode.ts";

test("mídia só ocupa fullscreen durante seu turno e com source ativo", () => {
  assert.equal(
    resolveDisplayVisualMode({
      turn: "MEDIA",
      mediaState: { kind: "playing" },
      availabilityReady: true,
    }),
    "MEDIA",
  );
});

test("turno de produtos monta a visão de produtos", () => {
  assert.equal(
    resolveDisplayVisualMode({
      turn: "PRODUCTS",
      mediaState: { kind: "idle" },
      availabilityReady: true,
    }),
    "PRODUCTS",
  );
});

test("sem turno exibe estado neutro", () => {
  assert.equal(
    resolveDisplayVisualMode({
      turn: null,
      mediaState: { kind: "idle" },
      availabilityReady: true,
    }),
    "EMPTY",
  );
});

test("carregamento inicial mantém o estado de preparação visível", () => {
  assert.equal(
    resolveDisplayVisualMode({
      turn: null,
      mediaState: { kind: "loading" },
      availabilityReady: false,
    }),
    "LOADING",
  );
});

test("transição para uma mídia usa fundo silencioso após a carga inicial", () => {
  assert.equal(
    resolveDisplayVisualMode({
      turn: "MEDIA",
      mediaState: { kind: "loading" },
      availabilityReady: true,
    }),
    "MEDIA_TRANSITION",
  );
});
