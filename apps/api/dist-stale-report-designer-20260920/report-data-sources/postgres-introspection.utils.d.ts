import { DataDictionaryLogicalType } from "@prisma/client";
export declare function assertSafePostgresIdentifier(value: string, label: string): void;
export declare function parseAllowedSchemas(configured: string | undefined, defaults: string[]): string[];
export declare function sanitizePostgresConnectionString(raw: string): string;
export declare function inferLogicalType(databaseType: string): DataDictionaryLogicalType;
export declare function humanizeDatabaseIdentifier(value: string): string;
