import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { CodeJobsService } from './code-jobs.service';
import { CodeJobsController } from './code-jobs.controller';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { PgService } from 'src/db/pg/pg.service';
import { SnkApiModule } from 'src/snk-api/snk-api.module';
import { ParametersModule } from 'src/config/parameters/parameters.module';
import { StoresModule } from 'src/config/stores/stores.module';
import { CostCentersModule } from 'src/adm/cost-centers/cost-centers.module';
import { DepartmentsModule } from 'src/adm/departments/departments.module';
import { DreModule } from 'src/adm/dre/dre.module';
import { CostCenterApportionmentPreviewService } from './cost-center-apportionment-preview.service';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { ReportBuilderModule } from 'src/report-builder/report-builder.module';
import { EmailModule } from 'src/email/email.module';
import { ReportEmailExecutionService } from './report-email-execution.service';
import { ReportEmailSchedulesService } from './report-email-schedules.service';
import { ReportEmailSchedulesController } from './report-email-schedules.controller';
import { FullBackupModule } from '../../backup/full-backup.module';

@Module({
  imports: [ScheduleModule.forRoot(), SnkApiModule, ParametersModule, StoresModule, CostCentersModule, DepartmentsModule, DreModule, NotificationsModule, ReportBuilderModule, EmailModule, FullBackupModule],
  providers: [CodeJobsService, CostCenterApportionmentPreviewService, ReportEmailExecutionService, ReportEmailSchedulesService, PrismaService, PgService],
  controllers: [CodeJobsController, ReportEmailSchedulesController],
  exports: [CodeJobsService],
})
export class CodeJobsModule {}
