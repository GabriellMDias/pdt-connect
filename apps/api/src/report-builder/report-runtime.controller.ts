import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ReportOutputType } from "@prisma/client";
import type { Request, Response } from "express";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { ExecuteReportDto } from "./dto/report-builder.dto";
import { ReportExecutionEngineService } from "./report-execution-engine.service";
import { ReportPdfService } from "./report-pdf.service";

@ApiTags("report-runtime")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("report-runtime")
export class ReportRuntimeController {
  constructor(
    private readonly engine: ReportExecutionEngineService,
    private readonly pdf: ReportPdfService,
  ) {}

  @Get("launchers/:launcherId")
  launcherDefinition(
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Req() request: Request,
  ) {
    return this.engine.launcherDefinition(launcherId, userId(request));
  }

  @Get("launchers/:launcherId/parameters/:parameterName/options")
  launcherOptions(
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Param("parameterName") parameterName: string,
    @Query("search") search: string | undefined,
    @Req() request: Request,
  ) {
    return this.engine.launcherParameterOptions(
      launcherId,
      parameterName,
      userId(request),
      search,
    );
  }

  @Post("launchers/:launcherId/preview")
  launcherPreview(
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Body() dto: ExecuteReportDto,
    @Req() request: Request,
  ) {
    return this.engine.execute({
      launcherId,
      versionMode: "PUBLISHED",
      outputType: ReportOutputType.LAUNCHER,
      parameters: dto.parameters,
      userId: userId(request),
      access: "runtime",
    });
  }

  @Post("launchers/:launcherId/pdf")
  async launcherPdf(
    @Param("launcherId", ParseUUIDPipe) launcherId: string,
    @Body() dto: ExecuteReportDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.pdf.execute({
      launcherId,
      versionMode: "PUBLISHED",
      parameters: dto.parameters,
      userId: userId(request),
      access: "runtime",
    });
    setPdfHeaders(response, result.fileName, result.executionId);
    return new StreamableFile(result.buffer);
  }
}

function setPdfHeaders(
  response: Response,
  fileName: string,
  executionId: string,
) {
  response.setHeader("Content-Type", "application/pdf");
  response.setHeader(
    "Content-Disposition",
    `attachment; filename="${fileName}"`,
  );
  response.setHeader("X-Report-Execution-Id", executionId);
}

function userId(request: Request) {
  const user = request.user as { id?: unknown; userId?: unknown } | undefined;
  return Number(user?.id ?? user?.userId);
}
