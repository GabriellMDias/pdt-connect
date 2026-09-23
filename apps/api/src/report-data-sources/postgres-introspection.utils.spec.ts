import { DataDictionaryLogicalType } from "@prisma/client";
import {
  assertSafePostgresIdentifier,
  humanizeDatabaseIdentifier,
  inferLogicalType,
  parseAllowedSchemas,
  sanitizePostgresConnectionString,
} from "./postgres-introspection.utils";

describe("postgres introspection utilities", () => {
  it("maps PostgreSQL types to stable logical types", () => {
    expect(inferLogicalType("integer")).toBe(DataDictionaryLogicalType.INTEGER);
    expect(inferLogicalType("numeric(12,2)")).toBe(
      DataDictionaryLogicalType.DECIMAL,
    );
    expect(inferLogicalType("timestamp with time zone")).toBe(
      DataDictionaryLogicalType.DATETIME,
    );
    expect(inferLogicalType("jsonb")).toBe(DataDictionaryLogicalType.JSON);
    expect(inferLogicalType("character varying(120)")).toBe(
      DataDictionaryLogicalType.TEXT,
    );
  });

  it("rejects identifiers outside the supported safe subset", () => {
    expect(() =>
      assertSafePostgresIdentifier("public", "Schema"),
    ).not.toThrow();
    expect(() =>
      assertSafePostgresIdentifier("public;drop", "Schema"),
    ).toThrow();
    expect(() =>
      assertSafePostgresIdentifier("schema-name", "Schema"),
    ).toThrow();
  });

  it.each(["text[]", "integer[]", "numeric(12,2)[]", "timestamp with time zone[]", "uuid[]"])("maps array %s as a collection instead of a scalar", (type) => {
    expect(inferLogicalType(type)).toBe(DataDictionaryLogicalType.JSON);
  });

  it("normalizes configured schemas and removes duplicates", () => {
    expect(parseAllowedSchemas("public, pdtconnect,public", [])).toEqual([
      "public",
      "pdtconnect",
    ]);
  });

  it("removes Prisma schema query parameter from pg connection strings", () => {
    expect(
      sanitizePostgresConnectionString(
        "postgresql://user:pass@localhost:5432/pdt?schema=public&sslmode=disable",
      ),
    ).not.toContain("schema=");
  });

  it("creates human labels without changing physical identifiers", () => {
    expect(humanizeDatabaseIdentifier("created_at")).toBe("Created at");
    expect(humanizeDatabaseIdentifier("storeName")).toBe("Store Name");
  });
});
