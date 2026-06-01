import { BadRequestException, ForbiddenException } from "@nestjs/common";
jest.mock(
  "src/db/prisma/prisma.service",
  () => ({ PrismaService: class PrismaService {} }),
  { virtual: true },
);
jest.mock("src/db/pg/pg.service", () => ({ PgService: class PgService {} }), {
  virtual: true,
});
import { VendaDiariaCentroCustoService } from "./venda-diaria-centro-custo.service";

describe("VendaDiariaCentroCustoService", () => {
  const pg = {
    query: jest.fn(),
  };

  const prisma = {
    userPermission: {
      findMany: jest.fn(),
    },
  };

  const service = new VendaDiariaCentroCustoService(pg as any, prisma as any);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("executa consulta com filtros parametrizados", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: null }]);
    pg.query.mockResolvedValue({
      rows: [
        {
          data: "2026-01-10",
          idLoja: 1,
          loja: "Loja 1",
          idCentroCusto: 3,
          centroCusto: "Acougue",
          totalVenda: 1234.56,
        },
      ],
    });

    const rows = await service.run(1, {
      initialDate: "2026-01-01",
      finalDate: "2026-01-31",
      storeIds: [5, 1, 5],
      costCenterIds: [3, 0, 3],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        data: "2026-01-10",
        idLoja: 1,
        centroCusto: "Acougue",
        totalVenda: 1234.56,
      }),
    ]);
    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-01-01",
      "2026-01-31",
      [1, 5],
      [0, 3],
    ]);
  });

  it("usa lojas permitidas quando storeIds nao forem informados", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { storeId: 9 },
      { storeId: 1 },
    ]);
    pg.query.mockResolvedValue({ rows: [] });

    await service.run(7, {
      initialDate: "2026-02-01",
      finalDate: "2026-02-28",
    });

    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-02-01",
      "2026-02-28",
      [1, 9],
      null,
    ]);
  });

  it("permite admin consultar sem filtro de loja", async () => {
    pg.query.mockResolvedValue({ rows: [] });

    await service.run(0, {
      initialDate: "2026-03-01",
      finalDate: "2026-03-31",
    });

    expect(prisma.userPermission.findMany).not.toHaveBeenCalled();
    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-03-01",
      "2026-03-31",
      null,
      null,
    ]);
  });

  it("bloqueia lojas sem permissao", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);

    await expect(
      service.run(7, {
        initialDate: "2026-01-01",
        finalDate: "2026-01-31",
        storeIds: [1, 5],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(pg.query).not.toHaveBeenCalled();
  });

  it("valida intervalo de data", async () => {
    await expect(
      service.run(3, {
        initialDate: "2026-01-31",
        finalDate: "2026-01-01",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(pg.query).not.toHaveBeenCalled();
  });
});
