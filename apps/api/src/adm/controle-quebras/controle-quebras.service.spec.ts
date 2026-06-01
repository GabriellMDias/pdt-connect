import { BadRequestException, ForbiddenException } from "@nestjs/common";
jest.mock(
  "src/db/prisma/prisma.service",
  () => ({ PrismaService: class PrismaService {} }),
  { virtual: true },
);
jest.mock("src/db/pg/pg.service", () => ({ PgService: class PgService {} }), {
  virtual: true,
});
import { ControleQuebrasService } from "./controle-quebras.service";

describe("ControleQuebrasService", () => {
  const pg = {
    query: jest.fn(),
  };

  const prisma = {
    userPermission: {
      findMany: jest.fn(),
    },
  };

  const service = new ControleQuebrasService(pg as any, prisma as any);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("executa a consulta unica com filtros parametrizados e classifica ABC por mercadologico", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: null }]);
    pg.query.mockResolvedValue({
      rows: [
        {
          mercadologico1: 1,
          mercadologico1Descricao: "FLV",
          mercadologico2: 10,
          mercadologico2Descricao: "FRUTAS",
          produto: 101,
          descricao: "Produto 1",
          volumeQuebra: 50,
          valorQuebra: 100,
          percentualVolume: 50,
          percentualValor: 45.4545,
          faturamento: 1000,
          percentualQuebraFaturamento: 10,
        },
        {
          mercadologico1: 1,
          mercadologico1Descricao: "FLV",
          mercadologico2: 10,
          mercadologico2Descricao: "FRUTAS",
          produto: 102,
          descricao: "Produto 2",
          volumeQuebra: 30,
          valorQuebra: 80,
          percentualVolume: 30,
          percentualValor: 36.3636,
          faturamento: 400,
          percentualQuebraFaturamento: 20,
        },
        {
          mercadologico1: 1,
          mercadologico1Descricao: "FLV",
          mercadologico2: 20,
          mercadologico2Descricao: "VERDURAS",
          produto: 103,
          descricao: "Produto 3",
          volumeQuebra: 20,
          valorQuebra: 40,
          percentualVolume: 20,
          percentualValor: 18.1818,
          faturamento: 200,
          percentualQuebraFaturamento: 20,
        },
        {
          mercadologico1: 2,
          mercadologico1Descricao: "MERCEARIA",
          mercadologico2: 30,
          mercadologico2Descricao: "BASICOS",
          produto: 104,
          descricao: "Produto 4",
          volumeQuebra: 5,
          valorQuebra: 10,
          percentualVolume: 5,
          percentualValor: 4.5455,
          faturamento: 100,
          percentualQuebraFaturamento: 10,
        },
      ],
    });

    const rows = await service.run(1, {
      initialDate: "2026-01-01",
      finalDate: "2026-01-31",
      storeIds: [5, 1, 5],
      mercadologicoPair: ["1:2", "1:3", "1:2"],
    });

    expect(rows).toEqual([
      expect.objectContaining({
        produto: 101,
        curva_abc_volume_mercadologico1: "A",
        curva_abc_valor_mercadologico1: "A",
        curva_abc_volume_mercadologico2: "B",
        curva_abc_valor_mercadologico2: "B",
      }),
      expect.objectContaining({
        produto: 102,
        curva_abc_volume_mercadologico1: "C",
        curva_abc_valor_mercadologico1: "C",
        curva_abc_volume_mercadologico2: "C",
        curva_abc_valor_mercadologico2: "C",
      }),
      expect.objectContaining({
        produto: 103,
        curva_abc_volume_mercadologico1: "C",
        curva_abc_valor_mercadologico1: "C",
        curva_abc_volume_mercadologico2: "C",
        curva_abc_valor_mercadologico2: "C",
      }),
      expect.objectContaining({
        produto: 104,
        curva_abc_volume_mercadologico1: "C",
        curva_abc_valor_mercadologico1: "C",
        curva_abc_volume_mercadologico2: "C",
        curva_abc_valor_mercadologico2: "C",
      }),
    ]);
    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-01-01",
      "2026-01-31",
      [1, 5],
      ["1:2", "1:3"],
    ]);
    expect(pg.query.mock.calls[0][0]).toContain("FROM public.quebra q");
  });

  it("envia mercadologicoPair como null quando omitido", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: null }]);
    pg.query.mockResolvedValue({ rows: [] });

    await service.run(1, {
      initialDate: "2026-02-01",
      finalDate: "2026-02-28",
    });

    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-02-01",
      "2026-02-28",
      null,
      null,
    ]);
  });

  it("usa lojas permitidas quando storeIds nao forem informados", async () => {
    prisma.userPermission.findMany.mockResolvedValue([
      { storeId: 9 },
      { storeId: 1 },
    ]);
    pg.query.mockResolvedValue({ rows: [] });

    await service.run(7, {
      initialDate: "2026-03-01",
      finalDate: "2026-03-31",
    });

    expect(pg.query).toHaveBeenCalledWith(expect.any(String), [
      "2026-03-01",
      "2026-03-31",
      [1, 9],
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

  it("valida intervalo de data e formato do par mercadologico", async () => {
    await expect(
      service.run(3, {
        initialDate: "2026-01-31",
        finalDate: "2026-01-01",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.run(3, {
        initialDate: "2026-01-01",
        finalDate: "2026-01-31",
        mercadologicoPair: ["1"],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(pg.query).not.toHaveBeenCalled();
  });
});
