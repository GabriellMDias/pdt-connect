"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostgresCatalogAdapter = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const postgres_introspection_utils_1 = require("./postgres-introspection.utils");
class PostgresCatalogAdapter {
    async readOnly(callback) {
        return this.withClient(async (client) => {
            await client.query("BEGIN READ ONLY");
            try {
                await client.query("SELECT set_config('statement_timeout', $1, true)", [
                    "10000",
                ]);
                const result = await callback(client);
                await client.query("ROLLBACK");
                return result;
            }
            catch (error) {
                try {
                    await client.query("ROLLBACK");
                }
                catch {
                }
                throw error;
            }
        });
    }
    async listSchemas() {
        if (this.allowedSchemas.length === 0)
            return [];
        const rows = await this.readOnly(async (client) => {
            const result = await client.query(`
          SELECT n.nspname AS schema_name
          FROM pg_catalog.pg_namespace n
          WHERE n.nspname = ANY($1::text[])
            AND has_schema_privilege(n.nspname, 'USAGE')
          ORDER BY n.nspname
        `, [this.allowedSchemas]);
            return result.rows;
        });
        return rows.map((row) => row.schema_name);
    }
    async listObjects(schemaName) {
        this.assertAllowedSchema(schemaName);
        const rows = await this.readOnly(async (client) => {
            const result = await client.query(`
          SELECT
            n.nspname AS schema_name,
            c.relname AS object_name,
            c.relkind
          FROM pg_catalog.pg_class c
          INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = $1
            AND c.relkind IN ('r', 'p', 'v', 'm')
            AND has_table_privilege(c.oid, 'SELECT')
          ORDER BY c.relname
        `, [schemaName]);
            return result.rows;
        });
        return rows.map((row) => ({
            schemaName: row.schema_name,
            objectName: row.object_name,
            objectType: row.relkind === "v" || row.relkind === "m"
                ? client_1.DataDictionaryObjectType.VIEW
                : client_1.DataDictionaryObjectType.TABLE,
        }));
    }
    async introspectObject(schemaName, objectName) {
        this.assertAllowedSchema(schemaName);
        (0, postgres_introspection_utils_1.assertSafePostgresIdentifier)(objectName, "Objeto");
        const object = (await this.listObjects(schemaName)).find((item) => item.objectName === objectName);
        if (!object) {
            throw new common_1.NotFoundException("Tabela ou view não encontrada entre os objetos permitidos.");
        }
        const rows = await this.readOnly(async (client) => {
            const result = await client.query(`
          SELECT
            a.attname AS column_name,
            pg_catalog.format_type(a.atttypid, a.atttypmod) AS database_type,
            NOT a.attnotnull AS nullable,
            EXISTS (
              SELECT 1
              FROM pg_catalog.pg_constraint pk
              WHERE pk.conrelid = c.oid
                AND pk.contype = 'p'
                AND a.attnum = ANY(pk.conkey)
            ) AS primary_key,
            a.attnum AS ordinal_position
          FROM pg_catalog.pg_attribute a
          INNER JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
          INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = $1
            AND c.relname = $2
            AND c.relkind IN ('r', 'p', 'v', 'm')
            AND a.attnum > 0
            AND NOT a.attisdropped
          ORDER BY a.attnum
        `, [schemaName, objectName]);
            return result.rows;
        });
        if (rows.length === 0) {
            throw new common_1.NotFoundException("Nenhuma coluna disponível para a tabela ou view selecionada.");
        }
        return {
            source: this.source,
            ...object,
            fields: rows.map((row, index) => ({
                columnName: row.column_name,
                databaseType: row.database_type,
                logicalType: (0, postgres_introspection_utils_1.inferLogicalType)(row.database_type),
                nullable: Boolean(row.nullable),
                primaryKey: Boolean(row.primary_key),
                displayOrder: index,
            })),
        };
    }
    async executeReadOnly(sql, values, limit, timeoutMs) {
        const safeLimit = Math.min(Math.max(Math.trunc(limit), 0), 500);
        const safeTimeout = Math.min(Math.max(Math.trunc(timeoutMs), 100), 30_000);
        return this.withClient(async (client) => {
            await client.query("BEGIN READ ONLY");
            try {
                await client.query("SELECT set_config('statement_timeout', $1, true)", [
                    String(safeTimeout),
                ]);
                const result = await client.query(`SELECT * FROM (${sql}) AS report_query LIMIT ${safeLimit}`, values);
                await client.query("ROLLBACK");
                return {
                    rows: result.rows,
                    fields: result.fields.map((field) => ({
                        name: field.name,
                        dataTypeId: field.dataTypeID,
                    })),
                };
            }
            catch (error) {
                try {
                    await client.query("ROLLBACK");
                }
                catch {
                }
                throw error;
            }
        });
    }
    assertAllowedSchema(schemaName) {
        (0, postgres_introspection_utils_1.assertSafePostgresIdentifier)(schemaName, "Schema");
        if (!this.allowedSchemas.includes(schemaName)) {
            throw new common_1.BadRequestException("Schema não permitido para esta fonte.");
        }
    }
}
exports.PostgresCatalogAdapter = PostgresCatalogAdapter;
//# sourceMappingURL=postgres-catalog.adapter.js.map