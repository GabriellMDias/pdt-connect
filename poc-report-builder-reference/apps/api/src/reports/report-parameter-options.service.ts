import {
  Injectable,
  Logger,
  NotFoundException
} from "@nestjs/common";
import type {
  PrimitiveValue,
  ReportParameter,
  ReportParameterOption,
  ReportParameterQueryOptions
} from "@poc-report-builder/shared";
import { technicalErrorMessage, technicalErrorStack } from "../common/redact-sensitive";
import { toDynamicSqlHttpException } from "../common/dynamic-sql-error";
import { DatabaseConnectionsService } from "../database-connections/database-connections.service";
import { ExternalPostgresService } from "../database-connections/external-postgres.service";
import { SqlSafetyService } from "../database-connections/sql-safety.service";
import { ReportParameterOptionsDto } from "./dto/report-parameter-options.dto";
import { ReportsService } from "./reports.service";

@Injectable()
export class ReportParameterOptionsService {
  private readonly logger = new Logger(ReportParameterOptionsService.name);

  constructor(
    private readonly reportsService: ReportsService,
    private readonly databaseConnectionsService: DatabaseConnectionsService,
    private readonly externalPostgres: ExternalPostgresService,
    private readonly sqlSafety: SqlSafetyService
  ) {}

  async getOptions(
    reportId: string,
    parameterName: string,
    dto: ReportParameterOptionsDto = {}
  ): Promise<ReportParameterOption[]> {
    const report = await this.reportsService.findRawById(reportId);
    const version = this.reportsService.toVersionDTO(report.currentVersion);
    const parameter = version.parameters.find((candidate) => candidate.name === parameterName);

    if (!parameter) {
      throw new NotFoundException("Parâmetro do relatório não encontrado.");
    }

    if (this.hasQueryOptions(parameter.queryOptions)) {
      return this.loadQueryOptions(report.connectionId, parameter.queryOptions, version.parameters, dto);
    }

    return (parameter.options ?? [])
      .slice(0, this.sqlSafety.resolveLimit("options", dto.limit))
      .map((option) => this.normalizeOption(option));
  }

  private async loadQueryOptions(
    connectionId: string,
    queryOptions: ReportParameterQueryOptions,
    parameterDefinitions: ReportParameter[],
    dto: ReportParameterOptionsDto
  ): Promise<ReportParameterOption[]> {
    const connection = await this.databaseConnectionsService.findRawById(connectionId);

    try {
      const compiled = this.sqlSafety.compileForExecution(
        queryOptions.sql,
        parameterDefinitions,
        dto.parameters ?? {}
      );
      const result = await this.externalPostgres.query(
        connection,
        this.sqlSafety.limitedQuery(compiled.text, "options", dto.limit),
        compiled.values,
        { statementTimeoutMs: this.sqlSafety.resolveStatementTimeout() }
      );

      return result.rows.map((row) =>
        this.normalizeOption({
          label: this.readLabel(row, queryOptions.labelField),
          value: this.readValue(row, queryOptions.valueField)
        })
      );
    } catch (error) {
      this.logger.error(technicalErrorMessage(error), technicalErrorStack(error));
      throw toDynamicSqlHttpException(error, "carregar as opções do parâmetro");
    }
  }

  private hasQueryOptions(value: ReportParameterQueryOptions | undefined): value is ReportParameterQueryOptions {
    return Boolean(value?.sql?.trim() && value.valueField?.trim() && value.labelField?.trim());
  }

  private readLabel(row: Record<string, unknown>, fieldName: string): string {
    const value = row[fieldName];
    if (value === undefined || value === null) {
      return "";
    }

    return String(value);
  }

  private readValue(row: Record<string, unknown>, fieldName: string): PrimitiveValue {
    const value = row[fieldName];
    if (value === undefined || value === null) {
      return null;
    }

    if (value instanceof Date) {
      return value;
    }

    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return value;
    }

    return JSON.stringify(value);
  }

  private normalizeOption(option: ReportParameterOption): ReportParameterOption {
    return {
      label: option.label === undefined || option.label === null ? "" : String(option.label),
      value: this.normalizeOptionValue(option.value)
    };
  }

  private normalizeOptionValue(value: unknown): PrimitiveValue {
    if (value === undefined || value === null) {
      return null;
    }

    if (value instanceof Date) {
      return value;
    }

    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return value;
    }

    return JSON.stringify(value);
  }

}
