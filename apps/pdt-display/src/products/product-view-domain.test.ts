import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ContentProductListing } from "../content/content-manifest.ts";
import {
  buildProductPages,
  eligibleHighlightProducts,
  formatBrazilianPrice,
  highlightForVisit,
  highlightPresentation,
  nextProductPageIndex,
  productName,
  tablePricePresentation,
  type DisplayProduct,
  type DisplayProductListing,
} from "./product-view-domain.ts";

describe("real product view domain", () => {
  const paginationCases: Array<[number, number[]]> = [
    [7, [7]],
    [8, [7, 1]],
    [15, [7, 7, 1]],
    [20, [7, 7, 6]],
  ];
  for (const [count, sizes] of paginationCases) {
    it(`pagina ${count} produtos em blocos de até sete`, () => {
      const pages = buildProductPages([listing("A", 0, products(count))]);
      assert.deepEqual(
        pages.map((page) => page.products.length),
        sizes,
      );
      assert.deepEqual(
        pages.map((page) => page.pageNumber),
        sizes.map((_, index) => index + 1),
      );
    });
  }

  it("decide a coluna APP separadamente para cada página", () => {
    const items = products(8);
    items[7] = product(8, { precoConnect: "8.90" });
    const pages = buildProductPages([listing("A", 0, items)]);
    assert.equal(pages[0].showConnectColumn, false);
    assert.equal(pages[1].showConnectColumn, true);

    items[0] = product(1, { precoConnect: "9.90" });
    assert.equal(
      buildProductPages([listing("A", 0, items)])[0].showConnectColumn,
      true,
    );
  });

  it("preserva a ordem das Listagens e percorre todas as páginas em ciclo", () => {
    const pages = buildProductPages([
      listing("B", 1, products(15)),
      listing("A", 0, products(8)),
    ]);
    assert.deepEqual(
      pages.map((page) => page.key),
      ["A:1", "A:2", "B:1", "B:2", "B:3"],
    );
    assert.equal(nextProductPageIndex(pages, 4), 0);
  });

  it("usa descrição da loja virtual e recorre à descrição completa", () => {
    assert.equal(productName(product(1)), "Produto virtual 1");
    assert.equal(
      productName(product(1, { descricaoLojaVirtual: null })),
      "PRODUTO COMPLETO 1",
    );
  });

  it("mantém oferta e Connect simultâneos sem alterar sua prioridade", () => {
    const item = product(1, {
      precoNormal: "50.47",
      precoOferta: "44.90",
      precoConnect: "42.90",
    });
    assert.deepEqual(highlightPresentation(item), {
      callout: "CONNECT",
      lines: ["BAIXE O APP", "ATIVE E PAGUE"],
      price: "42.90",
    });
    assert.equal(item.precoOferta, "44.90");
  });

  it("mantém preço normal simples e apresenta normal riscado ao lado da oferta", () => {
    assert.deepEqual(
      tablePricePresentation(product(1, { precoNormal: "19.90" })),
      { normal: "19.90", offer: null, strikeNormal: false },
    );
    assert.deepEqual(
      tablePricePresentation(
        product(2, {
          precoNormal: "50.47",
          precoOferta: "44.90",
          precoConnect: "39.90",
        }),
      ),
      { normal: "50.47", offer: "44.90", strikeNormal: true },
    );
  });

  it("aplica prioridade Connect, Oferta e Destaque no card", () => {
    assert.equal(
      highlightPresentation(product(1, { precoConnect: "9.90" })).callout,
      "CONNECT",
    );
    assert.equal(
      highlightPresentation(product(2, { precoOferta: "8.90" })).callout,
      "OFFER",
    );
    assert.equal(
      highlightPresentation(product(3, { destaque: true })).callout,
      "HIGHLIGHT",
    );
  });

  it("exige imagem local e uma regra comercial para ser elegível", () => {
    const valid = product(1, { destaque: true });
    const noImage = product(2, {
      destaque: true,
      possuiImagem: false,
      imghash: null,
      imageSizeBytes: null,
      imageMimeType: null,
      localImagePath: null,
    });
    const noRule = product(3, { destaque: false });
    assert.deepEqual(
      eligibleHighlightProducts(listing("A", 0, [valid, noImage, noRule])).map(
        (item) => item.idProduto,
      ),
      [1],
    );
  });

  it("faz round-robin determinístico entre vários destaques", () => {
    const items = [
      product(1, { destaque: true }),
      product(2, { destaque: true }),
    ];
    assert.equal(highlightForVisit(items, 0)?.idProduto, 1);
    assert.equal(highlightForVisit(items, 1)?.idProduto, 2);
    assert.equal(highlightForVisit(items, 2)?.idProduto, 1);
  });

  it("recalcula páginas sem restaurar produto removido", () => {
    const before = buildProductPages([listing("A", 0, products(8))]);
    const after = buildProductPages([listing("A", 0, products(7))]);
    assert.equal(before.length, 2);
    assert.equal(after.length, 1);
    assert.equal(
      after[0].products.some((item) => item.idProduto === 8),
      false,
    );
  });

  it("formata preços sem conversão financeira por float", () => {
    assert.equal(formatBrazilianPrice("19.9"), "19,90");
    assert.equal(formatBrazilianPrice("1234.56"), "1.234,56");
    assert.equal(formatBrazilianPrice(null), "-");
  });
});

function products(count: number): DisplayProduct[] {
  return Array.from({ length: count }, (_, index) => product(index + 1));
}

function product(
  idProduto: number,
  overrides: Partial<DisplayProduct> = {},
): DisplayProduct {
  const imghash = idProduto.toString(16).padStart(40, "a").slice(-40);
  return {
    idProduto,
    descricaoLojaVirtual: `Produto virtual ${idProduto}`,
    descricaoCompleta: `PRODUTO COMPLETO ${idProduto}`,
    descricao: `Produto virtual ${idProduto}`,
    codigoBarras: `789${idProduto}`,
    precoNormal: "19.90",
    precoOferta: null,
    precoConnect: null,
    emOferta: false,
    destaque: false,
    possuiImagem: true,
    imghash,
    imageDownloadUrl: null,
    imageSizeBytes: 100,
    imageMimeType: "image/jpeg",
    localImagePath: `/products/${imghash}`,
    ...overrides,
  };
}

function listing(
  id: string,
  order: number,
  items: DisplayProduct[],
): DisplayProductListing {
  return {
    id,
    assignmentId: `assignment-${id}`,
    description: `Listagem ${id}`,
    store: { id: 1, description: "Loja", storeName: "Centro" },
    order,
    active: true,
    status: "ACTIVE",
    revision: "c".repeat(64),
    generatedAt: "2026-09-06T12:00:00.000Z",
    products: items,
  } satisfies ContentProductListing & { products: DisplayProduct[] };
}
