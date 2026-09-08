import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const api = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
const component = readFileSync(
  new URL("./ProductImageThumbnail.tsx", import.meta.url),
  "utf8",
);
const editor = readFileSync(
  new URL("./ProductListingEditorPage.tsx", import.meta.url),
  "utf8",
);

test("carrega a imagem somente pelo endpoint autenticado do PDT Connect", () => {
  assert.match(
    api,
    /\$\{BASE\}\/\$\{listingId\}\/products\/\$\{productId\}\/image/,
  );
  assert.match(api, /headers: authHeaders\(token\)/);
  assert.doesNotMatch(api, /mobilesim/i);
  assert.doesNotMatch(component, /mobilesim/i);
});

test("usa carregamento sob demanda e não apresenta erro global", () => {
  assert.match(component, /IntersectionObserver/);
  assert.match(component, /AbortController/);
  assert.match(component, /Sem imagem/);
  assert.doesNotMatch(component, /toast\./);
});

test("libera URLs locais e mantém a imagem proporcional", () => {
  assert.match(component, /URL\.revokeObjectURL/);
  assert.match(component, /object-contain/);
  assert.match(component, /loading="lazy"/);
});

test("substitui o placeholder da coluna sem alterar as colunas existentes", () => {
  for (const header of [
    "Selecionado",
    "ID",
    "Descrição Loja Virtual",
    "Código de Barras",
    "Preço Normal",
    "Preço Oferta",
    "Preço Connect",
    "Destaque",
    "Imagem",
  ]) {
    assert.match(editor, new RegExp(`header: "${header}"`));
  }
  assert.match(editor, /<ProductImageThumbnail/);
});
