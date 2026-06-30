import { BadRequestException, ForbiddenException } from "@nestjs/common";

jest.mock(
  "src/db/prisma/prisma.service",
  () => ({ PrismaService: class PrismaService {} }),
  { virtual: true },
);
jest.mock("src/db/pg/pg.service", () => ({ PgService: class PgService {} }), {
  virtual: true,
});

import {
  CASH_SALE_FORECAST_QUERY,
  INITIAL_BALANCE_ACCOUNTS_QUERY,
  MONTHLY_FLOW_DETAIL_QUERY,
} from "./fluxo-mensal.queries";
import { FinanceiroFluxoMensalService } from "./fluxo-mensal.service";

describe("FinanceiroFluxoMensalService", () => {
  const pg = {
    query: jest.fn(),
  };

  const prisma = {
    userPermission: {
      findMany: jest.fn(),
    },
  };

  const service = new FinanceiroFluxoMensalService(pg as any, prisma as any);

  beforeEach(() => {
    jest.clearAllMocks();
    pg.query.mockResolvedValue({ rows: [] });
  });

  it("consolida lojas e envia arrays bindados para as consultas", async () => {
    const result = await service.run(0, {
      storeIds: [3, 1, 3],
      initialDate: "2026-06-29",
      finalDate: "2026-07-29",
    });

    expect(pg.query).toHaveBeenCalledWith(INITIAL_BALANCE_ACCOUNTS_QUERY, [
      "2026-06-29",
      [1, 3],
    ]);
    expect(pg.query).toHaveBeenCalledWith(MONTHLY_FLOW_DETAIL_QUERY, [
      "2026-06-29",
      "2026-07-29",
      [1, 3],
    ]);
    expect(pg.query).toHaveBeenCalledWith(CASH_SALE_FORECAST_QUERY, [
      "2026-06-29",
      [1, 3],
    ]);
    expect(result.filters).toMatchObject({
      storeIds: [1, 3],
      storeId: 1,
    });
  });

  it("mantem consultas antigas com storeId", async () => {
    const result = await service.run(0, {
      storeId: 5,
      initialDate: "2026-06-29",
      finalDate: "2026-07-29",
    });

    expect(pg.query).toHaveBeenCalledWith(MONTHLY_FLOW_DETAIL_QUERY, [
      "2026-06-29",
      "2026-07-29",
      [5],
    ]);
    expect(result.filters.storeIds).toEqual([5]);
  });

  it("bloqueia qualquer loja sem permissao", async () => {
    prisma.userPermission.findMany.mockResolvedValue([{ storeId: 1 }]);

    await expect(
      service.run(7, {
        storeIds: [1, 2],
        initialDate: "2026-06-29",
        finalDate: "2026-07-29",
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(pg.query).not.toHaveBeenCalled();
  });

  it("rejeita consulta sem lojas", async () => {
    await expect(
      service.run(0, {
        initialDate: "2026-06-29",
        finalDate: "2026-07-29",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
