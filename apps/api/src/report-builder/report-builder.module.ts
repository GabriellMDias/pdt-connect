import { Module } from "@nestjs/common";
import { ReportDataSourcesModule } from "src/report-data-sources/report-data-sources.module";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { ReportBuilderController } from "./report-builder.controller";
import { ReportBuilderService } from "./report-builder.service";
import { ReportSqlService } from "./report-sql.service";
import { ReportParametersService } from "./report-parameters.service";
import { ReportCalculationService } from "./report-calculation.service";
import { ReportExpressionService } from "./report-expression.service";
import { ReportRendererService } from "./report-renderer.service";
import { ReportExecutionEngineService } from "./report-execution-engine.service";
import { ReportPdfService } from "./report-pdf.service";
import { ReportRuntimeController } from "./report-runtime.controller";
import { ReportLaunchersService } from "./report-launchers.service";
import { ReportLaunchersController } from "./report-launchers.controller";
import { ReportLauncherAdminController } from "./report-launcher-admin.controller";

@Module({
  imports: [PrismaModule, ReportDataSourcesModule],
  controllers: [
    ReportBuilderController,
    ReportRuntimeController,
    ReportLaunchersController,
    ReportLauncherAdminController,
  ],
  providers: [
    ReportBuilderService,
    ReportSqlService,
    ReportParametersService,
    ReportCalculationService,
    ReportExpressionService,
    ReportRendererService,
    ReportExecutionEngineService,
    ReportPdfService,
    ReportLaunchersService,
  ],
  exports: [
    ReportParametersService,
    ReportBuilderService,
    ReportSqlService,
    ReportExecutionEngineService,
    ReportPdfService,
  ],
})
export class ReportBuilderModule {}
