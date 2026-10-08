import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OkrCompradoresService } from './okr-compradores.service';

describe('OKR access and stock drill-down', () => {
  const query = jest.fn().mockResolvedValue({ rows: [] });
  const upsert = jest.fn().mockResolvedValue({});
  const prisma = {
    userPermission: { findMany: jest.fn().mockResolvedValue([{ storeId: 1 }]), findFirst: jest.fn().mockResolvedValue(null) },
    okrBuyerResponsibility: { findMany: jest.fn().mockResolvedValue([{ mercadologico1: 10 }]) },
    okrBuyerTarget: { upsert, findMany: jest.fn().mockResolvedValue([]) },
  };
  const service = new OkrCompradoresService({ query } as any, prisma as any);
  const target = { mercadologico1: 10, periodType: 'WEEKLY' as const, referenceDate: '2026-10-04', marginOnSale: 25 };
  beforeEach(() => jest.clearAllMocks());

  it('uses the weekly target when weekly and monthly targets both exist', async () => {
    query.mockResolvedValueOnce({ rows: [{ mercadologicoId: 10, margemSobreVenda: 20 }] });
    prisma.okrBuyerTarget.findMany.mockResolvedValueOnce([
      { mercadologico1: 10, periodType: 'WEEKLY', marginOnSale: 18 },
      { mercadologico1: 10, periodType: 'MONTHLY', marginOnSale: 25 },
    ]);
    const rows = await service.resumo(0, [1], '2026-09-28', '2026-10-04', null, 'WEEKLY');
    expect(rows[0]).toMatchObject({ target: 18, targetPeriod: 'WEEKLY', status: 'ATINGIDA' });
  });

  it('does not silently substitute a monthly target for a missing weekly target', async () => {
    query.mockResolvedValueOnce({ rows: [{ mercadologicoId: 10, margemSobreVenda: 20 }] });
    prisma.okrBuyerTarget.findMany.mockResolvedValueOnce([{ mercadologico1: 10, periodType: 'MONTHLY', marginOnSale: 25 }]);
    const rows = await service.resumo(0, [1], '2026-09-28', '2026-10-04', null, 'WEEKLY');
    expect(rows[0]).toMatchObject({ target: null, status: 'SEM_META' });
  });

  it('uses the monthly target explicitly', async () => {
    query.mockResolvedValueOnce({ rows: [{ mercadologicoId: 10, margemSobreVenda: 20 }] });
    prisma.okrBuyerTarget.findMany.mockResolvedValueOnce([{ mercadologico1: 10, periodType: 'MONTHLY', marginOnSale: 25 }]);
    const rows = await service.resumo(0, [1], '2026-09-01', '2026-09-30', null, 'MONTHLY');
    expect(rows[0]).toMatchObject({ target: 25, status: 'ABAIXO' });
  });

  it.each(['2026-02-30', '2026-9-30', 'invalid'])('rejects invalid stock reference %s before querying VR', async (referenceDate) => {
    await expect(service.coberturaEstoque(0, [1], referenceDate)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects inverted date ranges before querying VR', async () => {
    await expect(service.resumo(0, [1], '2026-10-02', '2026-10-01', null)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('maps VR buyer 8 to PDT user 9 for coverage', async () => {
    prisma.okrBuyerResponsibility.findMany.mockResolvedValueOnce([{ mercadologico1: 4 }, { mercadologico1: 11 }]);
    await service.coberturaEstoque(0, [1], '2026-10-01', 8);
    expect(prisma.okrBuyerResponsibility.findMany).toHaveBeenCalledWith({ where: { userId: 9 }, select: { mercadologico1: true } });
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', [4, 11]]);
  });

  it('keeps Thiago VR sales under the active Kaua buyer filter', async () => {
    query.mockResolvedValueOnce({ rows: [{ mercadologicoId: 10, margemSobreVenda: 20 }] });
    await service.resumo(0, [1], '2026-10-01', '2026-10-05', 8);
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', '2026-10-05', [8, 7]]);
  });

  it('intersects the selected buyer with the signed-in buyer responsibilities', async () => {
    prisma.okrBuyerResponsibility.findMany.mockResolvedValueOnce([{ mercadologico1: 10 }]);
    prisma.okrBuyerResponsibility.findMany.mockResolvedValueOnce([{ mercadologico1: 4 }]);
    await service.coberturaEstoque(2, [1], '2026-10-01', 8);
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', []]);
  });

  it.each([7, 9])('rejects inactive or non-VR buyer id %s', async (buyerId) => {
    await expect(service.coberturaEstoque(0, [1], '2026-10-01', buyerId)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('keeps the selected buyer filter in stock product drill-down', async () => {
    prisma.okrBuyerResponsibility.findMany.mockResolvedValueOnce([{ mercadologico1: 4 }]);
    await service.estoqueDetalhe(0, [1], 'ruptura', '2026-10-01', 30, 'products', 1, 4, 8);
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', 30, 1, 4, [4]]);
  });

  it('lists only VR buyers whose OKR responsibilities are configured', async () => {
    await service.listarCompradores(2);
    expect(query.mock.calls[0][1]).toEqual([[8]]);
  });

  it('blocks OKR reads for users outside Kaua, Richard and Michael', async () => {
    await expect(service.listarCompradores(4)).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).not.toHaveBeenCalled();
  });

  it('classifies rupture products against all sales in their market', async () => {
    query.mockResolvedValueOnce({ rows: [{ productId: 20, descricao: 'Produto em ruptura', estoque: 0, stockValue: 0 }] });
    query.mockResolvedValueOnce({ rows: [{ productId: 10, faturamento: 50 }, { productId: 20, faturamento: 25 }, { productId: 30, faturamento: 25 }] });
    const rows = await service.estoqueDetalhe(9, [1], 'ruptura', '2026-10-01', 30, 'products', 1, 10);
    expect(rows[0].curvaAbc).toBe('C');
    expect(query.mock.calls[1][1]).toEqual([1, 10, '2026-10-01']);
  });

  it('adds ABC classes to coverage product drill-down', async () => {
    query.mockResolvedValueOnce({ rows: [{ productId: 20, descricao: 'Produto com cobertura', estoque: 10, stockValue: 100 }] });
    query.mockResolvedValueOnce({ rows: [{ productId: 20, faturamento: 100 }] });
    const rows = await service.coberturaDetalhe(9, [1], '2026-10-01', 'MAIS_90', 'products', 1, 10);
    expect(rows[0].curvaAbc).toBe('C');
    expect(query.mock.calls[1][1]).toEqual([1, 10, '2026-10-01']);
  });

  it('does not invent ABC for a product without sales in the window', async () => {
    query.mockResolvedValueOnce({ rows: [{ productId: 99, estoque: 10, stockValue: 100 }] });
    query.mockResolvedValueOnce({ rows: [{ productId: 10, faturamento: 50 }] });
    const rows = await service.estoqueDetalhe(9, [1], 'sem-venda', '2026-10-01', 60, 'products', 1, 10);
    expect(rows[0].curvaAbc).toBeNull();
  });

  it.each([0, 7, 9])('blocks target writes by user %s', async (userId) => {
    await expect(service.salvarMeta(userId, target)).rejects.toBeInstanceOf(ForbiddenException);
    expect(upsert).not.toHaveBeenCalled();
  });
  it.each([2, 3])('normalizes weekly targets to Monday for manager %s', async (userId) => {
    await service.salvarMeta(userId, target);
    expect(upsert.mock.calls[0][0].create.referenceDate.toISOString()).toBe('2026-09-28T00:00:00.000Z');
  });
  it('rejects an unauthorized store before querying VR', async () => {
    await expect(service.coberturaEstoque(9, [2], '2026-10-01')).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).not.toHaveBeenCalled();
  });
  it('restricts coverage totals to buyer responsibilities', async () => {
    await service.coberturaEstoque(9, [1], '2026-10-01');
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', [10]]);
  });
  it('rejects product drill-down without the selected store', async () => {
    await expect(service.coberturaDetalhe(9, [1], '2026-10-01', 'ATE_30', 'products', null, 10)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });
  it('retains store and market restrictions in product queries', async () => {
    await service.estoqueDetalhe(9, [1], 'ruptura', '2026-10-01', 30, 'products', 1, 10);
    expect(query.mock.calls[0][1]).toEqual([[1], '2026-10-01', 30, 1, 10, [10]]);
  });
});
