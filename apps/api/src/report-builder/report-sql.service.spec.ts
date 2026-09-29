import { BadRequestException } from "@nestjs/common";
import {
  ReportSqlService,
  extractParameters,
  normalizeSql,
} from "./report-sql.service";

describe("ReportSqlService", () => {
  it("expands a date range into typed start/end binds", () => {
    const service = new ReportSqlService({} as never, {} as never);
    const definitions = [{ name: "period", type: "dateRange", required: true }];
    expect(
      service.parameterNames(
        "select 1 where current_date between :period_start and :period_end",
        definitions,
      ),
    ).toEqual(["period"]);
    expect(
      service.compileValues(
        "select 1 where current_date between :period_start and :period_end",
        definitions,
        { period: { start: "2026-09-01", end: "2026-09-30" } },
      ),
    ).toMatchObject({
      text: "select 1 where current_date between $1 and $2",
      values: ["2026-09-01", "2026-09-30"],
      parameterNames: ["period"],
    });
    expect(() =>
      service.compileValues("select :period", definitions, {
        period: { start: "2026-09-01", end: "2026-09-30" },
      }),
    ).toThrow("period_start");
  });
  const service = new ReportSqlService({} as never, {} as never);

  it("binds both endpoints of an omitted optional date range as null", () => {
    expect(
      service.compileValues(
        "select :period_start::date, :period_end::date",
        [{ name: "period", type: "dateRange", required: false }],
        { period: null },
      ).values,
    ).toEqual([null, null]);
    expect(() =>
      service.compileValues(
        "select :period_start::date, :period_end::date",
        [{ name: "period", type: "dateRange", required: true }],
        { period: null },
      ),
    ).toThrow(BadRequestException);
  });

  it("accepts one SELECT and ignores parameter-like text in literals and casts", () => {
    const sql =
      "select ':ignored', created_at::date from sales where store_id = :store";
    expect(normalizeSql(`${sql};`)).toBe(sql);
    expect(extractParameters(sql)).toEqual(["store"]);
  });

  it("rejects writes, multiple statements and dangerous functions", () => {
    expect(() => normalizeSql("update sales set total = 0")).toThrow(
      BadRequestException,
    );
    expect(() => normalizeSql("select 1; select 2")).toThrow(
      BadRequestException,
    );
    expect(() => normalizeSql("select pg_read_file('/etc/passwd')")).toThrow(
      BadRequestException,
    );
    expect(() =>
      normalizeSql("select pg_catalog.\"pg_read_file\"('/etc/passwd')"),
    ).toThrow(BadRequestException);
    expect(() => normalizeSql("select pg_sleep(60)")).toThrow(
      BadRequestException,
    );
  });

  it.each([
    "with removed as (delete from sales returning *) select * from removed",
    "select 1; copy sales to program 'id'",
    "do $$ begin perform 1; end $$",
    "call refresh_sales()",
    "select dblink('host=attacker', 'select 1')",
    "select pg_advisory_lock(1)",
    "select set_config('search_path', 'private', false)",
  ])("rejects malicious SQL: %s", (sql) => {
    expect(() => normalizeSql(sql)).toThrow(BadRequestException);
  });

  it("ignores comments and literals without allowing statement smuggling", () => {
    expect(
      normalizeSql("/* update x */ select '; delete' as text -- drop\n"),
    ).toContain("select");
    expect(() => normalizeSql("select 1 /* harmless ; */; select 2")).toThrow(
      BadRequestException,
    );
  });

  it("compiles named parameters as binds and reuses repeated values", () => {
    const compiled = service.compile(
      "select * from sales where store_id = :store or parent_store = :store",
      [{ name: "store", type: "integer", sampleValue: "7" }],
    );
    expect(compiled.text).toContain("store_id = $1");
    expect(compiled.text).toContain("parent_store = $1");
    expect(compiled.values).toEqual([7]);
  });

  it("binds an optional multi-select as an empty array for an ignored filter", () => {
    const compiled = service.compileValues(
      "select * from item where cardinality(:produto::integer[]) = 0 or id_produto = any(:produto::integer[])",
      [{ name: "produto", type: "multiSelect", required: false }],
      { produto: [] },
    );
    expect(compiled.text).toBe(
      "select * from item where cardinality($1::integer[]) = 0 or id_produto = any($1::integer[])",
    );
    expect(compiled.values).toEqual([[]]);
  });

  it("keeps casts and hostile scalar/array values exclusively in bind values", () => {
    const compiled = service.compileValues(
      "select * from sales where id = :id::integer and code = any(:codes::text[])",
      [
        { name: "id", type: "integer", required: true },
        { name: "codes", type: "multiSelect", required: true },
      ],
      { id: 7, codes: ["safe", "x'); delete from sales; --"] },
    );
    expect(compiled.text).toBe(
      "select * from sales where id = $1::integer and code = any($2::text[])",
    );
    expect(compiled.text).not.toContain("delete from sales");
    expect(compiled.values).toEqual([
      7,
      ["safe", "x'); delete from sales; --"],
    ]);
  });

  it("does not interpolate identifiers supplied as named parameters", () => {
    const compiled = service.compileValues(
      "select * from :tableName",
      [{ name: "tableName", type: "text", required: true }],
      { tableName: "sales; drop table users" },
    );
    expect(compiled.text).toBe("select * from $1");
    expect(compiled.values).toEqual(["sales; drop table users"]);
  });

  it("keeps optional nulls as bind values and validates real calendar dates", () => {
    const compiled = service.compileValues(
      "select * from sales where closed_at = :closedAt",
      [{ name: "closedAt", type: "date", required: false }],
      { closedAt: null },
    );
    expect(compiled.values).toEqual([null]);
    expect(() =>
      service.compileValues(
        "select :closedAt",
        [{ name: "closedAt", type: "date", required: true }],
        { closedAt: "2026-02-31" },
      ),
    ).toThrow(BadRequestException);
  });

  it("binds an optional empty multiSelect and rejects it when required", () => {
    expect(
      service.compileValues(
        "select :stores",
        [{ name: "stores", type: "multiSelect", required: false }],
        { stores: [] },
      ).values,
    ).toEqual([[]]);
    expect(() =>
      service.compileValues(
        "select :stores",
        [{ name: "stores", type: "multiSelect", required: true }],
        { stores: [] },
      ),
    ).toThrow(BadRequestException);
  });

  it("caps Designer samples with the configured backend limit", async () => {
    const executeReadOnly = jest
      .fn()
      .mockResolvedValue({ rows: [], fields: [] });
    const capped = new ReportSqlService(
      { get: jest.fn().mockReturnValue({ executeReadOnly }) } as never,
      {
        get: jest.fn((key: string) =>
          key === "REPORT_SAMPLE_MAX_ROWS" ? 25 : undefined,
        ),
      } as never,
    );
    await capped.execute("PDT_CONNECT" as never, "select 1", [], 10_000);
    expect(executeReadOnly).toHaveBeenCalledWith("select 1", [], 25, 10_000);
  });
});
