import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { ContentProductListing } from "./content-manifest.ts";
import {
  buildProductSyncPlan,
  isProductSnapshotComplete,
  shouldStageProductSnapshot,
  type LocalProductImage,
} from "./product-sync-planner.ts";

const HASH_A = "a".repeat(40);
const HASH_B = "b".repeat(40);

describe("product sync planner", () => {
  it("não recria STAGING quando somente a revisão de mídia mudou", () => {
    assert.equal(shouldStageProductSnapshot(HASH_A, HASH_A), false);
    assert.equal(shouldStageProductSnapshot(HASH_A, HASH_B), true);
    assert.equal(shouldStageProductSnapshot(null, HASH_A), true);
  });

  it("força reparo quando uma imagem da ACTIVE não existe mais", () => {
    const listing = makeListing([imageProduct(1, HASH_A)]);
    assert.equal(
      isProductSnapshotComplete([listing], [localImage(HASH_A)]),
      true,
    );
    assert.equal(isProductSnapshotComplete([listing], []), false);
    assert.equal(isProductSnapshotComplete([makeListing([])], []), true);
  });

  it("primeira sincronização baixa somente hashes únicos", () => {
    const listing = makeListing([
      imageProduct(1, HASH_A),
      imageProduct(2, HASH_A),
    ]);
    assert.deepEqual(buildProductSyncPlan([listing], []), {
      reusableImageHashes: [],
      downloads: [
        {
          imghash: HASH_A,
          downloadUrl: `/image/${HASH_A}`,
          sizeBytes: 100,
          mimeType: "image/jpeg",
        },
      ],
      pendingBytes: 100,
    });
  });

  it("mudança somente de preço não baixa novamente o mesmo imghash", () => {
    const listing = makeListing([
      { ...imageProduct(1, HASH_A), precoNormal: "18.90" },
    ]);
    assert.equal(
      buildProductSyncPlan([listing], [localImage(HASH_A)]).downloads.length,
      0,
    );
  });

  it("novo imghash baixa a nova imagem e não reutiliza a antiga", () => {
    const plan = buildProductSyncPlan(
      [makeListing([imageProduct(1, HASH_B)])],
      [localImage(HASH_A)],
    );
    assert.deepEqual(plan.reusableImageHashes, []);
    assert.deepEqual(
      plan.downloads.map((item) => item.imghash),
      [HASH_B],
    );
    assert.equal(plan.pendingBytes, 100);
  });

  it("rejeita metadados diferentes para o mesmo imghash estável", () => {
    const listing = makeListing([
      { ...imageProduct(1, HASH_A), imageSizeBytes: 101 },
    ]);

    assert.throws(
      () => buildProductSyncPlan([listing], [localImage(HASH_A)]),
      /mudou de tamanho ou MIME type/,
    );
  });

  it("produto ou Listagem removida não mantém imagem no plano novo", () => {
    assert.deepEqual(
      buildProductSyncPlan([makeListing([])], [localImage(HASH_A)]),
      { reusableImageHashes: [], downloads: [], pendingBytes: 0 },
    );
    assert.deepEqual(buildProductSyncPlan([], [localImage(HASH_A)]), {
      reusableImageHashes: [],
      downloads: [],
      pendingBytes: 0,
    });
  });
});

function localImage(imghash: string): LocalProductImage {
  return {
    imghash,
    localPath: `/products/${imghash}`,
    sizeBytes: 100,
    mimeType: "image/jpeg",
    status: "VALIDATED",
  };
}

function imageProduct(idProduto: number, imghash: string) {
  return {
    idProduto,
    descricaoLojaVirtual: "Produto",
    descricaoCompleta: "Produto completo",
    descricao: "Produto",
    codigoBarras: `789${idProduto}`,
    precoNormal: "19.90",
    precoOferta: null,
    precoConnect: null,
    emOferta: false,
    destaque: true,
    possuiImagem: true,
    imghash,
    imageDownloadUrl: `/image/${imghash}`,
    imageSizeBytes: 100,
    imageMimeType: "image/jpeg",
  };
}

function makeListing(products: ReturnType<typeof imageProduct>[]) {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    assignmentId: "20000000-0000-4000-8000-000000000001",
    description: "Ofertas",
    store: { id: 1, description: "Loja 1", storeName: "Matriz" },
    order: 0,
    active: true,
    status: "ACTIVE",
    revision: "c".repeat(64),
    generatedAt: "2026-09-06T12:00:00.000Z",
    products,
  } satisfies ContentProductListing;
}
