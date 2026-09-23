import { Module } from "@nestjs/common";
import { ReportExecutionsModule } from "../report-executions/report-executions.module";
import { ReportsModule } from "../reports/reports.module";
import { PdfExportController } from "./pdf-export.controller";
import { PdfExportService } from "./pdf-export.service";

@Module({
  imports: [ReportsModule, ReportExecutionsModule],
  controllers: [PdfExportController],
  providers: [PdfExportService]
})
export class PdfExportModule {}
