import {
  BadRequestException,
  Injectable,
  Logger
} from "@nestjs/common";
import type {
  PrimitiveValue,
  ReportField,
  ReportGroup,
  ReportParameter,
  ReportPreviewResult,
  ReportVariable
} from "@poc-report-builder/shared";
import { PrintWhenExpressionError } from "@poc-report-builder/shared";
import { technicalErrorMessage, technicalErrorStack } from "../common/redact-sensitive";
import { toDynamicSqlHttpException } from "../common/dynamic-sql-error";
import { DatabaseConnectionsService } from "../database-connections/database-connections.service";
import { ExternalPostgresService } from "../database-connections/external-postgres.service";
import { SqlSafetyService, type DynamicSqlPurpose } from "../database-connections/sql-safety.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReportsService } from "../reports/reports.service";
import { ExecuteReportDto } from "./dto/execute-report.dto";
import { ReportRendererService } from "./report-renderer.service";
import { pgFieldsToReportFields } from "./sql-utils";

@Injectable()
export class ReportExecutionsService {
  private readonly logger = new Logger(ReportExecutionsService.name);

  constructor(
    private readonly reportsService: ReportsService,
    private readonly databaseConnectionsService: DatabaseConnectionsService,
    private readonly externalPostgres: ExternalPostgresService,
    private readonly sqlSafety: SqlSafetyService,
    private readonly prisma: PrismaService,
    private readonly renderer: ReportRendererService
  ) {}

  async executeReport(reportId: string, dto: ExecuteReportDto = {}): Promise<ReportPreviewResult> {
    return this.execute(reportId, dto, "preview");
  }

  async executePdfReport(reportId: string, dto: ExecuteReportDto = {}): Promise<ReportPreviewResult> {
    return this.execute(reportId, dto, "pdf");
  }

  private async execute(
    reportId: string,
    dto: ExecuteReportDto,
    purpose: Extract<DynamicSqlPurpose, "preview" | "pdf">
  ): Promise<ReportPreviewResult> {
    const report = await this.reportsService.findRawById(reportId);
    const version = this.reportsService.toVersionDTO(report.currentVersion);
    const connection = await this.databaseConnectionsService.findRawById(report.connectionId);
    const inputParameters = this.resolveInputParameters(version.parameters, dto.parameters ?? {});
    const compiled = this.sqlSafety.compileForExecution(version.sqlText, version.parameters, inputParameters);
    const start = Date.now();
    const execution = await this.prisma.reportExecution.create({
      data: {
        reportId,
        reportVersionId: report.currentVersionId,
        status: "running",
        inputParameters: JSON.parse(JSON.stringify(inputParameters)),
        startedAt: new Date(start)
      }
    });

    try {
      const result = await this.externalPostgres.query(
        connection,
        this.sqlSafety.limitedQuery(compiled.text, purpose, dto.limit),
        compiled.values,
        { statementTimeoutMs: this.sqlSafety.resolveStatementTimeout() }
      );
      const runtimeFields = pgFieldsToReportFields(result.fields);
      const fields = this.mergeFields(version.fields, runtimeFields);
      const rows = this.sortRowsForGroups(result.rows as Record<string, PrimitiveValue>[], version.groups);
      const variables = this.calculateVariables(
        version.variables.filter((variable) => variable.resetType !== "group"),
        rows
      );
      const html = this.renderer.render({
        reportName: report.name,
        layout: version.layout,
        fields,
        parameters: inputParameters,
        variables,
        variableDefinitions: version.variables,
        groups: version.groups,
        rows
      });
      const finishedAt = new Date();
      const elapsedMs = finishedAt.getTime() - start;

      await this.prisma.reportExecution.update({
        where: { id: execution.id },
        data: {
          status: "success",
          rowCount: result.rowCount ?? result.rows.length,
          finishedAt,
          durationMs: elapsedMs
        }
      });

      return {
        html,
        fields,
        rows,
        variables,
        rowCount: rows.length,
        elapsedMs
      };
    } catch (error) {
      const finishedAt = new Date();
      this.logger.error(technicalErrorMessage(error), technicalErrorStack(error));
      await this.prisma.reportExecution.update({
        where: { id: execution.id },
        data: {
          status: "failed",
          finishedAt,
          durationMs: finishedAt.getTime() - start,
          errorMessage: technicalErrorMessage(error)
        }
      });
      if (error instanceof PrintWhenExpressionError) {
        throw new BadRequestException(error.message);
      }
      throw toDynamicSqlHttpException(error);
    }
  }

  private resolveInputParameters(
    definitions: ReportParameter[],
    providedParameters: Record<string, unknown>
  ): Record<string, unknown> {
    const resolved = { ...providedParameters };

    for (const definition of definitions) {
      const providedValue = resolved[definition.name];
      if (!this.isMissingParameterValue(providedValue)) {
        continue;
      }

      if (!this.isMissingParameterValue(definition.defaultValue)) {
        resolved[definition.name] = definition.defaultValue;
        continue;
      }

      if (definition.required) {
        throw new BadRequestException(`O parâmetro "${definition.name}" é obrigatório.`);
      }
    }

    return resolved;
  }

  private isMissingParameterValue(value: unknown): boolean {
    return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  }

  private mergeFields(configuredFields: ReportField[], runtimeFields: ReportField[]): ReportField[] {
    const configuredByName = new Map(configuredFields.map((field) => [field.name, field]));
    const runtimeNames = new Set(runtimeFields.map((field) => field.name));
    const mergedRuntimeFields = runtimeFields.map((field) => ({
      ...field,
      ...(configuredByName.get(field.name) ?? {})
    }));
    const configuredOnlyFields = configuredFields.filter((field) => !runtimeNames.has(field.name));

    return [...mergedRuntimeFields, ...configuredOnlyFields];
  }

  private calculateVariables(
    variables: ReportVariable[],
    rows: Record<string, PrimitiveValue>[]
  ): Record<string, PrimitiveValue> {
    return Object.fromEntries(variables.map((variable) => [variable.name, this.calculateVariable(variable, rows)]));
  }

  private calculateVariable(variable: ReportVariable, rows: Record<string, PrimitiveValue>[]): PrimitiveValue {
    const values = variable.fieldName
      ? rows.map((row) => row[variable.fieldName as string]).filter((value) => value !== null && value !== undefined)
      : [];

    if (variable.calculation === "count") {
      return variable.fieldName ? values.length : rows.length;
    }

    if (variable.calculation === "sum" || variable.calculation === "avg") {
      const numericValues = values.map((value) => Number(value)).filter((value) => Number.isFinite(value));
      const sum = numericValues.reduce((total, value) => total + value, 0);

      if (variable.calculation === "avg") {
        return numericValues.length > 0 ? this.roundDecimal(sum / numericValues.length) : 0;
      }

      return this.roundDecimal(sum);
    }

    if (variable.calculation === "min" || variable.calculation === "max") {
      if (values.length === 0) {
        return null;
      }

      return values.reduce((selected, value) => {
        const comparison = this.compareVariableValues(value, selected);
        return variable.calculation === "min"
          ? comparison < 0
            ? value
            : selected
          : comparison > 0
            ? value
            : selected;
      }, values[0]) as PrimitiveValue;
    }

    return null;
  }

  private sortRowsForGroups(
    rows: Record<string, PrimitiveValue>[],
    groups: ReportGroup[]
  ): Record<string, PrimitiveValue>[] {
    const enabledGroups = groups.filter((group) => group.enabled !== false && group.fieldName);
    if (enabledGroups.length === 0) {
      return rows;
    }

    return [...rows].sort((left, right) => {
      for (const group of enabledGroups) {
        const direction = group.sortDirection === "desc" ? -1 : 1;
        const comparison = this.compareVariableValues(left[group.fieldName], right[group.fieldName]) * direction;
        if (comparison !== 0) {
          return comparison;
        }
      }
      return 0;
    });
  }

  private compareVariableValues(left: unknown, right: unknown): number {
    const leftNumber = Number(left);
    const rightNumber = Number(right);
    if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return leftNumber - rightNumber;
    }

    const leftDate = left instanceof Date ? left.getTime() : Date.parse(String(left));
    const rightDate = right instanceof Date ? right.getTime() : Date.parse(String(right));
    if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
      return leftDate - rightDate;
    }

    return String(left).localeCompare(String(right));
  }

  private roundDecimal(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

}
