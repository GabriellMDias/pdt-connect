import { BadRequestException } from "@nestjs/common";
import {
  compileReportBlock,
  compileReportDistinct,
  compileReportExport,
  ReportQueryBlocks,
} from "./report-sql-blocks";
import { ReportSqlService } from "./report-sql.service";

describe("Bounded report query blocks", () => {
  const options: ReportQueryBlocks = {
    fields: ["id", "name"],
    offset: 0,
    limit: 20,
    count: false,
    stableSort: { field: "id", direction: "asc" },
  };
  const compiled = {
    text: "select $1::integer as id, 'sale' as name",
    values: [1],
    parameterNames: ["store"],
  };

  it("binds named inputs, filter values, LIMIT and OFFSET separately", () => {
    const result = compileReportBlock(compiled, {
      ...options,
      offset: 40,
      filters: [
        { field: "name", operator: "eq", value: "'; DELETE FROM users;--" },
      ],
    });
    expect(result.text).not.toContain("DELETE");
    expect(result.text).toContain('dashboard_rows."name" = $2');
    expect(result.text).toContain("LIMIT $3 OFFSET $4");
    expect(result.values).toEqual([1, "'; DELETE FROM users;--", 21, 40]);
    expect(result.stats).toBeUndefined();
  });

  it("represents all-except and empty selections including NULL with bound values", () => {
    const selected = compileReportBlock(compiled, {
      ...options,
      filters: [
        {
          field: "name",
          operator: "in",
          values: ["'; DROP TABLE users;--", null],
        },
      ],
    });
    expect(selected.text).toContain(
      '(dashboard_rows."name" IN ($2) OR dashboard_rows."name" IS NULL)',
    );
    expect(selected.text).not.toContain("DROP");
    expect(selected.values[1]).toBe("'; DROP TABLE users;--");
    const excluded = compileReportBlock(compiled, {
      ...options,
      filters: [{ field: "name", operator: "notIn", values: ["sale"] }],
    });
    expect(excluded.text).toContain(
      '(dashboard_rows."name" NOT IN ($2) OR dashboard_rows."name" IS NULL)',
    );
    expect(
      compileReportBlock(compiled, {
        ...options,
        filters: [{ field: "id", operator: "in", values: [] }],
      }).text,
    ).toContain("WHERE FALSE");
    expect(
      compileReportBlock(compiled, {
        ...options,
        filters: [{ field: "id", operator: "notIn", values: [] }],
      }).text,
    ).toContain("WHERE TRUE");
    expect(() =>
      compileReportBlock(compiled, {
        ...options,
        filters: [{ field: "id", operator: "in", values: [{}] }],
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      compileReportBlock(compiled, {
        ...options,
        filters: [{ field: "id", operator: "in", values: Array(1001).fill(1) }],
      }),
    ).toThrow(BadRequestException);
  });

  it("fetches distinct values incrementally, excluding only its own valid filter and escaping search", () => {
    const result = compileReportDistinct(compiled, {
      fields: options.fields,
      field: "name",
      offset: 20,
      limit: 20,
      search: "%_\\",
      filters: [
        { field: "name", operator: "in", values: ["own"] },
        { field: "id", operator: "in", values: [1] },
      ],
    });
    expect(result.text).toContain(
      'SELECT DISTINCT dashboard_rows."name" AS "value"',
    );
    expect(result.text).not.toContain("COUNT");
    expect(result.text).toContain(
      'ORDER BY dashboard_rows."name" ASC NULLS LAST',
    );
    expect(result.values).toEqual([1, 1, "%\\%\\_\\\\%", 21, 20]);
    expect(() =>
      compileReportDistinct(compiled, {
        fields: options.fields,
        field: "name",
        offset: 0,
        limit: 101,
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      compileReportDistinct(compiled, {
        fields: options.fields,
        field: "name",
        offset: 0,
        limit: 20,
        filters: [{ field: "name", operator: "in", values: [{}] }],
      }),
    ).toThrow(BadRequestException);
  });

  it("exports bounded complete filtered data with lookahead and never silently truncates", async () => {
    const adapter = {
      executeReadOnly: jest
        .fn()
        .mockResolvedValue({
          rows: [{ id: 1 }, { id: 2 }],
          fields: [{ name: "id", dataTypeId: 23 }],
        }),
    };
    const service = new ReportSqlService(
      { get: () => adapter } as never,
      { get: () => undefined } as never,
    );
    await expect(
      service.executeExportValues(
        "PDT_CONNECT",
        "select 1 as id",
        [],
        {},
        {
          fields: ["id"],
          filters: [{ field: "id", operator: "in", values: [1, 2] }],
        },
        1,
      ),
    ).rejects.toThrow("excede 1 linhas");
    expect(adapter.executeReadOnly).toHaveBeenCalledWith(
      expect.stringContaining('dashboard_rows."id" IN ($1, $2)'),
      [1, 2, 2, 0],
      2,
      30000,
    );
    expect(() =>
      compileReportExport(compiled, { fields: options.fields }, 1048576),
    ).toThrow();
  });

  it("rejects forged identifiers, operators and out-of-bound windows", () => {
    for (const change of [
      { offset: -1 },
      { offset: 10000001 },
      { limit: 501 },
      { limit: Number.NaN },
      { sort: { field: 'id"; DELETE FROM users;--', direction: "asc" } },
      { sort: { field: "id", direction: "asc;drop table users" } },
      { filters: [{ field: "id", operator: "constructor", value: 1 }] },
      {
        filters: [{ field: "id", operator: "eq", value: { malicious: true } }],
      },
    ])
      expect(() =>
        compileReportBlock(compiled, {
          ...options,
          ...change,
        } as ReportQueryBlocks),
      ).toThrow(BadRequestException);
  });

  it("quotes metadata aliases and adds stable tie breaker after user sort", () => {
    const result = compileReportBlock(compiled, {
      ...options,
      fields: ['unusual"name', "id"],
      sort: { field: 'unusual"name', direction: "desc" },
    });
    expect(result.text).toContain(
      'ORDER BY dashboard_rows."unusual""name" DESC NULLS LAST, dashboard_rows."id" ASC NULLS LAST',
    );
  });

  it("does not count continuous blocks and keeps centralized read-only execution", async () => {
    const adapter = {
      executeReadOnly: jest.fn().mockResolvedValue({
        rows: Array.from({ length: 21 }, (_, id) => ({ id })),
        fields: [{ name: "id", dataTypeId: 23 }],
      }),
    };
    const service = new ReportSqlService(
      { get: () => adapter } as never,
      { get: () => undefined } as never,
    );
    const result = await service.executeBlockValues(
      "PDT_CONNECT",
      "select :store::int as id",
      [{ name: "store", type: "integer" }],
      { store: 3 },
      options,
    );
    expect(adapter.executeReadOnly).toHaveBeenCalledTimes(1);
    expect(adapter.executeReadOnly).toHaveBeenCalledWith(
      expect.stringContaining("LIMIT $2 OFFSET $3"),
      [3, 21, 0],
      21,
      10000,
    );
    expect(result.rows).toHaveLength(20);
    expect(result.hasMore).toBe(true);
    expect(result.total).toBeUndefined();
    expect(result.aggregates).toBeUndefined();
    await expect(
      service.executeBlockValues(
        "PDT_CONNECT",
        "select 1; DELETE FROM users",
        [],
        {},
        options,
      ),
    ).rejects.toThrow();
  });
});
