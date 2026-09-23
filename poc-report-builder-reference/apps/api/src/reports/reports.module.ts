import { Module } from "@nestjs/common";
import { DatabaseConnectionsModule } from "../database-connections/database-connections.module";
import { ReportSqlController } from "./report-sql.controller";
import { ReportSqlService } from "./report-sql.service";
import { ReportParameterOptionsService } from "./report-parameter-options.service";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

@Module({
  imports: [DatabaseConnectionsModule],
  controllers: [ReportsController, ReportSqlController],
  providers: [ReportsService, ReportSqlService, ReportParameterOptionsService],
  exports: [ReportsService]
})
export class ReportsModule {}
