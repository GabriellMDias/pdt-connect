import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  DataDictionaryObjectType,
  DataDictionarySource,
  DataDictionaryRelationType,
} from "@prisma/client";
import { PoolClient, QueryResultRow } from "pg";
import {
  IntrospectedEntity,
  IntrospectedObject,
  IntrospectedRelation,
  ReadOnlyQueryResult,
  ReportDataSourceAdapter,
} from "./report-data-source.types";
import {
  assertSafePostgresIdentifier,
  inferLogicalType,
} from "./postgres-introspection.utils";

type ObjectRow = QueryResultRow & {
  schema_name: string;
  object_name: string;
  relkind: string;
};

type ColumnRow = QueryResultRow & {
  column_name: string;
  database_type: string;
  nullable: boolean;
  primary_key: boolean;
  ordinal_position: number;
};

export abstract class PostgresCatalogAdapter
  implements ReportDataSourceAdapter
{
  abstract readonly source: DataDictionarySource;

  protected abstract readonly allowedSchemas: string[];

  protected abstract withClient<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T>;

  private async readOnly<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    return this.withClient(async (client) => {
      await this.assertReadOnlyRole(client);
      await client.query("BEGIN READ ONLY");
      try {
        await client.query("SELECT set_config('statement_timeout', $1, true)", [
          "10000",
        ]);
        const result = await callback(client);
        await client.query("ROLLBACK");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // A exceção original é mais útil para diagnóstico.
        }
        throw error;
      }
    });
  }

  async listSchemas(): Promise<string[]> {
    if (this.allowedSchemas.length === 0) return [];

    const rows = await this.readOnly(async (client) => {
      const result = await client.query<{ schema_name: string }>(
        `
          SELECT n.nspname AS schema_name
          FROM pg_catalog.pg_namespace n
          WHERE n.nspname = ANY($1::text[])
            AND has_schema_privilege(n.nspname, 'USAGE')
          ORDER BY n.nspname
        `,
        [this.allowedSchemas],
      );
      return result.rows;
    });

    return rows.map((row) => row.schema_name);
  }

  async listObjects(schemaName: string): Promise<IntrospectedObject[]> {
    this.assertAllowedSchema(schemaName);

    const rows = await this.readOnly(async (client) => {
      const result = await client.query<ObjectRow>(
        `
          SELECT
            n.nspname AS schema_name,
            c.relname AS object_name,
            c.relkind
          FROM pg_catalog.pg_class c
          INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = $1
            AND c.relkind IN ('r', 'p', 'v', 'm')
            AND has_schema_privilege(n.oid, 'USAGE')
            AND has_table_privilege(c.oid, 'SELECT')
          ORDER BY c.relname
        `,
        [schemaName],
      );
      return result.rows;
    });

    return rows.map((row) => ({
      schemaName: row.schema_name,
      objectName: row.object_name,
      objectType:
        row.relkind === "v" || row.relkind === "m"
          ? DataDictionaryObjectType.VIEW
          : DataDictionaryObjectType.TABLE,
    }));
  }

  async introspectObject(
    schemaName: string,
    objectName: string,
  ): Promise<IntrospectedEntity> {
    this.assertAllowedSchema(schemaName);
    assertSafePostgresIdentifier(objectName, "Objeto");

    const object = (await this.listObjects(schemaName)).find(
      (item) => item.objectName === objectName,
    );
    if (!object) {
      throw new NotFoundException(
        "Tabela ou view não encontrada entre os objetos permitidos.",
      );
    }

    const rows = await this.readOnly(async (client) => {
      const result = await client.query<ColumnRow>(
        `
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
            AND has_schema_privilege(n.oid, 'USAGE')
            AND has_table_privilege(c.oid, 'SELECT')
            AND a.attnum > 0
            AND NOT a.attisdropped
          ORDER BY a.attnum
        `,
        [schemaName, objectName],
      );
      return result.rows;
    });

    if (rows.length === 0) {
      throw new NotFoundException(
        "Nenhuma coluna disponível para a tabela ou view selecionada.",
      );
    }

    return {
      source: this.source,
      ...object,
      relations: await this.introspectRelations(schemaName, objectName),
      fields: rows.map((row, index) => ({
        columnName: row.column_name,
        databaseType: row.database_type,
        logicalType: inferLogicalType(row.database_type),
        nullable: Boolean(row.nullable),
        primaryKey: Boolean(row.primary_key),
        displayOrder: index,
      })),
    };
  }

  private async introspectRelations(
    schemaName: string,
    objectName: string,
  ): Promise<IntrospectedRelation[]> {
    return this.readOnly(async (client) => {
      const result = await client.query(
        `
        SELECT fk.conname AS name, sn.nspname AS source_schema_name,
          sc.relname AS source_object_name, tn.nspname AS target_schema_name,
          tc.relname AS target_object_name,
          json_agg(json_build_object('sourceColumnName', sa.attname,
            'targetColumnName', ta.attname) ORDER BY pair.ordinality) AS field_pairs,
          EXISTS (SELECT 1 FROM pg_catalog.pg_index uq
            WHERE uq.indrelid = sc.oid AND uq.indisunique AND uq.indisvalid
              AND uq.indpred IS NULL AND uq.indexprs IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM unnest(uq.indkey::smallint[]) WITH ORDINALITY AS uk(attnum, position)
                WHERE uk.position <= uq.indnkeyatts AND NOT (uk.attnum = ANY(fk.conkey))
              )) AS source_unique
        FROM pg_catalog.pg_constraint fk
        JOIN pg_catalog.pg_class sc ON sc.oid = fk.conrelid
        JOIN pg_catalog.pg_namespace sn ON sn.oid = sc.relnamespace
        JOIN pg_catalog.pg_class tc ON tc.oid = fk.confrelid
        JOIN pg_catalog.pg_namespace tn ON tn.oid = tc.relnamespace
        CROSS JOIN LATERAL unnest(fk.conkey, fk.confkey) WITH ORDINALITY
          AS pair(source_attnum, target_attnum, ordinality)
        JOIN pg_catalog.pg_attribute sa ON sa.attrelid = sc.oid AND sa.attnum = pair.source_attnum
        JOIN pg_catalog.pg_attribute ta ON ta.attrelid = tc.oid AND ta.attnum = pair.target_attnum
        WHERE fk.contype = 'f'
          AND ((sn.nspname = $1 AND sc.relname = $2) OR (tn.nspname = $1 AND tc.relname = $2))
          AND sn.nspname = ANY($3::text[]) AND tn.nspname = ANY($3::text[])
          AND has_schema_privilege(sn.oid, 'USAGE') AND has_schema_privilege(tn.oid, 'USAGE')
          AND has_table_privilege(sc.oid, 'SELECT') AND has_table_privilege(tc.oid, 'SELECT')
          AND NOT sa.attisdropped AND NOT ta.attisdropped
        GROUP BY fk.oid, fk.conname, fk.conkey, sc.oid, sn.nspname, sc.relname, tn.nspname, tc.relname
        ORDER BY sn.nspname, sc.relname, fk.conname
      `,
        [schemaName, objectName, this.allowedSchemas],
      );
      return result.rows.map((row) => ({
        name: row.name,
        sourceSchemaName: row.source_schema_name,
        sourceObjectName: row.source_object_name,
        targetSchemaName: row.target_schema_name,
        targetObjectName: row.target_object_name,
        fieldPairs: row.field_pairs,
        relationType: row.source_unique
          ? DataDictionaryRelationType.ONE_TO_ONE
          : DataDictionaryRelationType.MANY_TO_ONE,
      }));
    });
  }

  async executeReadOnly(
    sql: string,
    values: unknown[],
    limit: number,
    timeoutMs: number,
    maxRows?: number,
  ): Promise<ReadOnlyQueryResult> {
    const configuredMaxRows = Number.isFinite(maxRows)
      ? Math.min(Math.max(Math.trunc(maxRows as number), 0), 1_048_576)
      : 50_000;
    const safeLimit = Math.min(
      Math.max(Math.trunc(limit), 0),
      configuredMaxRows,
    );
    const safeTimeout = Math.min(Math.max(Math.trunc(timeoutMs), 100), 30_000);
    return this.withClient(async (client) => {
      await this.assertReadOnlyRole(client);
      await client.query("BEGIN READ ONLY");
      try {
        await client.query("SELECT set_config('statement_timeout', $1, true)", [
          String(safeTimeout),
        ]);
        const result = await client.query<Record<string, unknown>>(
          `SELECT * FROM (${sql}) AS report_query LIMIT ${safeLimit}`,
          values,
        );
        await client.query("ROLLBACK");
        return {
          rows: result.rows,
          fields: result.fields.map((field) => ({
            name: field.name,
            dataTypeId: field.dataTypeID,
          })),
        };
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          /* preserva erro original */
        }
        throw error;
      }
    });
  }

  async consumeReadOnly(
    sql: string,
    values: unknown[],
    consume: (batch: ReadOnlyQueryResult) => Promise<void>,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.withClient(async (client) => {
      await this.assertReadOnlyRole(client);
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const started = Date.now();
      try {
        await client.query("SELECT set_config('statement_timeout', $1, true)", [
          "30000",
        ]);
        await client.query(
          "SELECT set_config('idle_in_transaction_session_timeout', $1, true)",
          ["60000"],
        );
        await client.query(
          `DECLARE dashboard_export NO SCROLL CURSOR FOR ${sql}`,
          values,
        );
        for (;;) {
          if (signal?.aborted)
            throw new BadRequestException("Exportação cancelada.");
          if (Date.now() - started > 15 * 60 * 1000)
            throw new BadRequestException(
              "A exportação excedeu 15 minutos. Restrinja o período e tente novamente.",
            );
          const result = await client.query(
            "FETCH FORWARD 1000 FROM dashboard_export",
          );
          await consume({
            rows: result.rows,
            fields: result.fields.map((field) => ({
              name: field.name,
              dataTypeId: field.dataTypeID,
            })),
          });
          if (result.rows.length < 1000) break;
        }
      } finally {
        await client.query("ROLLBACK");
      }
    });
  }

  private assertAllowedSchema(schemaName: string) {
    assertSafePostgresIdentifier(schemaName, "Schema");
    if (!this.allowedSchemas.includes(schemaName)) {
      throw new BadRequestException("Schema não permitido para esta fonte.");
    }
  }

  private async assertReadOnlyRole(client: PoolClient) {
    const configured = process.env.REPORT_REQUIRE_READ_ONLY_DB_ROLE;
    const required =
      configured === "true" ||
      (configured !== "false" && process.env.NODE_ENV === "production");
    if (!required) return;
    const result = await client.query<{
      superuser: boolean;
      bypass_rls: boolean;
      create_db_objects: boolean;
      has_table_write: boolean;
    }>(
      `
        SELECT
          r.rolsuper AS superuser,
          r.rolbypassrls AS bypass_rls,
          has_database_privilege(current_user, current_database(), 'CREATE') AS create_db_objects,
          EXISTS (
            SELECT 1
            FROM pg_catalog.pg_class c
            INNER JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = ANY($1::text[])
              AND c.relkind IN ('r', 'p')
              AND (
                has_table_privilege(c.oid, 'INSERT')
                OR has_table_privilege(c.oid, 'UPDATE')
                OR has_table_privilege(c.oid, 'DELETE')
                OR has_table_privilege(c.oid, 'TRUNCATE')
                OR has_table_privilege(c.oid, 'TRIGGER')
              )
          ) AS has_table_write
        FROM pg_catalog.pg_roles r
        WHERE r.rolname = current_user
      `,
      [this.allowedSchemas],
    );
    const role = result.rows[0];
    if (
      !role ||
      role.superuser ||
      role.bypass_rls ||
      role.create_db_objects ||
      role.has_table_write
    )
      throw new ServiceUnavailableException(
        "A fonte de relatórios exige uma role PostgreSQL dedicada e somente leitura.",
      );
  }
}
