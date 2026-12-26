import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { ServeStaticModule } from "@nestjs/serve-static";
import { ScheduleModule } from "@nestjs/schedule";
import { join } from "path";
import { PrismaModule } from "./db/prisma/prisma.module";
import { StoresModule } from "./config/stores/stores.module";
import { ExpensesModule } from "./adm/expenses/expenses.module";
import { UsersModule } from "./config/users/users.module";
import { AuthModule } from "./auth/auth.module";
import { CostCentersModule } from "./adm/cost-centers/cost-centers.module";
import { DepartmentsModule } from "./adm/departments/departments.module";
import { PgModule } from "./db/pg/pg.module";
import { DreModule } from "./adm/dre/dre.module";
import { PermissionsModule } from "./config/permissions/permissions.module";
import { AnalysisModule } from "./analysis/analysis.module";
import { DbScriptsModule } from "./config/db-scripts/db-scripts.module";
import { ParametersModule } from "./config/parameters/parameters.module";
import { SnkApiModule } from "./snk-api/snk-api.module";
import { CodeJobsModule } from "./config/code-jobs/code-jobs.module";
import { CostCenterComparativeModule } from "./adm/cost-center-comparative/cost-center-comparative.module";
import { TopModule } from "./fiscal/top/top.module";
import { ConsumoModule } from "./adm/consumo/consumo.module";
import { BalancoModule } from "./adm/balanco/balanco.module";
import { ProducaoModule } from "./adm/producao/producao.module";
import { RupturaModule } from "./adm/ruptura/ruptura.module";
import { TrocaModule } from "./adm/troca/troca.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { VendaDiaDModule } from "./adm/venda-dia-d/venda-dia-d.module";
import { CurvaAbcModule } from "./adm/curva-abc/curva-abc.module";
import { OkrCompradoresModule } from "./adm/okr-compradores/okr-compradores.module";
import { VendaDiariaCentroCustoModule } from "./adm/venda-diaria-centro-custo/venda-diaria-centro-custo.module";
import { ControleQuebrasModule } from "./adm/controle-quebras/controle-quebras.module";
import { MobileSyncModule } from "./mobile-sync/mobile-sync.module";
import { MobileUpdatesModule } from "./mobile-updates/mobile-updates.module";
import { EmailModule } from "./email/email.module";
import { FinanceiroFluxoMensalModule } from "./financeiro/fluxo-mensal/fluxo-mensal.module";
import { FluxoRealModule } from "./financeiro/fluxo-real/fluxo-real.module";
import { MobileDeviceModule } from "./mobile-device/mobile-device.module";
import { DisplayModule } from "./display/display.module";
import { DisplayMediaModule } from "./display-media/display-media.module";
import { DisplayProductListingModule } from "./display-product-listing/display-product-listing.module";
import { DataDictionaryModule } from "./data-dictionary/data-dictionary.module";
import { ReportBuilderModule } from "./report-builder/report-builder.module";
import { DashboardModule } from "./dashboard-builder/dashboard.module";
import { LauncherMenuModule } from "./launcher-menu/launcher-menu.module";
import { IaMnsModule } from "./ia-mns/ia-mns.module";
import { BackupCoordinationModule } from "./backup/backup-coordination.module";
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        join(__dirname, "..", "..", "..", ".env"),
        join(__dirname, "..", ".env"),
        ".env",
      ],
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, "..", "..", "web", "dist"),
    }),
    ScheduleModule.forRoot(),
    BackupCoordinationModule,
    StorageModule,
    PrismaModule,
    StoresModule,
    ExpensesModule,
    UsersModule,
    AuthModule,
    CostCentersModule,
    DepartmentsModule,
    PgModule,
    DreModule,
    PermissionsModule,
    AnalysisModule,
    DbScriptsModule,
    ParametersModule,
    SnkApiModule,
    CodeJobsModule,
    CostCenterComparativeModule,
    TopModule,
    BalancoModule,
    ConsumoModule,
    ProducaoModule,
    RupturaModule,
    TrocaModule,
    VendaDiaDModule,
    CurvaAbcModule,
    OkrCompradoresModule,
    VendaDiariaCentroCustoModule,
    ControleQuebrasModule,
    NotificationsModule,
    EmailModule,
    FinanceiroFluxoMensalModule,
    FluxoRealModule,
    MobileSyncModule,
    MobileUpdatesModule,
    MobileDeviceModule,
    DisplayModule,
    DisplayMediaModule,
    DisplayProductListingModule,
    DataDictionaryModule,
    ReportBuilderModule,
    DashboardModule,
    LauncherMenuModule,
    IaMnsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
