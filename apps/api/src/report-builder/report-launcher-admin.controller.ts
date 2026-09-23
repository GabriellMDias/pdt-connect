import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Permissions } from "src/auth/decorators/permissions.decorator";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { PermissionsGuard } from "src/auth/guards/permissions.guard";
import {
  CreateReportLauncherDto,
  UpdateReportLauncherDto,
} from "./dto/report-launcher.dto";
import { ReportLaunchersService } from "./report-launchers.service";

@ApiTags("report-launchers")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Permissions("reports:manter")
@Controller("reports/:reportId/launchers")
export class ReportLauncherAdminController {
  constructor(private readonly launchers: ReportLaunchersService) {}

  @Get()
  list(@Param("reportId", ParseUUIDPipe) reportId: string) {
    return this.launchers.listByReport(reportId);
  }

  @Post()
  create(
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Body() dto: CreateReportLauncherDto,
  ) {
    return this.launchers.create(reportId, dto);
  }

  @Patch(":launcherId")
  update(
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Body() dto: UpdateReportLauncherDto,
  ) {
    return this.launchers.update(reportId, launcherId, dto);
  }

  @Delete(":launcherId")
  remove(
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
  ) {
    return this.launchers.remove(reportId, launcherId);
  }
}
