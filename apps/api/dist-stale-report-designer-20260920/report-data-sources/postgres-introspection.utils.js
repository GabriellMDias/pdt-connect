"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertSafePostgresIdentifier = assertSafePostgresIdentifier;
exports.parseAllowedSchemas = parseAllowedSchemas;
exports.sanitizePostgresConnectionString = sanitizePostgresConnectionString;
exports.inferLogicalType = inferLogicalType;
exports.humanizeDatabaseIdentifier = humanizeDatabaseIdentifier;
const client_1 = require("@prisma/client");
const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;
function assertSafePostgresIdentifier(value, label) {
    if (!SAFE_IDENTIFIER.test(value)) {
        throw new Error(`${label} possui um identificador PostgreSQL não suportado.`);
    }
}
function parseAllowedSchemas(configured, defaults) {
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
function sanitizePostgresConnectionString(raw) {
    const parsed = new URL(raw);
    parsed.searchParams.delete("schema");
    return parsed.toString();
}
function inferLogicalType(databaseType) {
    const normalized = databaseType.trim().toLowerCase();
    if (normalized === "money")
        return client_1.DataDictionaryLogicalType.MONEY;
    if (normalized === "boolean" || normalized === "bool") {
        return client_1.DataDictionaryLogicalType.BOOLEAN;
    }
    if (normalized === "date")
        return client_1.DataDictionaryLogicalType.DATE;
    if (normalized.startsWith("timestamp")) {
        return client_1.DataDictionaryLogicalType.DATETIME;
    }
    if (normalized.startsWith("time"))
        return client_1.DataDictionaryLogicalType.TIME;
    if (normalized === "uuid")
        return client_1.DataDictionaryLogicalType.UUID;
    if (normalized === "json" || normalized === "jsonb") {
        return client_1.DataDictionaryLogicalType.JSON;
    }
    if (normalized === "smallint" ||
        normalized === "integer" ||
        normalized === "bigint" ||
        normalized === "int2" ||
        normalized === "int4" ||
        normalized === "int8" ||
        normalized.startsWith("smallserial") ||
        normalized.startsWith("serial") ||
        normalized.startsWith("bigserial")) {
        return client_1.DataDictionaryLogicalType.INTEGER;
    }
    if (normalized.startsWith("numeric") ||
        normalized.startsWith("decimal") ||
        normalized === "real" ||
        normalized === "double precision" ||
        normalized === "float4" ||
        normalized === "float8") {
        return client_1.DataDictionaryLogicalType.DECIMAL;
    }
    return client_1.DataDictionaryLogicalType.TEXT;
}
function humanizeDatabaseIdentifier(value) {
    const words = value
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .trim()
        .replace(/\s+/g, " ");
    if (!words)
        return value;
    return words.charAt(0).toLocaleUpperCase("pt-BR") + words.slice(1);
}
//# sourceMappingURL=postgres-introspection.utils.js.map