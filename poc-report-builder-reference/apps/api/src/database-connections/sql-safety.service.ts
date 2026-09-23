import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  compileNamedParameterSql,
  compileReportSql,
  compileReportSqlWithDefinitions,
  normalizeAuthorSql,
  wrapSqlForFieldDetection,
  wrapSqlWithLimit,
  type CompiledSql,
  type SqlParameterValue
} from "../report-executions/sql-utils";

export type DynamicSqlPurpose = "sample" | "preview" | "pdf" | "options";

const HARD_MAX_LIMITS: Record<DynamicSqlPurpose, number> = {
  sample: 500,
  preview: 5000,
  pdf: 10000,
  options: 500
};

const DEFAULT_LIMITS: Record<DynamicSqlPurpose, number> = {
  sample: 50,
  preview: 500,
  pdf: 500,
  options: 100
};

@Injectable()
export class SqlSafetyService {
  constructor(private readonly configService: ConfigService) {}

  validate(sql: string): string {
    return normalizeAuthorSql(sql);
  }

  compile(sql: string, parameters: Record<string, unknown> = {}): CompiledSql {
    return compileReportSql(sql, parameters);
  }

  compileNamed(sql: string, parameters: SqlParameterValue[] = []): CompiledSql {
    return compileNamedParameterSql(sql, parameters);
  }

  compileForExecution(
    sql: string,
    parameters: SqlParameterValue[],
    providedValues: Record<string, unknown> = {}
  ): CompiledSql {
    return compileReportSqlWithDefinitions(sql, parameters, providedValues);
  }

  fieldDetectionQuery(compiledSql: string): string {
    return wrapSqlForFieldDetection(compiledSql);
  }

  limitedQuery(compiledSql: string, purpose: DynamicSqlPurpose, requestedLimit?: number): string {
    return wrapSqlWithLimit(compiledSql, this.resolveLimit(purpose, requestedLimit));
  }

  resolveLimit(purpose: DynamicSqlPurpose, requestedLimit?: number): number {
    const configuredMaximum =
      purpose === "pdf"
        ? this.configService.get<number>("PDF_MAX_ROWS") ?? HARD_MAX_LIMITS.pdf
        : HARD_MAX_LIMITS[purpose];
    const maximum = Math.min(Math.max(Math.trunc(configuredMaximum), 1), HARD_MAX_LIMITS[purpose]);
    const fallback = Math.min(DEFAULT_LIMITS[purpose], maximum);

    if (requestedLimit === undefined || !Number.isFinite(requestedLimit)) {
      return fallback;
    }

    return Math.min(Math.max(Math.trunc(requestedLimit), 1), maximum);
  }

  resolveStatementTimeout(requestedTimeoutMs?: number): number {
    const configuredDefault = Math.max(
      100,
      Math.trunc(this.configService.get<number>("SQL_STATEMENT_TIMEOUT_MS") ?? 30000)
    );

    if (requestedTimeoutMs === undefined || !Number.isFinite(requestedTimeoutMs)) {
      return configuredDefault;
    }

    return Math.min(Math.max(Math.trunc(requestedTimeoutMs), 100), configuredDefault);
  }
}
