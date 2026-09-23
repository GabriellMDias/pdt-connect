import { DataDictionaryLogicalType } from "@prisma/client";

const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;

export function assertSafePostgresIdentifier(value: string, label: string) {
  if (!SAFE_IDENTIFIER.test(value)) {
    throw new Error(
      `${label} possui um identificador PostgreSQL não suportado.`,
    );
  }
}

export function parseAllowedSchemas(
  configured: string | undefined,
  defaults: string[],
): string[] {
  const values = configured
    ? configured
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : defaults;

  const unique = Array.from(new Set(values));
  for (const schema of unique) {
    assertSafePostgresIdentifier(schema, "Schema");
  }
  return unique;
}

export function sanitizePostgresConnectionString(raw: string): string {
  const parsed = new URL(raw);
  parsed.searchParams.delete("schema");
  return parsed.toString();
}

export function inferLogicalType(
  databaseType: string,
): DataDictionaryLogicalType {
  const normalized = databaseType.trim().toLowerCase();

  // Arrays are collections, not scalar dates/numbers; keep them out of scalar lookups.
  if (normalized.endsWith("[]")) return DataDictionaryLogicalType.JSON;

  if (normalized === "money") return DataDictionaryLogicalType.MONEY;
  if (normalized === "boolean" || normalized === "bool") {
    return DataDictionaryLogicalType.BOOLEAN;
  }
  if (normalized === "date") return DataDictionaryLogicalType.DATE;
  if (normalized.startsWith("timestamp")) {
    return DataDictionaryLogicalType.DATETIME;
  }
  if (normalized.startsWith("time")) return DataDictionaryLogicalType.TIME;
  if (normalized === "uuid") return DataDictionaryLogicalType.UUID;
  if (normalized === "json" || normalized === "jsonb") {
    return DataDictionaryLogicalType.JSON;
  }
  if (
    normalized === "smallint" ||
    normalized === "integer" ||
    normalized === "bigint" ||
    normalized === "int2" ||
    normalized === "int4" ||
    normalized === "int8" ||
    normalized.startsWith("smallserial") ||
    normalized.startsWith("serial") ||
    normalized.startsWith("bigserial")
  ) {
    return DataDictionaryLogicalType.INTEGER;
  }
  if (
    normalized.startsWith("numeric") ||
    normalized.startsWith("decimal") ||
    normalized === "real" ||
    normalized === "double precision" ||
    normalized === "float4" ||
    normalized === "float8"
  ) {
    return DataDictionaryLogicalType.DECIMAL;
  }
  return DataDictionaryLogicalType.TEXT;
}

export function humanizeDatabaseIdentifier(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

  if (!words) return value;
  return words.charAt(0).toLocaleUpperCase("pt-BR") + words.slice(1);
}
