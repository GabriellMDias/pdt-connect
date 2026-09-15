import assert from "node:assert/strict";
import test from "node:test";

import {
  contentTurnAfterCompletion,
  reconcileContentPlaybackTurn,
  resolveContentPlaybackStrategy,
  type ContentAvailability,
} from "./content-orchestrator.ts";

function strategy(overrides: Partial<ContentAvailability> = {}) {
  return resolveContentPlaybackStrategy({
    promotionalOnly: false,
    hasEligibleMedia: false,
    hasEligibleProducts: false,
    ...overrides,
  });
}

test("promocional=true ignora produtos quando mídia e produtos existem", () => {
  assert.equal(
    strategy({
      promotionalOnly: true,
      hasEligibleMedia: true,
      hasEligibleProducts: true,
    }),
    "MEDIA_ONLY",
  );
});

test("promocional=true com somente mídia usa mídia", () => {
  assert.equal(
    strategy({ promotionalOnly: true, hasEligibleMedia: true }),
    "MEDIA_ONLY",
  );
});

test("promocional=true com somente produtos fica sem conteúdo", () => {
  assert.equal(
    strategy({ promotionalOnly: true, hasEligibleProducts: true }),
    "IDLE",
  );
});

test("promocional=false com somente mídia usa mídia", () => {
  assert.equal(strategy({ hasEligibleMedia: true }), "MEDIA_ONLY");
});

test("promocional=false com somente produtos usa produtos", () => {
  assert.equal(strategy({ hasEligibleProducts: true }), "PRODUCTS_ONLY");
});

test("promocional=false com mídia e produtos alterna", () => {
  assert.equal(
    strategy({ hasEligibleMedia: true, hasEligibleProducts: true }),
    "ALTERNATING",
  );
});

test("promocional=false sem conteúdo fica ocioso", () => {
  assert.equal(strategy(), "IDLE");
});

test("true para false volta ao fluxo misto depois da mídia atual", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(
    reconcileContentPlaybackTurn(mixed, "MEDIA", {
      mediaItemInProgress: true,
    }),
    "MEDIA",
  );
  assert.equal(contentTurnAfterCompletion(mixed, "MEDIA"), "PRODUCTS");
});

test("false para true interrompe o agendamento de novas páginas", () => {
  const mediaOnly = strategy({
    promotionalOnly: true,
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(
    reconcileContentPlaybackTurn(mediaOnly, "PRODUCTS"),
    "MEDIA",
  );
});

test("adicionar playlist durante produtos incorpora mídia após a página", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(reconcileContentPlaybackTurn(mixed, "PRODUCTS"), "PRODUCTS");
  assert.equal(contentTurnAfterCompletion(mixed, "PRODUCTS"), "MEDIA");
});

test("remover playlist durante modo misto mantém somente produtos", () => {
  const productsOnly = strategy({ hasEligibleProducts: true });
  assert.equal(
    reconcileContentPlaybackTurn(productsOnly, "PRODUCTS"),
    "PRODUCTS",
  );
  assert.equal(contentTurnAfterCompletion(productsOnly, "PRODUCTS"), "PRODUCTS");
});

test("adicionar Listagem durante mídia incorpora produtos após o item", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(
    reconcileContentPlaybackTurn(mixed, "MEDIA", {
      mediaItemInProgress: true,
    }),
    "MEDIA",
  );
  assert.equal(contentTurnAfterCompletion(mixed, "MEDIA"), "PRODUCTS");
});

test("remover última Listagem mantém somente a sequência de mídia", () => {
  const mediaOnly = strategy({ hasEligibleMedia: true });
  assert.equal(reconcileContentPlaybackTurn(mediaOnly, "PRODUCTS"), "MEDIA");
  assert.equal(contentTurnAfterCompletion(mediaOnly, "MEDIA"), "MEDIA");
});

test("agendamento que torna mídia elegível entra no ciclo seguinte", () => {
  const productsOnly = strategy({ hasEligibleProducts: true });
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(reconcileContentPlaybackTurn(productsOnly, null), "PRODUCTS");
  assert.equal(reconcileContentPlaybackTurn(mixed, "PRODUCTS"), "PRODUCTS");
  assert.equal(contentTurnAfterCompletion(mixed, "PRODUCTS"), "MEDIA");
});

test("agendamento que torna mídia inelegível não agenda outra mídia", () => {
  const productsOnly = strategy({ hasEligibleProducts: true });
  assert.equal(contentTurnAfterCompletion(productsOnly, "MEDIA"), "PRODUCTS");
});

test("reinício offline com ACTIVE dos dois tipos começa deterministicamente por produtos", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  assert.equal(reconcileContentPlaybackTurn(mixed, null), "PRODUCTS");
});

test("vídeo em execução termina antes da troca causada pelo horário", () => {
  const productsOnly = strategy({ hasEligibleProducts: true });
  assert.equal(
    reconcileContentPlaybackTurn(productsOnly, "MEDIA", {
      mediaItemInProgress: true,
    }),
    "MEDIA",
  );
  assert.equal(contentTurnAfterCompletion(productsOnly, "MEDIA"), "PRODUCTS");
});

test("reconciliações repetidas são idempotentes e não criam novos ciclos", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  let turn = reconcileContentPlaybackTurn(mixed, null);
  for (let index = 0; index < 20; index += 1) {
    turn = reconcileContentPlaybackTurn(mixed, turn);
  }
  assert.equal(turn, "PRODUCTS");
});

test("alternância mantém exatamente uma fronteira por item ou página", () => {
  const mixed = strategy({
    hasEligibleMedia: true,
    hasEligibleProducts: true,
  });
  let turn = reconcileContentPlaybackTurn(mixed, null);
  const sequence = [turn];
  for (let index = 0; index < 5; index += 1) {
    turn = contentTurnAfterCompletion(mixed, turn!);
    sequence.push(turn);
  }
  assert.deepEqual(sequence, [
    "PRODUCTS",
    "MEDIA",
    "PRODUCTS",
    "MEDIA",
    "PRODUCTS",
    "MEDIA",
  ]);
});
