import { BadRequestException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { NotaFiscalSaidaService } from "./nota-fiscal-saida.service";

function createCollectorQueryHarness() {
  const collector = { quantity: 0, packageQuantity: 0 };
  const snapshots: Array<{
    quantity: number;
    packageQuantity: number;
    representedTotal: number;
  }> = [];
  const query = jest.fn().mockImplementation(async (_sql, params) => {
    const collectedTotal = (params[3] as unknown[]).reduce<number>(
      (total, value) => total + Number(value),
      0,
    );
    const requestedPackageQuantity = Number(params[4]);
    const usesCollectedTotal = Boolean(params[5]);
    const unitPackaging = Boolean(params[6]);
    const accumulatedTotal =
      collector.quantity * collector.packageQuantity + collectedTotal;
    const forcesUnitPackage =
      usesCollectedTotal &&
      unitPackaging &&
      !Number.isInteger(accumulatedTotal / requestedPackageQuantity);

    collector.quantity = usesCollectedTotal
      ? forcesUnitPackage
        ? accumulatedTotal
        : Number(
            (accumulatedTotal / requestedPackageQuantity).toFixed(3),
          )
      : collector.quantity + collectedTotal;
    collector.packageQuantity = forcesUnitPackage
      ? 1
      : requestedPackageQuantity;
    snapshots.push({
      quantity: collector.quantity,
      packageQuantity: collector.packageQuantity,
      representedTotal: collector.quantity * collector.packageQuantity,
    });

    return { rows: [] };
  });

  return { collector, query, snapshots };
}

describe("NotaFiscalSaidaService", () => {
  const pg = {
    transaction: jest.fn(),
  };
  const transactionLogService = {
    register: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    transactionLogService.register.mockResolvedValue(undefined);
  });

  it("agrupa as coletas por produto e usa upsert parametrizado", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    const result = await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: " 2.7.0 ",
        items: [
          { productId: 10818, quantity: 4.5, total: 9, packageQuantity: 2 },
          { productId: 10, quantity: 1, total: 1, packageQuantity: 1 },
          { productId: 10818, quantity: 3.25, total: 6.5, packageQuantity: 2 },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain("INSERT INTO notasaidacoletor");
    expect(query.mock.calls[0][0]).toContain("CURRENT_DATE");
    expect(query.mock.calls[0][0]).toContain(
      "ON CONFLICT (id_loja, id_produto, senha, data)",
    );
    expect(query.mock.calls[0][0]).toContain(
      "notasaidacoletor.quantidade::numeric",
    );
    expect(query.mock.calls[0][0]).toContain(
      "* notasaidacoletor.qtdembalagem::numeric",
    );
    expect(query.mock.calls[0][0]).toContain(
      "FROM UNNEST($4::numeric[])",
    );
    expect(query.mock.calls[0][0]).toContain(
      "+ (SELECT total FROM collected)",
    );
    expect(query.mock.calls[0][0]).toContain("MOD(collected.total, $5::numeric)");
    expect(query.mock.calls[0][0]).not.toContain("id_usuario");
    expect(query.mock.calls[0][0]).not.toContain("versao");
    expect(query.mock.calls[0][0]).not.toContain("2026-");
    expect(query.mock.calls[0][1]).toEqual([
      3,
      10,
      7,
      ["1"],
      1,
      true,
      false,
    ]);
    expect(query.mock.calls[1][1]).toEqual([
      3,
      10818,
      7,
      ["9", "6.5"],
      2,
      true,
      false,
    ]);
    expect(transactionLogService.register).toHaveBeenCalledTimes(2);
    expect(transactionLogService.register).toHaveBeenNthCalledWith(
      1,
      {
        storeId: 3,
        productId: 10,
        formId: 699,
        transactionTypeId: 0,
        observation: "VR MOBILE(COLETOR)",
        codigoUsuarioVrMaster: 501,
        referenceId: 10,
        alteracao: null,
        version: "VERSAO APP: 2.7.0",
      },
      expect.objectContaining({ query }),
    );
    expect(transactionLogService.register).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ productId: 10818, referenceId: 10818 }),
      expect.objectContaining({ query }),
    );
    expect(result).toEqual({
      password: 7,
      collectedItemCount: 3,
      groupedProductCount: 2,
    });
  });

  it("grava quantidade 30 e qtdembalagem 4 para uma coleta total de 120", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 1684,
        appVersion: "2.7.0",
        items: [
          {
            productId: 14258,
            quantity: 30,
            total: 120,
            packageQuantity: 4,
          },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[0][1]).toEqual([
      3,
      14258,
      1684,
      ["120"],
      4,
      true,
      false,
    ]);
  });

  it("soma duas coletas do produto com a mesma embalagem", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          { productId: 14500, quantity: 2, total: 4, packageQuantity: 2 },
          { productId: 14500, quantity: 5, total: 10, packageQuantity: 2 },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual([
      3,
      14500,
      7,
      ["4", "10"],
      2,
      true,
      false,
    ]);
  });

  it("soma duas coletas e usa a embalagem da última coleta", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          { productId: 14500, quantity: 2, total: 4, packageQuantity: 2 },
          { productId: 14500, quantity: 5, total: 15, packageQuantity: 3 },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual([
      3,
      14500,
      7,
      ["4", "15"],
      3,
      true,
      false,
    ]);
  });

  it("soma três coletas do mesmo produto sem ignorar registros anteriores", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          { productId: 14500, quantity: 1, total: 2, packageQuantity: 2 },
          { productId: 14500, quantity: 2, total: 6, packageQuantity: 3 },
          { productId: 14500, quantity: 3, total: 12, packageQuantity: 4 },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual([
      3,
      14500,
      7,
      ["2", "6", "12"],
      4,
      true,
      false,
    ]);
  });

  it("força embalagem 1 para UNIDADE fracionada no UPDATE", async () => {
    const { collector, query, snapshots } = createCollectorQueryHarness();
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          {
            productId: 14500,
            packagingType: "UNIDADE",
            quantity: 5,
            total: 10,
            packageQuantity: 2,
          },
          {
            productId: 14500,
            packagingType: "UNIDADE",
            quantity: 2,
            total: 4,
            packageQuantity: 2,
          },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );
    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          {
            productId: 14500,
            packagingType: "UNIDADE",
            quantity: 0.75,
            total: 3,
            packageQuantity: 4,
          },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(snapshots).toEqual([
      { quantity: 7, packageQuantity: 2, representedTotal: 14 },
      { quantity: 17, packageQuantity: 1, representedTotal: 17 },
    ]);
    expect(collector).toEqual({ quantity: 17, packageQuantity: 1 });
  });

  it.each([
    {
      title: "mantém 7 x 2 quando o total 14 é divisível",
      total: 14,
      packageQuantity: 2,
      expectedQuantity: 7,
      expectedPackageQuantity: 2,
    },
    {
      title: "força 19 x 1 quando o total 19 não é divisível por 3",
      total: 19,
      packageQuantity: 3,
      expectedQuantity: 19,
      expectedPackageQuantity: 1,
    },
  ])("UNIDADE no INSERT: $title", async (testCase) => {
    const { collector, query, snapshots } = createCollectorQueryHarness();
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          {
            productId: 14500,
            packagingType: "UNIDADE",
            quantity: testCase.total / testCase.packageQuantity,
            total: testCase.total,
            packageQuantity: testCase.packageQuantity,
          },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(collector).toEqual({
      quantity: testCase.expectedQuantity,
      packageQuantity: testCase.expectedPackageQuantity,
    });
    expect(snapshots[0]?.representedTotal).toBe(testCase.total);
  });

  it("não força embalagem 1 para produto KG", async () => {
    const { collector, query, snapshots } = createCollectorQueryHarness();
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      {
        storeId: 3,
        codigoUsuarioVrMaster: 501,
        password: 7,
        appVersion: "2.7.0",
        items: [
          {
            productId: 14501,
            packagingType: "KG",
            quantity: 7.5,
            total: 15,
            packageQuantity: 2,
          },
        ],
      },
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(collector).toEqual({ quantity: 7.5, packageQuantity: 2 });
    expect(snapshots[0]?.representedTotal).toBe(15);
  });

  it("abre transação própria quando não recebe um client", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    pg.transaction.mockImplementation(async (callback) => callback({ query }));
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference({
      storeId: 1,
      codigoUsuarioVrMaster: 501,
      password: 123,
      appVersion: "2.7.0",
      items: [{ productId: 10, quantity: 2, total: 2, packageQuantity: 1 }],
    });

    expect(pg.transaction).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(1);
    expect(transactionLogService.register).toHaveBeenCalledTimes(1);
  });

  it("propaga a falha do log pela mesma transacao do upsert", async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const client = { query } as unknown as Pick<PoolClient, "query">;
    pg.transaction.mockImplementation(async (callback) => callback(client));
    transactionLogService.register.mockRejectedValueOnce(
      new Error("falha ao gravar log"),
    );
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await expect(
      service.registerConference({
        storeId: 1,
        codigoUsuarioVrMaster: 501,
        password: 123,
        appVersion: "2.7.0",
        items: [{ productId: 10, quantity: 2, total: 2, packageQuantity: 1 }],
      }),
    ).rejects.toThrow("falha ao gravar log");

    expect(query).toHaveBeenCalledTimes(1);
    expect(transactionLogService.register).toHaveBeenCalledWith(
      expect.objectContaining({ productId: 10 }),
      client,
    );
  });

  it("rejeita totais negativos antes de gravar", async () => {
    const query = jest.fn();
    const service = new NotaFiscalSaidaService(
      pg as never,
      transactionLogService as never,
    );

    await expect(
      service.registerConference(
        {
          storeId: 1,
          codigoUsuarioVrMaster: 501,
          password: 123,
          appVersion: "2.7.0",
          items: [
            { productId: 10, quantity: 1, total: -1, packageQuantity: 1 },
          ],
        },
        { query } as unknown as Pick<PoolClient, "query">,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
    expect(transactionLogService.register).not.toHaveBeenCalled();
  });
});
