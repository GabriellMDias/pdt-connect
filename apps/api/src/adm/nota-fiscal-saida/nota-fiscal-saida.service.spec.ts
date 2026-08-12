import { BadRequestException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { NotaFiscalSaidaService } from "./nota-fiscal-saida.service";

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
      "quantidade = notasaidacoletor.quantidade + EXCLUDED.quantidade",
    );
    expect(query.mock.calls[0][0]).not.toContain("id_usuario");
    expect(query.mock.calls[0][0]).not.toContain("versao");
    expect(query.mock.calls[0][0]).not.toContain("2026-");
    expect(query.mock.calls[0][1]).toEqual([3, 10, 7, 1, 1]);
    expect(query.mock.calls[1][1]).toEqual([3, 10818, 7, 7.75, 2]);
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

    expect(query.mock.calls[0][1]).toEqual([3, 14258, 1684, 30, 4]);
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
