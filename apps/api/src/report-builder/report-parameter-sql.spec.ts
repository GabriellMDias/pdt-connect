import { ReportParametersService } from "./report-parameters.service";
import {
  optionAliases,
  validateSqlParameterDefinition,
} from "./report-parameter-sql";
import type { ReportParameterDefinition } from "./report-layout.types";

const definition: ReportParameterDefinition = {
  name: "costCenter",
  type: "multiSelect",
  source: "SQL",
  sqlOptions: {
    dataSource: "PDT_CONNECT",
    sqlText: 'SELECT id AS "VALUE", name AS "LABEL" FROM cost_center',
  },
};

describe("SQL parameter options", () => {
  it("scopes SQL Store options and rejects forged stores, preserving admin bypass", async () => {
    const scoped = {
      ...definition,
      name: "lojas",
      required: true,
      sqlOptions: {
        ...definition.sqlOptions!,
        valueSemantic: "STORE_ID" as const,
      },
    };
    const executeReadOnly = jest
      .fn()
      .mockImplementation(async (query: string) =>
        query.includes("LIMIT 0")
          ? { fields: [{ name: "VALUE" }, { name: "LABEL" }], rows: [] }
          : { rows: [{ value: 2, label: "Loja 2" }] },
      );
    const prisma = {
      permission: {
        findUnique: jest.fn().mockResolvedValue({ useStorePermission: true }),
      },
      userPermission: {
        findMany: jest.fn().mockResolvedValue([{ storeId: 2 }]),
      },
    };
    const service = new ReportParametersService(
      prisma as never,
      { get: () => ({ executeReadOnly }) } as never,
    );
    await service.optionsPage(scoped, 7, "dashboard:execute");
    expect(executeReadOnly.mock.calls[1][1][0]).toEqual(["2"]);
    await expect(
      service.resolve([scoped], { lojas: [1] }, 7, "dashboard:execute"),
    ).rejects.toThrow("sem permissão");
    await expect(
      service.resolve([scoped], { lojas: [2] }, 7, "dashboard:execute"),
    ).resolves.toEqual({ lojas: [2] });
    expect(
      await service.selectedOptions(scoped, 7, "dashboard:execute", [1, 2]),
    ).toEqual([{ value: 2, label: "Loja 2" }]);
    expect(executeReadOnly.mock.calls[executeReadOnly.mock.calls.length - 1][1]).toEqual([
      ["1", "2"],
      ["2"],
    ]);
    prisma.userPermission.findMany.mockClear();
    await service.optionsPage(scoped, 0, "dashboard:execute");
    expect(prisma.userPermission.findMany).not.toHaveBeenCalled();
  });
  it("accepts folded aliases and rejects missing, duplicate and extra columns", () => {
    expect(optionAliases([{ name: "value" }, { name: "LABEL" }])).toEqual({
      value: '"value"',
      label: '"LABEL"',
    });
    for (const fields of [
      ["id", "name"],
      ["VALUE", "value", "LABEL"],
      ["VALUE", "LABEL", "secret"],
    ])
      expect(() => optionAliases(fields.map((name) => ({ name })))).toThrow(
        "VALUE e LABEL",
      );
  });
  it.each([
    "SELECT :store AS value, 'Store' AS label",
    "DELETE FROM cost_center",
    "SELECT pg_sleep(9) AS value, 'x' AS label",
  ])("rejects unsafe or dependent option SQL: %s", (sqlText) => {
    expect(() =>
      validateSqlParameterDefinition({
        ...definition,
        sqlOptions: { dataSource: "PDT_CONNECT", sqlText },
      }),
    ).toThrow();
  });
  function fixture() {
    const executeReadOnly = jest.fn().mockResolvedValueOnce({
      rows: [],
      fields: [{ name: "VALUE" }, { name: "LABEL" }],
    });
    const service = new ReportParametersService(
      {} as never,
      { get: () => ({ executeReadOnly }) } as never,
    );
    return { executeReadOnly, service };
  }
  it("binds search and pagination, probes schema even for empty results, returns only a bounded page", async () => {
    const { executeReadOnly, service } = fixture();
    executeReadOnly.mockResolvedValueOnce({
      rows: [
        { value: 1, label: "A" },
        { value: 2, label: "B" },
        { value: 3, label: "C" },
      ],
    });
    expect(await service.optionsPage(definition, 2, null, "a%'", 4, 2)).toEqual(
      {
        items: [
          { value: 1, label: "A" },
          { value: 2, label: "B" },
        ],
        hasMore: true,
      },
    );
    expect(executeReadOnly.mock.calls[0][0]).toContain("LIMIT 0");
    expect(executeReadOnly.mock.calls[1][0]).not.toContain("a%'");
    expect(executeReadOnly.mock.calls[1].slice(1)).toEqual([
      ["%a\\%'%", 3, 4],
      3,
      5000,
    ]);
    await expect(
      service.optionsPage(definition, 2, null, "", 0, 101),
    ).rejects.toThrow("Paginação");
  });
  it("resolves labels for selected SQL values without paging through all options", async () => {
    const { executeReadOnly, service } = fixture();
    executeReadOnly.mockResolvedValueOnce({
      rows: [{ value: 1, label: "Entrada" }],
    });
    expect(await service.selectedOptions(definition, 2, null, [1])).toEqual([
      { value: 1, label: "Entrada" },
    ]);
    expect(executeReadOnly.mock.calls[1][0]).toContain("ANY($1::text[])");
    expect(executeReadOnly.mock.calls[1][1]).toEqual([["1"]]);
    await expect(
      service.selectedOptions(definition, 2, null, Array(501).fill(1)),
    ).rejects.toThrow("Valores de opções inválidos");
  });
  it("validates submitted values against SQL, rather than the first options page", async () => {
    const { executeReadOnly, service } = fixture();
    executeReadOnly.mockResolvedValueOnce({ rows: [{ value: "999" }] });
    expect(
      await service.resolve([definition], { costCenter: [999] }, 2),
    ).toEqual({ costCenter: [999] });
    expect(executeReadOnly.mock.calls[1][0]).toContain("ANY($1::text[])");
    expect(executeReadOnly.mock.calls[1][1]).toEqual([["999"]]);
    const invalid = fixture();
    invalid.executeReadOnly.mockResolvedValueOnce({ rows: [] });
    await expect(
      invalid.service.resolve([definition], { costCenter: [999] }, 2),
    ).rejects.toThrow("opção inválida");
  });
});
