import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  DataDictionaryLogicalType,
  DataDictionaryObjectType,
  DataDictionarySource,
} from "@prisma/client";
import { PoolClient } from "pg";
import { PostgresCatalogAdapter } from "./postgres-catalog.adapter";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

class TestCatalogAdapter extends PostgresCatalogAdapter {
  readonly source = DataDictionarySource.VRMASTER;
  protected readonly allowedSchemas = ["public"];

  constructor(private readonly client: PoolClient) {
    super();
  }

  protected withClient<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    return callback(this.client);
  }
}

describe("PostgresCatalogAdapter", () => {
  it("consumes one read-only cursor snapshot in bounded batches and rolls back", async () => {
    let fetches = 0;
    const query = jest.fn(async (sql: string) =>
      sql.startsWith("FETCH")
        ? {
            rows: Array.from({ length: ++fetches === 1 ? 1000 : 1 }, () => ({
              id: 1,
            })),
            fields: [{ name: "id", dataTypeID: 23 }],
          }
        : { rows: [] },
    );
    const adapter = new TestCatalogAdapter({ query } as unknown as PoolClient);
    const consume = jest.fn().mockResolvedValue(undefined);
    await adapter.consumeReadOnly("SELECT $1 AS id", [1], consume);
    expect(query).toHaveBeenCalledWith(
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
    );
    expect(query).toHaveBeenCalledWith(
      "DECLARE dashboard_export NO SCROLL CURSOR FOR SELECT $1 AS id",
      [1],
    );
    expect(consume.mock.calls.map((call) => call[0].rows.length)).toEqual([
      1000, 1,
    ]);
    expect(query).toHaveBeenLastCalledWith("ROLLBACK");
  });
  it("rolls back a cursor when its consumer fails or download is cancelled", async () => {
    const query = jest.fn(async (_sql: string) => ({ rows: [], fields: [] }));
    const adapter = new TestCatalogAdapter({ query } as unknown as PoolClient);
    await expect(
      adapter.consumeReadOnly("SELECT 1", [], async () => {
        throw new Error("disk failure");
      }),
    ).rejects.toThrow("disk failure");
    expect(query).toHaveBeenLastCalledWith("ROLLBACK");
    const controller = new AbortController();
    controller.abort();
    query.mockClear();
    await expect(
      adapter.consumeReadOnly(
        "SELECT 1",
        [],
        async () => {},
        controller.signal,
      ),
    ).rejects.toThrow("cancelada");
    expect(query.mock.calls.some((call) => call[0].startsWith("FETCH"))).toBe(
      false,
    );
    expect(query).toHaveBeenLastCalledWith("ROLLBACK");
  });
  it("reads real incoming and composite foreign keys from pg_catalog without crossing the schema allowlist", () => {
    // PGlite loads WASM through dynamic imports, outside Jest's VM module sandbox.
    execFileSync(
      process.execPath,
      [
        "-r",
        "ts-node/register/transpile-only",
        "-r",
        "tsconfig-paths/register",
        join(__dirname, "../../test/postgres-catalog.integration.cjs"),
      ],
      {
        cwd: join(__dirname, "../.."),
        timeout: 25000,
        env: { ...process.env, REPORT_REQUIRE_READ_ONLY_DB_ROLE: "false" },
        stdio: "pipe",
      },
    );
  }, 30000);

  function createAdapter() {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes("FROM pg_catalog.pg_class")) {
        return {
          rows: [
            {
              schema_name: "public",
              object_name: "loja",
              relkind: "r",
            },
          ],
        };
      }
      if (sql.includes("FROM pg_catalog.pg_attribute")) {
        return {
          rows: [
            {
              column_name: "id_loja",
              database_type: "integer",
              nullable: false,
              primary_key: true,
              ordinal_position: 1,
            },
          ],
        };
      }
      return { rows: [] };
    });
    const client = { query } as unknown as PoolClient;
    return { adapter: new TestCatalogAdapter(client), query };
  }

  it("uses fixed read-only catalog queries and maps detected columns", async () => {
    const { adapter, query } = createAdapter();

    const result = await adapter.introspectObject("public", "loja");

    expect(result).toEqual({
      source: DataDictionarySource.VRMASTER,
      schemaName: "public",
      objectName: "loja",
      objectType: DataDictionaryObjectType.TABLE,
      relations: [],
      fields: [
        {
          columnName: "id_loja",
          databaseType: "integer",
          logicalType: DataDictionaryLogicalType.INTEGER,
          nullable: false,
          primaryKey: true,
          displayOrder: 0,
        },
      ],
    });
    expect(query).toHaveBeenCalledWith("BEGIN READ ONLY");
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("pg_catalog.pg_class"),
      ["public"],
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("pg_catalog.pg_attribute"),
      ["public", "loja"],
    );
  });

  it("rejects schemas outside the configured allowlist before querying", async () => {
    const { adapter, query } = createAdapter();

    await expect(adapter.listObjects("private")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects an object that was not returned by the catalog", async () => {
    const { adapter, query } = createAdapter();

    await expect(
      adapter.introspectObject("public", "inventada"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(
      query.mock.calls.some(([sql]) =>
        String(sql).includes("pg_catalog.pg_attribute"),
      ),
    ).toBe(false);
  });

  it("executes report SQL inside a read-only transaction with timeout and a hard row cap", async () => {
    const query = jest.fn(async (sql: string, _values?: unknown[]) => {
      if (sql.startsWith("SELECT * FROM ("))
        return {
          rows: [{ id: 1 }],
          fields: [{ name: "id", dataTypeID: 23 }],
        };
      return { rows: [], fields: [] };
    });
    const adapter = new TestCatalogAdapter({ query } as unknown as PoolClient);

    await expect(
      adapter.executeReadOnly(
        "select :not_interpolated",
        ["value"],
        99_999,
        99_999,
      ),
    ).resolves.toEqual({
      rows: [{ id: 1 }],
      fields: [{ name: "id", dataTypeId: 23 }],
    });

    expect(query.mock.calls[0]).toEqual(["BEGIN READ ONLY"]);
    expect(query).toHaveBeenCalledWith(
      "SELECT set_config('statement_timeout', $1, true)",
      ["30000"],
    );
    expect(query).toHaveBeenCalledWith(
      "SELECT * FROM (select :not_interpolated) AS report_query LIMIT 50000",
      ["value"],
    );
    expect(query).toHaveBeenLastCalledWith("ROLLBACK");
  });

  it("fails closed when an explicitly required report role has write privileges", async () => {
    const previous = process.env.REPORT_REQUIRE_READ_ONLY_DB_ROLE;
    process.env.REPORT_REQUIRE_READ_ONLY_DB_ROLE = "true";
    const query = jest.fn(async (sql: string) => {
      if (sql.includes("FROM pg_catalog.pg_roles"))
        return {
          rows: [
            {
              superuser: true,
              bypass_rls: true,
              create_db_objects: true,
              has_table_write: true,
            },
          ],
        };
      return { rows: [], fields: [] };
    });
    const adapter = new TestCatalogAdapter({ query } as unknown as PoolClient);
    try {
      await expect(
        adapter.executeReadOnly("select 1", [], 10, 1_000),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(query).not.toHaveBeenCalledWith("BEGIN READ ONLY");
    } finally {
      if (previous === undefined)
        delete process.env.REPORT_REQUIRE_READ_ONLY_DB_ROLE;
      else process.env.REPORT_REQUIRE_READ_ONLY_DB_ROLE = previous;
    }
  });

  it("honors the bounded higher ceiling requested by a full export", async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith("SELECT * FROM ("))
        return {
          rows: [{ id: 1 }],
          fields: [{ name: "id", dataTypeID: 23 }],
        };
      return { rows: [], fields: [] };
    });
    const adapter = new TestCatalogAdapter({ query } as unknown as PoolClient);

    await adapter.executeReadOnly("select 1", [], 100_001, 30_000, 100_001);

    expect(query).toHaveBeenCalledWith(
      "SELECT * FROM (select 1) AS report_query LIMIT 100001",
      [],
    );
  });
});
