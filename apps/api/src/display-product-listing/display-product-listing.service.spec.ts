import { BadRequestException, ConflictException } from "@nestjs/common";
import { DisplayProductListingStatus, Prisma } from "@prisma/client";
import { DisplayProductListingService } from "./display-product-listing.service";

const LISTING_ID = "10000000-0000-4000-8000-000000000001";
const NOW = new Date("2026-09-05T12:00:00.000Z");

function listingSummary(overrides: Record<string, unknown> = {}) {
  return {
    id: LISTING_ID,
    storeId: 1,
    description: "Ofertas do açougue",
    status: DisplayProductListingStatus.ACTIVE,
    createdAt: NOW,
    updatedAt: NOW,
    store: { id: 1, description: "Loja 1" },
    _count: { products: 0 },
    ...overrides,
  };
}

function createContext() {
  const tx: any = {
    displayProductListing: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    displayProductListingItem: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
    },
    store: { findUnique: jest.fn() },
  };
  tx.$transaction = jest.fn(async (input: any) => {
    if (Array.isArray(input)) return Promise.all(input);
    return input(tx);
  });
  const pg = { query: jest.fn() };
  const productImages = { getProductImage: jest.fn() };
  const snapshots = { invalidate: jest.fn() };
  return {
    tx,
    pg,
    productImages,
    snapshots,
    service: new DisplayProductListingService(
      tx,
      pg as never,
      productImages as never,
      snapshots as never,
    ),
  };
}

describe("DisplayProductListingService", () => {
  it("carrega somente o resumo quando a tela não precisa dos produtos", async () => {
    const { service, tx, pg } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue(
      listingSummary({ _count: { products: 324 } }),
    );

    await expect(service.get(LISTING_ID, false)).resolves.toMatchObject({
      id: LISTING_ID,
      productCount: 324,
    });
    expect(pg.query).not.toHaveBeenCalled();
  });

  it("cria uma listagem para uma loja existente", async () => {
    const { service, tx } = createContext();
    tx.store.findUnique.mockResolvedValue({ id: 1 });
    tx.displayProductListing.create.mockResolvedValue(listingSummary());

    await expect(
      service.create({
        storeId: 1,
        description: "Ofertas do açougue",
        status: DisplayProductListingStatus.ACTIVE,
      }),
    ).resolves.toMatchObject({ storeId: 1, productCount: 0 });
    expect(tx.displayProductListing.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ storeId: 1 }),
      }),
    );
  });

  it("não exclui uma Listagem enquanto ela estiver vinculada a um Display", async () => {
    const { service, tx } = createContext();
    tx.displayProductListing.deleteMany.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("foreign key", {
        code: "P2003",
        clientVersion: "7.3.0",
      }),
    );

    await expect(service.remove(LISTING_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("adiciona em lote e trata produto duplicado sem criar outra associação", async () => {
    const { service, tx, pg } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      storeId: 1,
    });
    pg.query.mockResolvedValue({
      rows: [{ idProduto: 10 }, { idProduto: 11 }],
    });
    tx.displayProductListingItem.createMany.mockResolvedValue({ count: 1 });

    await expect(
      service.addProducts(LISTING_ID, { productIds: [10, 11] }),
    ).resolves.toEqual({ requested: 2, added: 1, alreadySelected: 1 });
    expect(tx.displayProductListingItem.createMany).toHaveBeenCalledWith({
      data: [
        { listingId: LISTING_ID, productId: 10 },
        { listingId: LISTING_ID, productId: 11 },
      ],
      skipDuplicates: true,
    });
  });

  it("rejeita em lote produto que não está ativo na loja", async () => {
    const { service, tx, pg } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      storeId: 1,
    });
    pg.query.mockResolvedValue({ rows: [{ idProduto: 10 }] });

    await expect(
      service.addProducts(LISTING_ID, { productIds: [10, 99] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.displayProductListingItem.createMany).not.toHaveBeenCalled();
  });

  it("remove vários produtos em uma requisição", async () => {
    const { service, tx } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      storeId: 1,
    });
    tx.displayProductListingItem.deleteMany.mockResolvedValue({ count: 2 });
    await expect(
      service.removeProducts(LISTING_ID, { productIds: [10, 11, 12] }),
    ).resolves.toEqual({ requested: 3, removed: 2 });
  });

  it("altera destaque de um produto selecionado", async () => {
    const { service, tx, productImages, snapshots } = createContext();
    tx.displayProductListingItem.findUnique.mockResolvedValue({
      productId: 10,
    });
    productImages.getProductImage.mockResolvedValue({ imageHash: "abc" });
    tx.displayProductListingItem.updateMany.mockResolvedValue({ count: 1 });
    await expect(
      service.updateHighlight(LISTING_ID, 10, { highlight: true }),
    ).resolves.toMatchObject({ productId: 10, highlight: true });
    expect(productImages.getProductImage).toHaveBeenCalledWith(LISTING_ID, 10);
    expect(snapshots.invalidate).toHaveBeenCalledWith(LISTING_ID);
  });

  it("rejeita destaque quando o produto não possui imagem válida", async () => {
    const { service, tx, productImages } = createContext();
    tx.displayProductListingItem.findUnique.mockResolvedValue({
      productId: 10,
    });
    productImages.getProductImage.mockRejectedValue(new Error("sem imagem"));

    await expect(
      service.updateHighlight(LISTING_ID, 10, { highlight: true }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: "display_product_highlight_requires_image",
      }),
    });
    expect(tx.displayProductListingItem.updateMany).not.toHaveBeenCalled();
  });

  it("impede trocar a loja com produtos sem confirmação de limpeza", async () => {
    const { service, tx } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      storeId: 1,
      _count: { products: 3 },
    });
    tx.store.findUnique.mockResolvedValue({ id: 2 });

    await expect(
      service.update(LISTING_ID, { storeId: 2 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("troca a loja somente depois de remover os itens na mesma transação", async () => {
    const { service, tx } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      storeId: 1,
      _count: { products: 2 },
    });
    tx.store.findUnique.mockResolvedValue({ id: 2 });
    tx.displayProductListingItem.deleteMany.mockResolvedValue({ count: 2 });
    tx.displayProductListing.update.mockResolvedValue(
      listingSummary({ storeId: 2, _count: { products: 0 } }),
    );

    await service.update(LISTING_ID, {
      storeId: 2,
      clearProductsOnStoreChange: true,
    });
    expect(tx.displayProductListingItem.deleteMany).toHaveBeenCalledWith({
      where: { listingId: LISTING_ID },
    });
    expect(tx.displayProductListing.update).toHaveBeenCalled();
  });

  it("pesquisa paginada, mantém preços decimais e marca seleção/destaque", async () => {
    const { service, tx, pg } = createContext();
    tx.store.findUnique.mockResolvedValue({ id: 1 });
    tx.displayProductListing.findUnique.mockResolvedValue({ storeId: 1 });
    pg.query
      .mockResolvedValueOnce({ rows: [{ total: 2 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            idProduto: 10,
            descricaoCompleta: "Produto com oferta",
            descricaoLojaVirtual: "Oferta virtual",
            codigoBarras: "7890000000010",
            precoNormal: "12.99",
            precoOferta: "10.49",
            precoConnect: null,
            mercadologico1: 1,
            descricaoMercadologico1: "Mercearia",
            mercadologico2: 2,
            descricaoMercadologico2: "Básicos",
            mercadologico3: 3,
            descricaoMercadologico3: "Arroz",
            mercadologico4: 4,
            descricaoMercadologico4: "Tipo",
            mercadologico5: 5,
            descricaoMercadologico5: "Marca",
          },
          {
            idProduto: 11,
            descricaoCompleta: "Produto sem oferta",
            descricaoLojaVirtual: null,
            codigoBarras: "7890000000011",
            precoNormal: "7.30",
            precoOferta: null,
            precoConnect: null,
            mercadologico1: 1,
            descricaoMercadologico1: "Mercearia",
            mercadologico2: 2,
            descricaoMercadologico2: "Básicos",
            mercadologico3: 3,
            descricaoMercadologico3: "Arroz",
            mercadologico4: 4,
            descricaoMercadologico4: "Tipo",
            mercadologico5: 5,
            descricaoMercadologico5: "Marca",
          },
        ],
      });
    tx.displayProductListingItem.findMany.mockResolvedValue([
      { productId: 10, highlight: true },
    ]);

    const result = await service.searchProducts({
      storeId: 1,
      listingId: LISTING_ID,
      barcode: "007890000000010",
      description: "produto",
      merchandisingPaths: ["1.2.3"],
      page: 2,
      pageSize: 25,
    });
    expect(result).toMatchObject({ total: 2, page: 2, pageSize: 25 });
    expect(result.items[0]).toMatchObject({
      precoNormal: "12.99",
      precoOferta: "10.49",
      precoConnect: null,
      selected: true,
      highlight: true,
    });
    expect(result.items[1]).toMatchObject({
      precoNormal: "7.30",
      precoOferta: null,
      selected: false,
    });
    expect(pg.query.mock.calls[1][1].slice(-2)).toEqual([25, 25]);
  });

  it("seleciona todos os resultados filtrados em lote e sem duplicar", async () => {
    const { service, tx, pg } = createContext();
    tx.displayProductListing.findUnique.mockResolvedValue({
      id: LISTING_ID,
      storeId: 1,
    });
    pg.query.mockResolvedValue({
      rows: [{ idProduto: 10 }, { idProduto: 11 }, { idProduto: 12 }],
    });
    tx.displayProductListingItem.createMany.mockResolvedValue({ count: 2 });

    await expect(
      service.selectFiltered(LISTING_ID, {
        storeId: 1,
        description: "arroz",
        merchandisingPaths: ["1.2"],
      }),
    ).resolves.toEqual({ matched: 3, added: 2, alreadySelected: 1 });
  });

  it("pagina somente os produtos selecionados sem carregar seus dados no Web", async () => {
    const { service, tx, pg } = createContext();
    tx.store.findUnique.mockResolvedValue({ id: 1 });
    tx.displayProductListing.findUnique.mockResolvedValue({ storeId: 1 });
    tx.displayProductListingItem.findMany
      .mockResolvedValueOnce([{ productId: 10 }, { productId: 11 }])
      .mockResolvedValueOnce([{ productId: 10, highlight: false }]);
    pg.query
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            idProduto: 10,
            descricaoCompleta: "Selecionado",
            descricaoLojaVirtual: null,
            codigoBarras: "7890000000010",
            precoNormal: "2.50",
            precoOferta: null,
            precoConnect: null,
            mercadologico1: 1,
            descricaoMercadologico1: "Um",
            mercadologico2: 2,
            descricaoMercadologico2: "Dois",
            mercadologico3: 3,
            descricaoMercadologico3: "Três",
            mercadologico4: 4,
            descricaoMercadologico4: "Quatro",
            mercadologico5: 5,
            descricaoMercadologico5: "Cinco",
          },
        ],
      });

    const result = await service.searchProducts({
      storeId: 1,
      listingId: LISTING_ID,
      selectedOnly: true,
      page: 1,
      pageSize: 20,
    });
    expect(result.items).toHaveLength(1);
    expect(pg.query.mock.calls[0][1]).toContainEqual([10, 11]);
  });

  it("navega no mercadológico exigindo o caminho pai completo", async () => {
    const { service, tx, pg } = createContext();
    tx.store.findUnique.mockResolvedValue({ id: 1 });
    pg.query.mockResolvedValue({
      rows: [{ code: 30, description: "Arroz" }],
    });
    await expect(
      service.listMerchandising({
        storeId: 1,
        level: 3,
        merchandising1: 10,
        merchandising2: 20,
      }),
    ).resolves.toEqual({
      level: 3,
      parentPath: [10, 20],
      items: [{ code: 30, description: "Arroz", path: "10.20.30" }],
    });
    expect(pg.query.mock.calls[0][1]).toEqual([3, 1, 10, 20]);
    expect(pg.query.mock.calls[0][0]).not.toContain("produtoautomacao");
    expect(pg.query.mock.calls[0][0]).toContain("pc.id_situacaocadastro = 1");

    await expect(
      service.listMerchandising({
        storeId: 1,
        level: 3,
        merchandising1: 10,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
