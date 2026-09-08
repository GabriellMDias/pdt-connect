import assert from "node:assert/strict";
import test from "node:test";

import { parseContentManifestResponse } from "./content-manifest.ts";

const displayId = "40000000-0000-4000-8000-000000000001";

test("aceita manifesto intencionalmente vazio como uma nova ACTIVE válida", () => {
  const manifest = parseContentManifestResponse(
    {
      displayId,
      revision: 13,
      timeZone: "America/Sao_Paulo",
      serverTime: "2026-09-05T18:00:00.000Z",
      upToDate: false,
      productsRevision: "a".repeat(64),
      productsGeneratedAt: "2026-09-05T18:00:00.000Z",
      productsAvailable: true,
      productListings: [],
      playlists: [],
    },
    displayId,
  );

  assert.ok(manifest && !manifest.upToDate);
  assert.equal(manifest.revision, 13);
  assert.deepEqual(manifest.playlists, []);
});

test("aceita snapshot de produtos completo com preços decimais e imagem versionada", () => {
  const product = {
    idProduto: 12302,
    descricaoLojaVirtual: "Picanha maturada",
    descricaoCompleta: "PICANHA MATURATTA FRIBOI KG",
    descricao: "Picanha maturada",
    codigoBarras: "7898215157434",
    precoNormal: "50.47",
    precoOferta: "49.90",
    precoConnect: "47.90",
    emOferta: true,
    destaque: true,
    possuiImagem: true,
    imghash: "b".repeat(40),
    imageDownloadUrl: `/displays/content/product-images/10000000-0000-4000-8000-000000000001/12302/${"b".repeat(40)}`,
    imageSizeBytes: 42_000,
    imageMimeType: "image/jpeg",
  };
  const manifest = parseContentManifestResponse(
    {
      displayId,
      revision: 13,
      timeZone: "America/Sao_Paulo",
      serverTime: "2026-09-05T18:00:00.000Z",
      upToDate: false,
      productsRevision: "a".repeat(64),
      productsGeneratedAt: "2026-09-05T18:00:00.000Z",
      productsAvailable: true,
      productListings: [
        {
          id: "10000000-0000-4000-8000-000000000001",
          assignmentId: "20000000-0000-4000-8000-000000000001",
          description: "Ofertas do açougue",
          store: { id: 1, description: "Loja 1", storeName: "Centro" },
          order: 0,
          active: true,
          status: "ACTIVE",
          revision: "c".repeat(64),
          generatedAt: "2026-09-05T18:00:00.000Z",
          products: [product],
        },
      ],
      playlists: [],
    },
    displayId,
  );

  assert.ok(manifest && !manifest.upToDate);
  assert.deepEqual(manifest.productListings?.[0].products[0], product);
});

test("rejeita destaque sem imagem antes de gravar uma revisão local", () => {
  const manifest = parseContentManifestResponse(
    {
      displayId,
      revision: 13,
      timeZone: "America/Sao_Paulo",
      serverTime: "2026-09-05T18:00:00.000Z",
      upToDate: false,
      productsRevision: "a".repeat(64),
      productsGeneratedAt: "2026-09-05T18:00:00.000Z",
      productsAvailable: true,
      productListings: [
        {
          id: "10000000-0000-4000-8000-000000000001",
          assignmentId: "20000000-0000-4000-8000-000000000001",
          description: "Ofertas",
          store: { id: 1, description: null, storeName: null },
          order: 0,
          active: true,
          status: "ACTIVE",
          revision: "c".repeat(64),
          generatedAt: "2026-09-05T18:00:00.000Z",
          products: [
            {
              idProduto: 12302,
              descricaoLojaVirtual: null,
              descricaoCompleta: "PRODUTO",
              descricao: "PRODUTO",
              codigoBarras: "7898215157434",
              precoNormal: "19.90",
              precoOferta: null,
              precoConnect: null,
              emOferta: false,
              destaque: true,
              possuiImagem: false,
              imghash: null,
              imageDownloadUrl: null,
              imageSizeBytes: null,
              imageMimeType: null,
            },
          ],
        },
      ],
      playlists: [],
    },
    displayId,
  );

  assert.equal(manifest, null);
});
