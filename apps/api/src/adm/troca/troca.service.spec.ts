import { TrocaService } from './troca.service';

describe('TrocaService catalogo mobile', () => {
  it('consulta e normaliza a temperatura maxima do produto', async () => {
    const pg = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: 10,
            barcode: '789',
            description: 'Produto refrigerado',
            packageQuantity: '1',
            packagingTypeId: 2,
            packagingDescription: 'UN',
            shelfCode: 'A1',
            activeStatus: true,
            decimalAllowed: false,
            quantityScale: 0,
            salePrice: '10.9',
            stockQuantity: '14',
            exchangeQuantity: '2',
            averageCostWithTax: '7.5',
            grossWeight: '1.1',
            temperature: '4.5',
          },
        ],
      }),
    };
    const service = new TrocaService(pg as never, {} as never, {} as never);

    const products = await service.listProductsForMobile(7);

    expect(pg.query).toHaveBeenCalledWith(
      expect.stringContaining('p.temperatura AS temperature'),
      [7],
    );
    expect(products[0]).toMatchObject({ id: 10, temperature: 4.5 });
  });

  it('preserva temperatura null como produto sem limite', async () => {
    const pg = {
      query: jest.fn().mockResolvedValue({
        rows: [
          {
            id: 11,
            description: 'Produto sem limite',
            activeStatus: true,
            decimalAllowed: false,
            quantityScale: 0,
            temperature: null,
          },
        ],
      }),
    };
    const service = new TrocaService(pg as never, {} as never, {} as never);

    const products = await service.listProductsForMobile(7);

    expect(products[0].temperature).toBeNull();
  });
});
