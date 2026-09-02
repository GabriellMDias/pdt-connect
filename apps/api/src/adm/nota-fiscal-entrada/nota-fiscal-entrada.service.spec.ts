import { BadRequestException } from "@nestjs/common";
import type { PoolClient } from "pg";
import {
  NotaFiscalEntradaService,
  RegisterNotaFiscalEntradaInput,
} from "./nota-fiscal-entrada.service";

describe("NotaFiscalEntradaService", () => {
  const pg = { transaction: jest.fn() };
  const transactionLogService = {
    register: jest.fn().mockResolvedValue(undefined),
  };

  const createInput = (
    overrides: Partial<RegisterNotaFiscalEntradaInput> = {},
  ): RegisterNotaFiscalEntradaInput => ({
    storeId: 3,
    codigoUsuarioVrMaster: 501,
    password: 7,
    palletQuantity: 4,
    appVersion: "2.7.0",
    items: [
      {
        productId: 20,
        barcode: "07891234567890",
        quantity: 9,
        total: 9,
        packageQuantity: 1,
        boxWeight: 1,
        temperature: -2.5,
        validities: [],
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    pg.transaction.mockReset();
    transactionLogService.register.mockResolvedValue(undefined);
  });

  it("agrupa coletas e grava o código de barras da última coleta do produto", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 701 }] })
      .mockResolvedValue({ rows: [] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    const result = await service.registerConference(
      createInput({
        appVersion: " 2.7.0 ",
        items: [
          {
            productId: 10818,
            barcode: "7891203063311",
            quantity: 9,
            total: 9,
            packageQuantity: 1,
            boxWeight: 0.5,
            temperature: -2.5,
            validities: [{ expirationDate: "2027-12-31", quantity: 9 }],
          },
          {
            productId: 10818,
            barcode: "7891203069702",
            quantity: 4.5,
            total: 4.5,
            packageQuantity: 1,
            boxWeight: 0.5,
            temperature: null,
            validities: [{ expirationDate: "2028-01-31", quantity: 4.5 }],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(5);
    expect(query.mock.calls[0][0]).toContain("pg_advisory_xact_lock");
    expect(query.mock.calls[0][0]).toContain("CURRENT_DATE::text");
    expect(query.mock.calls[0][1]).toEqual([
      "mobile-sync:incoming-invoice:3:10818:7",
    ]);
    expect(query.mock.calls[1][0]).toContain("FROM public.notaentradacoletor");
    expect(query.mock.calls[1][0]).toContain("id_fornecedor IS NULL");
    expect(query.mock.calls[1][0]).toContain("data = CURRENT_DATE");
    expect(query.mock.calls[1][0]).toContain("FOR UPDATE");
    expect(query.mock.calls[1][1]).toEqual([3, 10818, 7]);
    expect(query.mock.calls[2][0]).toContain(
      "INSERT INTO public.notaentradacoletor",
    );
    expect(query.mock.calls[2][0]).toContain("CURRENT_DATE");
    expect(query.mock.calls[2][0]).toContain("CURRENT_TIMESTAMP");
    expect(query.mock.calls[2][0]).toContain("UNNEST($4::numeric[])");
    expect(query.mock.calls[2][0]).toContain(
      "ROUND(collected.total / $5::numeric, 3)",
    );
    expect(query.mock.calls[2][0]).toContain("$7, 0, FALSE, $8");
    expect(query.mock.calls[2][0]).not.toContain("ON CONFLICT");
    expect(query.mock.calls[2][1]).toEqual([
      3,
      10818,
      7,
      ["9", "4.5"],
      1,
      "7891203069702",
      0.5,
      4,
      true,
      false,
    ]);
    expect(query.mock.calls[3][1]).toEqual([701, "2027-12-31", 9]);
    expect(query.mock.calls[4][1]).toEqual([701, "2028-01-31", 4.5]);
    expect(query.mock.calls[3][0]).toContain(
      "TO_CHAR(CURRENT_TIMESTAMP, 'YYYY-MM-DD HH24:MI')",
    );
    expect(transactionLogService.register).toHaveBeenCalledTimes(1);
    expect(transactionLogService.register).toHaveBeenCalledWith(
      {
        storeId: 3,
        productId: 10818,
        formId: 698,
        transactionTypeId: 0,
        observation: "VR MOBILE(COLETOR)",
        codigoUsuarioVrMaster: 501,
        referenceId: 10818,
        alteracao: null,
        version: "VERSAO APP: 2.7.0",
      },
      expect.objectContaining({ query }),
    );
    expect(result).toEqual({
      password: 7,
      collectedItemCount: 2,
      groupedProductCount: 1,
      validityCount: 2,
      products: [{ productId: 10818, collectorId: 701 }],
    });
  });

  it("grava quantidade 30 e qtdembalagem 4 para uma coleta total de 120", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 704 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14258,
            barcode: "07891234567890",
            quantity: 30,
            total: 120,
            packageQuantity: 4,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14258,
      7,
      ["120"],
      4,
      "07891234567890",
      0,
      4,
      true,
      false,
    ]);
  });

  it("soma os Totais e divide pela embalagem da última coleta do produto", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 705 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14500,
            quantity: 2,
            total: 4,
            packageQuantity: 2,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 14500,
            quantity: 5,
            total: 10,
            packageQuantity: 2,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14500,
      7,
      ["4", "10"],
      2,
      null,
      0,
      4,
      true,
      false,
    ]);
    expect(query.mock.calls[2][0]).toContain(
      "ROUND(collected.total / $5::numeric, 3)",
    );
  });

  it("preserva três casas ao usar a embalagem da última coleta", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 706 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14500,
            quantity: 2,
            total: 4,
            packageQuantity: 2,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 14500,
            quantity: 5,
            total: 15,
            packageQuantity: 3,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14500,
      7,
      ["4", "15"],
      3,
      null,
      0,
      4,
      true,
      false,
    ]);
    expect(query.mock.calls[2][0]).toContain(
      "ROUND(collected.total / $5::numeric, 3)",
    );
  });

  it("força embalagem 1 no INSERT após agrupar várias coletas de UNIDADE", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 709 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14503,
            quantity: 1,
            total: 5,
            packageQuantity: 5,
            packagingType: "UNIDADE",
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 14503,
            quantity: 5,
            total: 10,
            packageQuantity: 2,
            packagingType: "UNIDADE",
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14503,
      7,
      ["5", "10"],
      2,
      null,
      0,
      4,
      true,
      true,
    ]);
    expect(query.mock.calls[2][0]).toContain(
      "MOD(collected.total, $5::numeric) <> 0::numeric",
    );
    expect(query.mock.calls[2][0]).toContain("THEN collected.total");
    expect(query.mock.calls[2][0]).toContain("THEN 1");
  });

  it("persiste o Total líquido de KG sem descontar o peso da caixa novamente", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 707 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14501,
            quantity: 1,
            total: 9,
            packageQuantity: 10,
            packagingType: "KG",
            boxWeight: 0.5,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14501,
      7,
      ["9"],
      10,
      null,
      0.5,
      4,
      true,
      false,
    ]);
  });

  it("considera três coletas do mesmo produto antes de usar a última embalagem", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 708 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await service.registerConference(
      createInput({
        items: [
          {
            productId: 14502,
            quantity: 1,
            total: 2,
            packageQuantity: 2,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 14502,
            quantity: 2,
            total: 6,
            packageQuantity: 3,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 14502,
            quantity: 3,
            total: 12,
            packageQuantity: 4,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query.mock.calls[2][1]).toEqual([
      3,
      14502,
      7,
      ["2", "6", "12"],
      4,
      null,
      0,
      4,
      true,
      false,
    ]);
  });

  it("recompõe o total existente antes de trocar a embalagem", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 702 }] })
      .mockResolvedValueOnce({ rows: [{ id: 702 }] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    const result = await service.registerConference(
      createInput({
        palletQuantity: null,
        items: [
          {
            productId: 20,
            barcode: "07891234567890",
            quantity: 2,
            total: 2,
            packageQuantity: 1,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0]).toContain(
      "UPDATE public.notaentradacoletor",
    );
    expect(query.mock.calls[2][0]).toContain("UNNEST($1::numeric[])");
    expect(query.mock.calls[2][0]).toContain("WHEN $7::boolean THEN CASE");
    expect(query.mock.calls[2][0]).toContain(
      "collector.quantidade::numeric",
    );
    expect(query.mock.calls[2][0]).toContain(
      "* collector.qtdembalagem::numeric",
    );
    expect(query.mock.calls[2][0]).toContain("+ collected.total");
    expect(query.mock.calls[2][0]).toContain("/ $2::numeric");
    expect(query.mock.calls[2][0]).not.toContain(
      "quantidade = quantidade + $1",
    );
    expect(query.mock.calls[2][0]).not.toContain("ON CONFLICT");
    expect(query.mock.calls[2][1]).toEqual([
      ["2"],
      1,
      0,
      "07891234567890",
      null,
      702,
      true,
      false,
    ]);
    expect(
      query.mock.calls.some(([sql]) =>
        String(sql).includes("notaentradacoletorvalidade"),
      ),
    ).toBe(false);
    expect(result.products).toEqual([{ productId: 20, collectorId: 702 }]);
    expect(transactionLogService.register).toHaveBeenCalledTimes(1);
  });

  it("grava exatamente uma validade vinculada ao produto", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 703 }] })
      .mockResolvedValueOnce({ rows: [] });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    const result = await service.registerConference(
      createInput({
        items: [
          {
            productId: 20,
            quantity: 9,
            total: 9,
            packageQuantity: 1,
            boxWeight: 1,
            temperature: null,
            validities: [{ expirationDate: "2027-12-31", quantity: 9 }],
          },
        ],
      }),
      { query } as unknown as Pick<PoolClient, "query">,
    );

    expect(query).toHaveBeenCalledTimes(4);
    expect(query.mock.calls[3][0]).toContain(
      "INSERT INTO public.notaentradacoletorvalidade",
    );
    expect(query.mock.calls[3][1]).toEqual([703, "2027-12-31", 9]);
    expect(result.validityCount).toBe(1);
    expect(transactionLogService.register).toHaveBeenCalledTimes(1);
  });

  it("reverte toda a NF quando falha ao gravar uma validade", async () => {
    const validityError = new Error("validity_insert_failed");
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 703 }] })
      .mockRejectedValueOnce(validityError);
    const transactionSteps: string[] = [];
    pg.transaction.mockImplementation(async (callback) => {
      transactionSteps.push("BEGIN");
      try {
        const result = await callback({ query });
        transactionSteps.push("COMMIT");
        return result;
      } catch (error) {
        transactionSteps.push("ROLLBACK");
        throw error;
      }
    });
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await expect(
      service.registerConference(
        createInput({
          items: [
            {
              productId: 20,
              quantity: 9,
              total: 9,
              packageQuantity: 1,
              boxWeight: 1,
              temperature: null,
              validities: [{ expirationDate: "2027-12-31", quantity: 9 }],
            },
          ],
        }),
      ),
    ).rejects.toBe(validityError);

    expect(pg.transaction).toHaveBeenCalledTimes(1);
    expect(transactionSteps).toEqual(["BEGIN", "ROLLBACK"]);
    expect(query).toHaveBeenCalledTimes(4);
    expect(query.mock.calls[3][0]).toContain(
      "INSERT INTO public.notaentradacoletorvalidade",
    );
    expect(transactionLogService.register).not.toHaveBeenCalled();
  });

  it("reverte produto e validades quando falha ao gravar o log", async () => {
    const logError = new Error("transaction_log_failed");
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 704 }] })
      .mockResolvedValueOnce({ rows: [] });
    const transactionSteps: string[] = [];
    pg.transaction.mockImplementation(async (callback) => {
      transactionSteps.push("BEGIN");
      try {
        const result = await callback({ query });
        transactionSteps.push("COMMIT");
        return result;
      } catch (error) {
        transactionSteps.push("ROLLBACK");
        throw error;
      }
    });
    transactionLogService.register.mockRejectedValueOnce(logError);
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    await expect(
      service.registerConference(
        createInput({
          items: [
            {
              productId: 20,
              quantity: 9,
              total: 9,
              packageQuantity: 1,
              boxWeight: 1,
              temperature: null,
              validities: [{ expirationDate: "2027-12-31", quantity: 9 }],
            },
          ],
        }),
      ),
    ).rejects.toBe(logError);

    expect(transactionSteps).toEqual(["BEGIN", "ROLLBACK"]);
    expect(query).toHaveBeenCalledTimes(4);
    expect(transactionLogService.register).toHaveBeenCalledWith(
      expect.objectContaining({ productId: 20, formId: 698 }),
      expect.objectContaining({ query }),
    );
  });

  it("abre uma transação e ordena os locks por produto", async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 710 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 720 }] });
    pg.transaction.mockImplementation(async (callback) => callback({ query }));
    const service = new NotaFiscalEntradaService(
      pg as never,
      transactionLogService as never,
    );

    const result = await service.registerConference(
      createInput({
        items: [
          {
            productId: 20,
            quantity: 2,
            total: 2,
            packageQuantity: 1,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
          {
            productId: 10,
            quantity: 1,
            total: 1,
            packageQuantity: 1,
            boxWeight: 0,
            temperature: null,
            validities: [],
          },
        ],
      }),
    );

    expect(pg.transaction).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(6);
    expect(query.mock.calls[0][1]).toEqual([
      "mobile-sync:incoming-invoice:3:10:7",
    ]);
    expect(query.mock.calls[3][1]).toEqual([
      "mobile-sync:incoming-invoice:3:20:7",
    ]);
    expect(result.products).toEqual([
      { productId: 10, collectorId: 710 },
      { productId: 20, collectorId: 720 },
    ]);
    expect(transactionLogService.register).toHaveBeenCalledTimes(2);
  });

  it.each(["123456789012345", "ABC123"])(
    "rejeita código de barras incompatível com numeric(14): %s",
    async (barcode) => {
      const query = jest.fn();
      const service = new NotaFiscalEntradaService(
        pg as never,
        transactionLogService as never,
      );

      await expect(
        service.registerConference(createInput({
          items: [{ ...createInput().items[0], barcode }],
        }), { query } as unknown as Pick<PoolClient, "query">),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(query).not.toHaveBeenCalled();
    },
  );

  it.each<{
    field: "palletQuantity" | "temperature" | "expirationDate";
    value: number | string;
  }>([
    { field: "palletQuantity", value: -1 },
    { field: "temperature", value: Number.NaN },
    { field: "expirationDate", value: "2027-02-29" },
  ])(
    "rejeita contrato inválido em $field antes de gravar",
    async ({ field, value }) => {
      const query = jest.fn();
      const service = new NotaFiscalEntradaService(
        pg as never,
        transactionLogService as never,
      );
      const invalidNumericValue = typeof value === "number" ? value : null;
      const input = createInput({
        palletQuantity: field === "palletQuantity" ? invalidNumericValue : null,
        items: [
          {
            productId: 20,
            quantity: 1,
            total: 1,
            packageQuantity: 1,
            boxWeight: 0,
            temperature: field === "temperature" ? invalidNumericValue : null,
            validities:
              field === "expirationDate"
                ? [{ expirationDate: String(value), quantity: 1 }]
                : [],
          },
        ],
      });

      await expect(
        service.registerConference(input, { query } as unknown as Pick<
          PoolClient,
          "query"
        >),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(query).not.toHaveBeenCalled();
      expect(transactionLogService.register).not.toHaveBeenCalled();
    },
  );
});
