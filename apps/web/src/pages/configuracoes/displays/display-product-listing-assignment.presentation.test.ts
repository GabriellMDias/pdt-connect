import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const details = readFileSync(
  new URL("./DisplayDetailsPage.tsx", import.meta.url),
  "utf8",
);
const section = readFileSync(
  new URL("./DisplayProductListingsSection.tsx", import.meta.url),
  "utf8",
);
const picker = readFileSync(
  new URL("./DisplayProductListingPickerModal.tsx", import.meta.url),
  "utf8",
);
const api = readFileSync(new URL("./api.ts", import.meta.url), "utf8");

test("organiza Listagens na aba Produtos do Display", () => {
  assert.match(details, /key: "products", label: "Produtos"/);
  assert.match(details, /title="Listagens de Produtos"/);
  assert.match(details, /<DisplayProductListingsSection/);
});

test("oferece vínculo, status, remoção e ordenação persistida", () => {
  assert.match(section, /Vincular Listagem/);
  assert.match(section, /toggleProductListing/);
  assert.match(section, /removeProductListing/);
  assert.match(section, /reorderProductListings/);
  assert.match(section, /Mover para cima/);
  assert.match(section, /Mover para baixo/);
  assert.match(
    section,
    /A Listagem, seus produtos e vínculos com outros Displays serão preservados/,
  );
});

test("mantém visíveis Listagem inativa e divergência de Loja", () => {
  assert.match(
    section,
    /Esta Listagem foi inativada, mas o vínculo foi preservado/,
  );
  assert.match(
    section,
    /Loja desta Listagem é diferente da Loja configurada no\s+Display/,
  );
  assert.match(section, /highlightCount/);
});

test("modal pesquisa e pagina somente opções disponíveis", () => {
  assert.match(picker, /listAvailableProductListings/);
  assert.match(picker, /Pesquisar pela descrição/);
  assert.match(picker, /<PaginationBar/);
  assert.match(picker, /Somente Listagens ativas e ainda não vinculadas/);
});

test("cliente usa rotas próprias do Display para todas as mutações", () => {
  assert.match(api, /listProductListings/);
  assert.match(api, /addProductListing/);
  assert.match(api, /toggleProductListing/);
  assert.match(api, /removeProductListing/);
  assert.match(api, /reorderProductListings/);
  assert.match(api, /product-listings\/available/);
});
