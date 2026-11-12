import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BalancoService } from '../adm/balanco/balanco.service';
import { ConsumoService } from '../adm/consumo/consumo.service';
import { StockWriteOffService } from '../adm/stock-write-off/stock-write-off.service';
import { ProducaoService } from '../adm/producao/producao.service';
import { TrocaService } from '../adm/troca/troca.service';
import { MobileSyncCatalogService } from './mobile-sync.catalog.service';

describe('MobileSyncCatalogService', () => {
  let service: MobileSyncCatalogService;

  const trocaServiceMock = {
    listProductsForMobile: jest.fn(),
    listReasonsForMobile: jest.fn(),
  };
  const consumoServiceMock = {
    listReasonsForMobile: jest.fn(),
  };
  const writeOffServiceMock = {
    assertStorePermission: jest.fn(),
    listReasonsForMobile: jest.fn(),
  };
  const balancoServiceMock = {
    listHeadersForMobile: jest.fn(),
  };
  const producaoServiceMock = {
    listRecipesForMobile: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MobileSyncCatalogService,
        { provide: TrocaService, useValue: trocaServiceMock },
        { provide: ConsumoService, useValue: consumoServiceMock },
        { provide: StockWriteOffService, useValue: writeOffServiceMock },
        { provide: BalancoService, useValue: balancoServiceMock },
        { provide: ProducaoService, useValue: producaoServiceMock },
      ],
    }).compile();

    service = module.get<MobileSyncCatalogService>(MobileSyncCatalogService);
  });

  it('deve retornar o catalogo de produtos de ruptura', async () => {
    trocaServiceMock.listProductsForMobile.mockResolvedValue([
      {
        id: 10,
        barcode: '789',
        barcodes: ['789', '790'],
        description: 'Produto Teste',
        packageQuantity: 1,
        packagingTypeId: 2,
        packagingDescription: 'UN',
        shelfCode: '12',
        activeStatus: true,
        decimalAllowed: false,
        quantityScale: 0,
        salePrice: 10.9,
        stockQuantity: 14,
        exchangeQuantity: 2,
        averageCostWithTax: 7.5,
        grossWeight: 1.1,
        temperature: 4.5,
      },
    ]);

    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: 'rupture.products', storeId: 5 },
    );

    expect(trocaServiceMock.listProductsForMobile).toHaveBeenCalledWith(5);
    expect(response.domain).toBe('rupture.products');
    expect(response.storeId).toBe(5);
    expect(response.items).toHaveLength(1);
    expect(response.items[0]).toMatchObject({
      barcodes: ['789', '790'],
      temperature: 4.5,
    });
    expect(response.total).toBe(1);
  });

  it('deve retornar o catalogo de motivos de troca', async () => {
    trocaServiceMock.listReasonsForMobile.mockResolvedValue([
      {
        id: 1,
        description: 'Avaria',
        activeStatus: true,
      },
    ]);

    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: 'exchange.reasons', storeId: 5 },
    );

    expect(trocaServiceMock.listReasonsForMobile).toHaveBeenCalledTimes(1);
    expect(response.domain).toBe('exchange.reasons');
    expect(response.items).toHaveLength(1);
    expect(response.total).toBe(1);
  });

  it('deve retornar o catalogo de tipos de consumo', async () => {
    consumoServiceMock.listReasonsForMobile.mockResolvedValue([
      {
        id: 8,
        description: 'Consumo Interno',
        activeStatus: true,
      },
    ]);

    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: 'consumption.reasons', storeId: 5 },
    );

    expect(consumoServiceMock.listReasonsForMobile).toHaveBeenCalledTimes(1);
    expect(response.domain).toBe('consumption.reasons');
    expect(response.items).toHaveLength(1);
  });

  it('deve rejeitar dominio nao suportado', async () => {
    await expect(
      service.pullCatalog(
        { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
        { domain: 'unsupported.domain' as never, storeId: 5 },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(['breakage', 'loss'] as const)('consulta motivos de %s com a permissão da loja', async (routine) => {
    writeOffServiceMock.listReasonsForMobile.mockResolvedValue([
      { id: 1, description: 'Avaria', activeStatus: true },
    ]);
    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: `${routine}.reasons`, storeId: 5 },
    );
    expect(writeOffServiceMock.assertStorePermission).toHaveBeenCalledWith(routine, 1, 5);
    expect(writeOffServiceMock.listReasonsForMobile).toHaveBeenCalledWith(routine);
    expect(response).toMatchObject({ domain: `${routine}.reasons`, storeId: 5, total: 1 });
  });

  it('deve retornar o catalogo de receitas de producao', async () => {
    producaoServiceMock.listRecipesForMobile.mockResolvedValue([
      {
        id: 3,
        description: 'Pao Frances',
        activeStatus: true,
        outputs: [
          {
            recipeOutputId: 31,
            productId: 401,
            yieldQuantity: 1,
          },
          {
            recipeOutputId: 32,
            productId: 402,
            yieldQuantity: 1,
          },
        ],
        inputs: [
          {
            recipeInputId: 901,
            productId: 101,
            recipePackageQuantity: 1,
            productPackageQuantity: 1,
            deductStock: true,
            conversionFactor: 1,
          },
        ],
      },
    ]);

    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: 'production.recipes', storeId: 5 },
    );

    expect(producaoServiceMock.listRecipesForMobile).toHaveBeenCalledWith(5);
    expect(response.domain).toBe('production.recipes');
    expect(response.items).toHaveLength(1);
    expect(response.items[0]).toMatchObject({
      id: 3,
      outputs: expect.arrayContaining([
        expect.objectContaining({ productId: 401 }),
        expect.objectContaining({ productId: 402 }),
      ]),
      inputs: expect.arrayContaining([
        expect.objectContaining({ productId: 101, deductStock: true }),
      ]),
    });
  });

  it('deve retornar o catalogo de balancos', async () => {
    balancoServiceMock.listHeadersForMobile.mockResolvedValue([
      {
        id: 77,
        description: 'Balanco Rotativo',
        stockLabel: 'Loja',
        statusCode: 0,
      },
    ]);

    const response = await service.pullCatalog(
      { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 },
      { domain: 'balance.headers', storeId: 5 },
    );

    expect(balancoServiceMock.listHeadersForMobile).toHaveBeenCalledWith(5);
    expect(response.domain).toBe('balance.headers');
    expect(response.items).toHaveLength(1);
    expect(response.items[0]).toMatchObject({
      id: 77,
      stockLabel: 'Loja',
      statusCode: 0,
    });
  });

  it('serve apenas alterações e exclusões da revisão da mesma loja', async () => {
    const actor = { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 };
    const products = Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      stockQuantity: 0,
      barcodes: [String(78900 + index)],
    }));
    trocaServiceMock.listProductsForMobile.mockResolvedValue(products);
    const initial = await service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: null,
    });
    expect(initial).toMatchObject({ syncMode: 'full', total: 12 });
    expect(initial.cursor).toMatch(/^[a-f0-9]{64}$/);

    const reordered = [...products].reverse();
    trocaServiceMock.listProductsForMobile.mockResolvedValue(reordered);
    await expect(service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: initial.cursor,
    })).resolves.toMatchObject({
      cursor: initial.cursor, syncMode: 'delta', total: 12, items: [], removedProductIds: [],
    });

    const changed = { ...products[0], stockQuantity: 2, barcodes: ['777'] };
    trocaServiceMock.listProductsForMobile.mockResolvedValue([changed, ...products.slice(1, -1)]);
    const delta = await service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: initial.cursor,
    });
    expect(delta).toMatchObject({
      syncMode: 'delta', total: 11, items: [changed], removedProductIds: [12],
    });
    expect(delta.cursor).not.toBe(initial.cursor);
    await expect(service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 6, productRevision: initial.cursor,
    })).resolves.toMatchObject({ syncMode: 'full', total: 11 });
  });

  it('mantém o catálogo completo para clientes legados e revisões desconhecidas', async () => {
    const actor = { id: 1, email: 'user@test.com', permissions: [], codigoUsuarioVrMaster: 501 };
    const items = [{ id: 1, barcodes: ['123'] }];
    trocaServiceMock.listProductsForMobile.mockResolvedValue(items);
    await expect(service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5,
    })).resolves.toMatchObject({ cursor: null, items });
    await expect(service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: 'a'.repeat(64),
    })).resolves.toMatchObject({ syncMode: 'full', items });

    const initial = await service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: null,
    });
    trocaServiceMock.listProductsForMobile.mockResolvedValue([]);
    await expect(service.pullCatalog(actor, {
      domain: 'stock.products', storeId: 5, productRevision: initial.cursor,
    })).resolves.toMatchObject({ syncMode: 'full', total: 0, items: [] });
  });
});
