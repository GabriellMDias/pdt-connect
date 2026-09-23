import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { logicalTypeByOid } from "./report-field-types";
import {
  Permissions,
  PermissionsAny,
} from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import {
  CreateReportDto,
  ExecuteReportDto,
  PublishReportDto,
  ReportQueryDto,
  SaveDraftDto,
  UpdateReportDto,
} from "./dto/report-builder.dto";
import { ReportBuilderService } from "./report-builder.service";
import { ReportSqlService } from "./report-sql.service";
import { ReportExecutionEngineService } from "./report-execution-engine.service";
import { ReportPdfService } from "./report-pdf.service";
import { ReportOutputType } from "@prisma/client";
import type { Request, Response } from "express";

@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("reports")
export class ReportBuilderController {
  constructor(
    private readonly reports: ReportBuilderService,
    private readonly sql: ReportSqlService,
    private readonly engine: ReportExecutionEngineService,
    private readonly pdf: ReportPdfService,
  ) {}

  @Get() @PermissionsAny("reports:consultar", "reports:manter") list() {
    return this.reports.list();
  }
  @Post() @Permissions("reports:manter") create(@Body() dto: CreateReportDto) {
    return this.reports.create(dto);
  }
  @Get(":id") @PermissionsAny("reports:consultar", "reports:manter") get(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.get(id);
  }
  @Patch(":id") @Permissions("reports:manter") update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportDto,
  ) {
    return this.reports.update(id, dto);
  }
  @Delete(":id") @Permissions("reports:manter") remove(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.remove(id);
  }
  @Get(":id/executions")
  @PermissionsAny("reports:consultar", "reports:manter")
  executions(@Param("id", ParseUUIDPipe) id: string) {
    return this.reports.executions(id);
  }
  @Get(":id/draft") @Permissions("reports:manter") draft(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.reports.draft(id);
  }
  @Patch(":id/draft") @Permissions("reports:manter") save(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SaveDraftDto,
  ) {
    return this.reports.saveDraft(id, dto);
  }
  @Post(":id/publish") @Permissions("reports:publicar") publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PublishReportDto = {},
  ) {
    return this.reports.publish(id, dto);
  }

  @Post(":id/draft/preview")
  @Permissions("reports:manter")
  previewDraft(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ExecuteReportDto,
    @Req() request: Request,
  ) {
    return this.engine.execute({
      reportId: id,
      versionMode: "DRAFT",
      outputType: ReportOutputType.PREVIEW,
      parameters: dto.parameters,
      userId: requestUserId(request),
      access: "designer",
    });
  }

  @Get(":id/draft/parameters/:parameterName/options")
  @Permissions("reports:manter")
  draftParameterOptions(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("parameterName") parameterName: string,
    @Query("search") search: string | undefined,
    @Req() request: Request,
  ) {
    return this.engine.draftParameterOptions(
      id,
      parameterName,
      requestUserId(request),
      search,
    );
  }

  @Post(":id/draft/pdf")
  @Permissions("reports:manter")
  async pdfDraft(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ExecuteReportDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.pdf.execute({
      reportId: id,
      versionMode: "DRAFT",
      parameters: dto.parameters,
      userId: requestUserId(request),
      access: "designer",
    });
    response.setHeader("Content-Type", "application/pdf");
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.fileName}"`,
    );
    response.setHeader("X-Report-Execution-Id", result.executionId);
    return new StreamableFile(result.buffer);
  }

  @Post(":id/query/validate")
  @Permissions("reports:manter")
  async validateQuery(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportQueryDto,
  ) {
    await this.reports.get(id);
    return this.sql.validate(dto.sqlText);
  }

  @Post(":id/query/fields")
  @Permissions("reports:manter")
  async fields(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportQueryDto,
  ) {
    const report = await this.reports.get(id);
    const result = await this.sql.execute(
      report.dataSource,
      dto.sqlText,
      dto.parameters,
      0,
    );
    return {
      fields: result.fields.map((field) => ({
        name: field.name,
        label: field.name,
        pgTypeId: field.dataTypeId,
        type: logicalTypeByOid(field.dataTypeId),
        visible: true,
      })),
    };
  }

  @Post(":id/query/sample")
  @Permissions("reports:manter")
  async sample(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ReportQueryDto,
  ) {
    const report = await this.reports.get(id);
    return this.sql.execute(
      report.dataSource,
      dto.sqlText,
      dto.parameters,
      dto.limit ?? 20,
    );
  }
}

function requestUserId(request: Request) {
  const user = request.user as { id?: unknown; userId?: unknown } | undefined;
  return Number(user?.id ?? user?.userId);
}
