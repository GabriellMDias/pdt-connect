import { Module } from "@nestjs/common";
import { DatabaseConnectionsModule } from "../database-connections/database-connections.module";
import { ReportsModule } from "../reports/reports.module";
import { ReportDesignerController } from "./report-designer.controller";
import { ReportDesignerService } from "./report-designer.service";

@Module({
  imports: [ReportsModule, DatabaseConnectionsModule],
  controllers: [ReportDesignerController],
  providers: [ReportDesignerService]
})
export class ReportDesignerModule {}
