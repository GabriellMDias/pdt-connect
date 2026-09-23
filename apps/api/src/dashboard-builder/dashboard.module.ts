import { Module } from "@nestjs/common";
import { PrismaModule } from "src/db/prisma/prisma.module";
import { ReportBuilderModule } from "src/report-builder/report-builder.module";
import {
  DashboardController,
  DashboardRuntimeController,
} from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";

@Module({
  imports: [PrismaModule, ReportBuilderModule],
  controllers: [DashboardController, DashboardRuntimeController],
  providers: [DashboardService],
})
export class DashboardModule {}
