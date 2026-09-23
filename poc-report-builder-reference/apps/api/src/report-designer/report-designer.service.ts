import { Injectable } from "@nestjs/common";
import type { ReportField } from "@poc-report-builder/shared";
import { DatabaseConnectionsService } from "../database-connections/database-connections.service";
import { ExternalPostgresService } from "../database-connections/external-postgres.service";
import { SqlSafetyService } from "../database-connections/sql-safety.service";
import { pgFieldsToReportFields } from "../report-executions/sql-utils";
import { ReportsService } from "../reports/reports.service";
import { DetectFieldsDto } from "./dto/detect-fields.dto";
import { UpdateDesignerDto } from "./dto/update-designer.dto";

@Injectable()
export class ReportDesignerService {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly databaseConnectionsService: DatabaseConnectionsService,
    private readonly externalPostgres: ExternalPostgresService,
    private readonly sqlSafety: SqlSafetyService
  ) {}

  async getDesignerState(reportId: string) {
    return this.reportsService.findOne(reportId);
  }

  async updateDesignerState(reportId: string, dto: UpdateDesignerDto) {
    return this.reportsService.update(reportId, dto);
  }

  async detectFields(reportId: string, dto: DetectFieldsDto): Promise<ReportField[]> {
    const report = await this.reportsService.findRawById(reportId);
    const version = this.reportsService.toVersionDTO(report.currentVersion);
    const sql = this.sqlSafety.validate(dto.sql ?? report.sql);
    const connection = await this.databaseConnectionsService.findRawById(report.connectionId);
    const validationValues = Object.fromEntries(
      version.parameters
        .filter((parameter) => parameter.sampleValue !== undefined && parameter.sampleValue !== "")
        .map((parameter) => [parameter.name, parameter.sampleValue])
    );
    const compiled = this.sqlSafety.compileForExecution(sql, version.parameters, {
      ...validationValues,
      ...(dto.parameterValues ?? {})
    });
    const result = await this.externalPostgres.query(
      connection,
      this.sqlSafety.fieldDetectionQuery(compiled.text),
      compiled.values,
      { statementTimeoutMs: this.sqlSafety.resolveStatementTimeout() }
    );
    const fields = pgFieldsToReportFields(result.fields);

    await this.reportsService.update(reportId, {
      sql,
      fields
    });

    return fields;
  }
}
