import { DisplayProductListingStatus } from "@prisma/client";
import {
  buildProductListingSnapshotRevision,
  DisplayProductSnapshotService,
  type DisplayProductSnapshotProduct,
} from "./display-product-snapshot.service";

const LISTING_ID = "10000000-0000-4000-8000-000000000001";

function row(overrides: Record<string, unknown> = {}) {
  return {
    idProduto: 10,
    descricaoCompleta: "Produto completo",
    descricaoLojaVirtual: "Produto virtual",
    codigoBarras: "7898215157434",
    precoNormal: "19.90",
    precoOferta: null,
    precoConnect: null,
    mercadologico1: 1,
    descricaoMercadologico1: "Mercearia",
    mercadologico2: null,
    descricaoMercadologico2: null,
    mercadologico3: null,
    descricaoMercadologico3: null,
    mercadologico4: null,
    descricaoMercadologico4: null,
    mercadologico5: null,
    descricaoMercadologico5: null,
    ...overrides,
  };
}

function product(overrides: Partial<DisplayProductSnapshotProduct> = {}) {
  return {
    idProduto: 10,
    descricaoLojaVirtual: "Produto virtual",
    descricaoCompleta: "Produto completo",
    descricao: "Produto virtual",
    codigoBarras: "7898215157434",
    precoNormal: "19.90",
    precoOferta: null,
    precoConnect: null,
    emOferta: false,
    destaque: true,
    possuiImagem: true,
    imghash: "a".repeat(40),
    imageDownloadUrl: `/displays/content/product-images/${LISTING_ID}/10/${"a".repeat(40)}`,
    imageSizeBytes: 2048,
    imageMimeType: "image/jpeg",
    ...overrides,
  } satisfies DisplayProductSnapshotProduct;
}

function revision(products: DisplayProductSnapshotProduct[]) {
  return buildProductListingSnapshotRevision({
    id: LISTING_ID,
    description: "Ofertas",
    store: { id: 1, description: "Loja 1", storeName: "Matriz" },
    status: DisplayProductListingStatus.ACTIVE,
    products,
  });
}

function createContext() {
  const prisma: any = {
    displayProductListingAssignment: { findMany: jest.fn() },
    displayProductListing: { findUniqueOrThrow: jest.fn() },
  };
  const pg = { query: jest.fn() };
  const images = { getProductImageForStore: jest.fn() };
  const config = { get: jest.fn() };
  const service = new DisplayProductSnapshotService(
    prisma,
    pg as never,
    images as never,
    config as never,
  );
  prisma.displayProductListing.findUniqueOrThrow.mockResolvedValue({
    id: LISTING_ID,
    storeId: 1,
    description: "Ofertas",
    status: DisplayProductListingStatus.ACTIVE,
    store: { id: 1, description: "Loja 1", storeName: "Matriz" },
    products: [
      { productId: 10, highlight: true },
      { productId: 11, highlight: true },
      { productId: 12, highlight: false },
    ],
  });
  pg.query.mockResolvedValue({
    rows: [
      row(),
      row({
        idProduto: 11,
        codigoBarras: "7898215157435",
        precoNormal: "24.90",
        precoOferta: "21.90",
        precoConnect: "20.90",
      }),
      row({
        idProduto: 12,
        codigoBarras: "7898215157436",
        precoNormal: "8.50",
        precoConnect: null,
      }),
    ],
  });
  images.getProductImageForStore.mockImplementation(
    (_storeId: number, productId: number) =>
      productId === 11
        ? Promise.reject(new Error("sem imagem"))
        : Promise.resolve({
            imageHash: productId === 10 ? "a".repeat(40) : "b".repeat(40),
            mimeType: "image/jpeg",
            sizeBytes: 2048n,
          }),
  );
  return { service, prisma, pg, images };
}

describe("DisplayProductSnapshotService", () => {
  it("monta a fotografia de preços e só mantém Destaque com imagem válida", async () => {
    const { service } = createContext();
    const snapshot = await service.getListingSnapshot(LISTING_ID);

    expect(snapshot.products[0]).toMatchObject({
      precoNormal: "19.90",
      precoOferta: null,
      precoConnect: null,
      emOferta: false,
      destaque: true,
      possuiImagem: true,
    });
    expect(snapshot.products[1]).toMatchObject({
      precoNormal: "24.90",
      precoOferta: "21.90",
      precoConnect: "20.90",
      emOferta: true,
      destaque: false,
      possuiImagem: false,
      imghash: null,
    });
    expect(snapshot.products[2].precoConnect).toBeNull();
  });

  it("mantém revisão estável e muda com preço, oferta ou imghash", () => {
    const base = product();
    const original = revision([base]);
    expect(revision([{ ...base }])).toBe(original);
    expect(revision([{ ...base, precoNormal: "20.00" }])).not.toBe(original);
    expect(
      revision([{ ...base, precoOferta: "18.00", emOferta: true }]),
    ).not.toBe(original);
    expect(revision([{ ...base, precoConnect: "17.50" }])).not.toBe(original);
    expect(revision([{ ...base, imghash: "c".repeat(40) }])).not.toBe(original);
  });

  it("duas TVs com a mesma Listagem reutilizam o snapshot no TTL", async () => {
    const { service, prisma, pg, images } = createContext();
    prisma.displayProductListingAssignment.findMany.mockResolvedValue([
      { id: "assignment", position: 0, listingId: LISTING_ID },
    ]);

    const [first, second] = await Promise.all([
      service.getDisplaySnapshot("display-a"),
      service.getDisplaySnapshot("display-b"),
    ]);

    expect(first.revision).toBe(second.revision);
    expect(
      prisma.displayProductListing.findUniqueOrThrow,
    ).toHaveBeenCalledTimes(1);
    expect(pg.query).toHaveBeenCalledTimes(1);
    expect(images.getProductImageForStore).toHaveBeenCalledTimes(3);
  });
});
