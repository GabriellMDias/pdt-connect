import { BadRequestException } from "@nestjs/common";
import { ReportParametersService } from "./report-parameters.service";

describe("ReportParametersService", () => {
  const definition = {
    name: "store",
    type: "integer" as const,
    source: "DATA_DICTIONARY" as const,
    dictionaryEntityId: 10,
    valueFieldId: 11,
    displayFieldId: 12,
  };
  function dictionaryService(
    overrides: Record<string, unknown> = {},
    fieldOverrides: Record<string, unknown> = {},
  ) {
    const entity = {
      id: 10,
      source: "PDT_CONNECT",
      schemaName: "public",
      objectName: "branches",
      prismaModel: "Store",
      isPresent: true,
      fields: [
        {
          id: 11,
          columnName: "branch_id",
          prismaField: "id",
          isPresent: true,
          sensitive: false,
          ...fieldOverrides,
        },
        {
          id: 12,
          columnName: "title",
          prismaField: "storeName",
          isPresent: true,
          sensitive: false,
        },
      ],
      ...overrides,
    };
    const prisma = {
      dataDictionaryEntity: { findFirst: jest.fn().mockResolvedValue(entity) },
      permission: {
        findUnique: jest.fn().mockResolvedValue({ useStorePermission: true }),
      },
      userPermission: {
        findMany: jest.fn().mockResolvedValue([{ storeId: 1 }]),
      },
    };
    const executeReadOnly = jest
      .fn()
      .mockResolvedValue({ rows: [{ value: 1, label: "Loja" }] });
    return {
      prisma,
      executeReadOnly,
      service: new ReportParametersService(
        prisma as never,
        { get: jest.fn().mockReturnValue({ executeReadOnly }) } as never,
      ),
    };
  }

  it("pages dictionary options without losing store permission scope", async () => {
    const fixture = dictionaryService();
    expect(
      await fixture.service.optionsPage(
        definition,
        21,
        "reports:run:sales",
        "Loja",
        100,
        50,
      ),
    ).toEqual({ items: [{ value: 1, label: "Loja" }], hasMore: false });
    const [text, values, limit, timeout] =
      fixture.executeReadOnly.mock.calls[0];
    expect(text).toContain('"branch_id"::text = ANY($1::text[])');
    expect(text).toContain("LIMIT $3 OFFSET $4");
    expect(values).toEqual([["1"], "%Loja%", 51, 100]);
    expect(limit).toBe(51);
    expect(timeout).toBe(5000);
  });

  it.each([
    [{ isPresent: false }, {}],
    [{}, { isPresent: false }],
    [{}, { sensitive: true }],
    [
      {
        fields: [
          { id: 11, columnName: "id" },
          { id: 12, columnName: "password", sensitive: true },
        ],
      },
      {},
    ],
  ])(
    "rejects unavailable or sensitive dictionary metadata",
    async (entity, field) => {
      const fixture = dictionaryService(entity, field);
      await expect(
        fixture.service.options(definition, 21, "reports:run:sales"),
      ).rejects.toThrow("metadado inativo ou inválido");
      await expect(
        fixture.service.resolve(
          [definition],
          { store: 1 },
          21,
          "reports:run:sales",
        ),
      ).rejects.toThrow("metadado inativo ou inválido");
      expect(fixture.executeReadOnly).not.toHaveBeenCalled();
    },
  );

  it("enforces store permissions with mapped model and column names", async () => {
    const fixture = dictionaryService();
    await expect(
      fixture.service.resolve(
        [definition],
        { store: 2 },
        21,
        "reports:run:sales",
      ),
    ).rejects.toThrow("loja não autorizada");
    expect(fixture.executeReadOnly).not.toHaveBeenCalled();
    await fixture.service.options(definition, 21, "reports:run:sales");
    expect(fixture.executeReadOnly).toHaveBeenCalledWith(
      expect.stringContaining('"branch_id"::text = ANY($1::text[])'),
      [["1"]],
      500,
      5_000,
    );
  });

  it("rejects alternate Store value fields before querying rows", async () => {
    const fixture = dictionaryService(
      {},
      { prismaField: "cnpj", columnName: "tax_id" },
    );
    await expect(
      fixture.service.options(definition, 21, "reports:run:sales"),
    ).rejects.toThrow("identificador da loja");
    await expect(
      fixture.service.resolve(
        [definition],
        { store: 1 },
        21,
        "reports:run:sales",
      ),
    ).rejects.toThrow("identificador da loja");
    expect(fixture.executeReadOnly).not.toHaveBeenCalled();
  });

  it("validates date ranges as typed values", async () => {
    await expect(
      service.resolve(
        [{ name: "period", type: "dateRange", required: true }],
        { period: { start: "2026-09-01", end: "2026-09-30" } },
        7,
      ),
    ).resolves.toEqual({
      period: { start: "2026-09-01", end: "2026-09-30" },
    });
    await expect(
      service.resolve(
        [{ name: "period", type: "dateRange", required: true }],
        { period: { start: "2026-10-01", end: "2026-09-30" } },
        7,
      ),
    ).rejects.toThrow("dateRange");
  });
  const service = new ReportParametersService({} as never, {} as never);

  it("resolves defaults, booleans, numbers and arrays without concatenating SQL", async () => {
    const result = await service.resolve(
      [
        {
          name: "store",
          label: "Loja",
          type: "integer",
          required: true,
          source: "MANUAL",
        },
        {
          name: "active",
          label: "Ativo",
          type: "boolean",
          required: true,
          defaultValue: true,
          source: "MANUAL",
        },
        {
          name: "tags",
          label: "Tags",
          type: "multiSelect",
          required: true,
          source: "MANUAL",
        },
      ],
      { store: "7", tags: ["A", "B"] },
      1,
    );

    expect(result).toEqual({ store: 7, active: true, tags: ["A", "B"] });
  });

  it("rejects unknown and missing parameters", async () => {
    await expect(
      service.resolve(
        [
          {
            name: "store",
            label: "Loja",
            type: "integer",
            required: true,
            source: "MANUAL",
          },
        ],
        { other: 1 },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects a Data Dictionary Store value outside the user's store grants", async () => {
    const prisma = {
      dataDictionaryEntity: {
        findFirst: jest.fn().mockResolvedValue({
          id: 10,
          source: "PDT_CONNECT",
          schemaName: "public",
          objectName: "Store",
          fields: [
            { id: 11, columnName: "id" },
            { id: 12, columnName: "name" },
          ],
        }),
      },
      permission: {
        findUnique: jest.fn().mockResolvedValue({ useStorePermission: true }),
      },
      userPermission: {
        findMany: jest.fn().mockResolvedValue([{ storeId: 1 }]),
      },
    };
    const executeReadOnly = jest.fn();
    const secured = new ReportParametersService(
      prisma as never,
      {
        get: jest.fn().mockReturnValue({ executeReadOnly }),
      } as never,
    );

    await expect(
      secured.resolve(
        [
          {
            name: "store",
            label: "Loja",
            type: "integer",
            required: true,
            source: "DATA_DICTIONARY",
            dictionaryEntityId: 10,
            valueFieldId: 11,
            displayFieldId: 12,
          },
        ],
        { store: 2 },
        21,
        "reports:run:sales",
      ),
    ).rejects.toThrow("loja não autorizada");
    expect(executeReadOnly).not.toHaveBeenCalled();
  });

  it("accepts only the granted Store value for a user with partial store access", async () => {
    const prisma = {
      dataDictionaryEntity: {
        findFirst: jest.fn().mockResolvedValue({
          id: 10,
          source: "PDT_CONNECT",
          schemaName: "public",
          objectName: "Store",
          fields: [
            { id: 11, columnName: "id" },
            { id: 12, columnName: "name" },
          ],
        }),
      },
      permission: {
        findUnique: jest.fn().mockResolvedValue({ useStorePermission: true }),
      },
      userPermission: {
        findMany: jest.fn().mockResolvedValue([{ storeId: 1 }]),
      },
    };
    const executeReadOnly = jest.fn().mockResolvedValue({
      rows: [{ value: 1 }],
    });
    const secured = new ReportParametersService(
      prisma as never,
      {
        get: jest.fn().mockReturnValue({ executeReadOnly }),
      } as never,
    );

    await expect(
      secured.resolve(
        [
          {
            name: "store",
            label: "Loja",
            type: "integer",
            required: true,
            source: "DATA_DICTIONARY",
            dictionaryEntityId: 10,
            valueFieldId: 11,
            displayFieldId: 12,
          },
        ],
        { store: 1 },
        21,
        "reports:run:sales",
      ),
    ).resolves.toEqual({ store: 1 });
    expect(executeReadOnly).toHaveBeenCalledWith(
      expect.stringContaining("ANY($1::text[])"),
      [["1"]],
      2,
      5_000,
    );
  });
});
