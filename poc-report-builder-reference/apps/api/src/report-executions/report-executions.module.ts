import { Module } from "@nestjs/common";
import { DatabaseConnectionsModule } from "../database-connections/database-connections.module";
import { ReportsModule } from "../reports/reports.module";
import { ReportExecutionsController } from "./report-executions.controller";
import { ReportExecutionsService } from "./report-executions.service";
import { ReportRendererService } from "./report-renderer.service";

@Module({
  imports: [ReportsModule, DatabaseConnectionsModule],
  controllers: [ReportExecutionsController],
  providers: [ReportExecutionsService, ReportRendererService],
  exports: [ReportExecutionsService]
})
export class ReportExecutionsModule {}
