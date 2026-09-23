import {
  Injectable,
  Logger
} from "@nestjs/common";
import type { DatabaseConnection } from "@prisma/client";
import { Client } from "pg";
import type {
  ReportSqlDiscoverFieldsResult,
  ReportSqlSampleResult,
  ReportSqlValidationResult
} from "@poc-report-builder/shared";
import { technicalErrorMessage, technicalErrorStack } from "../common/redact-sensitive";
import { toDynamicSqlHttpException } from "../common/dynamic-sql-error";
import { DatabaseConnectionsService } from "../database-connections/database-connections.service";
import { ExternalPostgresService } from "../database-connections/external-postgres.service";
import { SqlSafetyService } from "../database-connections/sql-safety.service";
import { pgFieldsToDiscoveredFields } from "../report-executions/sql-utils";
import { ReportSqlRequestDto } from "./dto/report-sql.dto";

@Injectable()
export class ReportSqlService {
  private readonly logger = new Logger(ReportSqlService.name);

  constructor(
    private readonly databaseConnectionsService: DatabaseConnectionsService,
    private readonly externalPostgres: ExternalPostgresService,
    private readonly sqlSafety: SqlSafetyService
  ) {}

  async validateSql(dto: ReportSqlRequestDto): Promise<ReportSqlValidationResult> {
    const connection = await this.databaseConnectionsService.findRawById(dto.connectionId);
    const compiled = this.sqlSafety.compileNamed(dto.sqlText, dto.parameters ?? []);
    const startedAt = Date.now();

    await this.withClient(connection, dto.statementTimeoutMs, async (client) => {
      await client.query(this.sqlSafety.fieldDetectionQuery(compiled.text), compiled.values);
    });

    return {
      ok: true,
      parameterNames: compiled.parameterNames,
      elapsedMs: Date.now() - startedAt
    };
  }

  async discoverFields(dto: ReportSqlRequestDto): Promise<ReportSqlDiscoverFieldsResult> {
    const connection = await this.databaseConnectionsService.findRawById(dto.connectionId);
    const compiled = this.sqlSafety.compileNamed(dto.sqlText, dto.parameters ?? []);

    return this.withClient(connection, dto.statementTimeoutMs, async (client) => {
      const result = await client.query(this.sqlSafety.fieldDetectionQuery(compiled.text), compiled.values);
      const typeNames = await this.loadPgTypeNames(client, result.fields.map((field) => field.dataTypeID));

      return {
        fields: pgFieldsToDiscoveredFields(result.fields, typeNames)
      };
    });
  }

  async sample(dto: ReportSqlRequestDto): Promise<ReportSqlSampleResult> {
    const connection = await this.databaseConnectionsService.findRawById(dto.connectionId);
    const compiled = this.sqlSafety.compileNamed(dto.sqlText, dto.parameters ?? []);

    return this.withClient(connection, dto.statementTimeoutMs, async (client) => {
      const result = await client.query(this.sqlSafety.limitedQuery(compiled.text, "sample", dto.limit), compiled.values);
      const typeNames = await this.loadPgTypeNames(client, result.fields.map((field) => field.dataTypeID));

      return {
        fields: pgFieldsToDiscoveredFields(result.fields, typeNames),
        rows: result.rows,
        rowCount: result.rows.length
      };
    });
  }

  private async withClient<T>(
    connection: DatabaseConnection,
    statementTimeoutMs: number | undefined,
    operation: (client: Client) => Promise<T>
  ): Promise<T> {
    try {
      return await this.externalPostgres.withClient(connection, operation, {
        statementTimeoutMs: this.sqlSafety.resolveStatementTimeout(statementTimeoutMs)
      });
    } catch (error) {
      this.logger.error(technicalErrorMessage(error), technicalErrorStack(error));
      throw toDynamicSqlHttpException(error);
    }
  }

  private async loadPgTypeNames(client: Client, oidValues: number[]): Promise<Map<number, string>> {
    const uniqueOids = Array.from(new Set(oidValues));
    if (uniqueOids.length === 0) {
      return new Map();
    }

    try {
      const result = await client.query<{ oid: number; typname: string }>(
        "select oid::int as oid, typname from pg_type where oid = any($1::oid[])",
        [uniqueOids]
      );
      return new Map(result.rows.map((row) => [Number(row.oid), row.typname]));
    } catch (error) {
      this.logger.warn(`Failed to load PostgreSQL type names: ${technicalErrorMessage(error)}`);
      return new Map();
    }
  }

}
