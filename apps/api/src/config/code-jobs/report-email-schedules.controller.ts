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
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import { CodeJobsService } from "./code-jobs.service";
import {
  CreateReportEmailScheduleDto,
  PreviewReportEmailDto,
  UpdateReportEmailScheduleDto,
} from "./dto/report-email-schedule.dto";
import { ReportEmailSchedulesService } from "./report-email-schedules.service";

@ApiTags("report-email-schedules")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller("report-email-schedules")
export class ReportEmailSchedulesController {
  constructor(
    private readonly schedules: ReportEmailSchedulesService,
    private readonly codeJobs: CodeJobsService,
  ) {}

  @Get()
  @Permissions("codeJobs:consultar")
  list(@Req() request: Request) {
    return this.schedules.list(userId(request));
  }

  @Get("metadata/reports")
  @Permissions("codeJobs:editar", "reports:consultar")
  reports(@Req() request: Request) {
    return this.schedules.publishedReports(userId(request));
  }

  @Get("metadata/recipients")
  @Permissions("codeJobs:editar")
  recipients() {
    return this.schedules.recipients();
  }

  @Get("metadata/reports/:reportId")
  @Permissions("codeJobs:editar", "reports:consultar")
  definition(
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Req() request: Request,
  ) {
    return this.schedules.reportDefinition(reportId, userId(request));
  }

  @Get("metadata/reports/:reportId/parameters/:parameterName/options")
  @Permissions("codeJobs:editar", "reports:consultar")
  options(
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Param("parameterName") parameterName: string,
    @Query("search") search: string | undefined,
    @Req() request: Request,
  ) {
    return this.schedules.parameterOptions(
      reportId,
      parameterName,
      userId(request),
      search,
    );
  }

  @Post("preview-email")
  @Permissions("codeJobs:editar", "reports:consultar")
  preview(@Body() dto: PreviewReportEmailDto, @Req() request: Request) {
    return this.schedules.preview(dto, userId(request));
  }

  @Get(":id")
  @Permissions("codeJobs:consultar")
  get(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request) {
    return this.schedules.getAuthorized(id, userId(request));
  }

  @Post()
  @Permissions("codeJobs:editar", "reports:consultar")
  create(@Body() dto: CreateReportEmailScheduleDto, @Req() request: Request) {
    return this.schedules.create(dto, userId(request));
  }

  @Patch(":id")
  @Permissions("codeJobs:editar", "reports:consultar")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportEmailScheduleDto,
    @Req() request: Request,
  ) {
    return this.schedules.update(id, dto, userId(request));
  }

  @Delete(":id")
  @Permissions("codeJobs:editar", "reports:consultar")
  remove(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request) {
    return this.schedules.remove(id, userId(request));
  }

  @Post(":id/run-now")
  @Permissions("codeJobs:executar", "reports:consultar")
  async runNow(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: Request,
  ) {
    const schedule = await this.schedules.getAuthorized(id, userId(request));
    return this.codeJobs.runNow(schedule.codeJobId, "report email manual");
  }

  @Get(":id/deliveries")
  @Permissions("codeJobs:consultar")
  deliveries(@Param("id", ParseUUIDPipe) id: string, @Req() request: Request) {
    return this.schedules.deliveries(id, userId(request));
  }
}

function userId(request: Request) {
  const user = request.user as { id?: unknown; userId?: unknown } | undefined;
  return Number(user?.id ?? user?.userId);
}
