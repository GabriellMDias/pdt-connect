"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const serve_static_1 = require("@nestjs/serve-static");
const schedule_1 = require("@nestjs/schedule");
const path_1 = require("path");
const prisma_module_1 = require("./db/prisma/prisma.module");
const stores_module_1 = require("./config/stores/stores.module");
const expenses_module_1 = require("./adm/expenses/expenses.module");
const users_module_1 = require("./config/users/users.module");
const auth_module_1 = require("./auth/auth.module");
const cost_centers_module_1 = require("./adm/cost-centers/cost-centers.module");
const departments_module_1 = require("./adm/departments/departments.module");
const pg_module_1 = require("./db/pg/pg.module");
const dre_module_1 = require("./adm/dre/dre.module");
const permissions_module_1 = require("./config/permissions/permissions.module");
const analysis_module_1 = require("./analysis/analysis.module");
const db_scripts_module_1 = require("./config/db-scripts/db-scripts.module");
const parameters_module_1 = require("./config/parameters/parameters.module");
const snk_api_module_1 = require("./snk-api/snk-api.module");
const code_jobs_module_1 = require("./config/code-jobs/code-jobs.module");
const cost_center_comparative_module_1 = require("./adm/cost-center-comparative/cost-center-comparative.module");
const top_module_1 = require("./fiscal/top/top.module");
const consumo_module_1 = require("./adm/consumo/consumo.module");
const balanco_module_1 = require("./adm/balanco/balanco.module");
const producao_module_1 = require("./adm/producao/producao.module");
const ruptura_module_1 = require("./adm/ruptura/ruptura.module");
const troca_module_1 = require("./adm/troca/troca.module");
const notifications_module_1 = require("./notifications/notifications.module");
const venda_dia_d_module_1 = require("./adm/venda-dia-d/venda-dia-d.module");
const curva_abc_module_1 = require("./adm/curva-abc/curva-abc.module");
const venda_diaria_centro_custo_module_1 = require("./adm/venda-diaria-centro-custo/venda-diaria-centro-custo.module");
const controle_quebras_module_1 = require("./adm/controle-quebras/controle-quebras.module");
const mobile_sync_module_1 = require("./mobile-sync/mobile-sync.module");
const mobile_updates_module_1 = require("./mobile-updates/mobile-updates.module");
const email_module_1 = require("./email/email.module");
const fluxo_mensal_module_1 = require("./financeiro/fluxo-mensal/fluxo-mensal.module");
const mobile_device_module_1 = require("./mobile-device/mobile-device.module");
const display_module_1 = require("./display/display.module");
const display_media_module_1 = require("./display-media/display-media.module");
const display_product_listing_module_1 = require("./display-product-listing/display-product-listing.module");
const data_dictionary_module_1 = require("./data-dictionary/data-dictionary.module");
const report_builder_module_1 = require("./report-builder/report-builder.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                envFilePath: [
                    (0, path_1.join)(__dirname, "..", "..", "..", ".env"),
                    (0, path_1.join)(__dirname, "..", ".env"),
                    ".env",
                ],
            }),
            serve_static_1.ServeStaticModule.forRoot({
                rootPath: (0, path_1.join)(__dirname, "..", "..", "web", "dist"),
            }),
            schedule_1.ScheduleModule.forRoot(),
            prisma_module_1.PrismaModule,
            stores_module_1.StoresModule,
            expenses_module_1.ExpensesModule,
            users_module_1.UsersModule,
            auth_module_1.AuthModule,
            cost_centers_module_1.CostCentersModule,
            departments_module_1.DepartmentsModule,
            pg_module_1.PgModule,
            dre_module_1.DreModule,
            permissions_module_1.PermissionsModule,
            analysis_module_1.AnalysisModule,
            db_scripts_module_1.DbScriptsModule,
            parameters_module_1.ParametersModule,
            snk_api_module_1.SnkApiModule,
            code_jobs_module_1.CodeJobsModule,
            cost_center_comparative_module_1.CostCenterComparativeModule,
            top_module_1.TopModule,
            balanco_module_1.BalancoModule,
            consumo_module_1.ConsumoModule,
            producao_module_1.ProducaoModule,
            ruptura_module_1.RupturaModule,
            troca_module_1.TrocaModule,
            venda_dia_d_module_1.VendaDiaDModule,
            curva_abc_module_1.CurvaAbcModule,
            venda_diaria_centro_custo_module_1.VendaDiariaCentroCustoModule,
            controle_quebras_module_1.ControleQuebrasModule,
            notifications_module_1.NotificationsModule,
            email_module_1.EmailModule,
            fluxo_mensal_module_1.FinanceiroFluxoMensalModule,
            mobile_sync_module_1.MobileSyncModule,
            mobile_updates_module_1.MobileUpdatesModule,
            mobile_device_module_1.MobileDeviceModule,
            display_module_1.DisplayModule,
            display_media_module_1.DisplayMediaModule,
            display_product_listing_module_1.DisplayProductListingModule,
            data_dictionary_module_1.DataDictionaryModule,
            report_builder_module_1.ReportBuilderModule,
        ],
        controllers: [app_controller_1.AppController],
        providers: [app_service_1.AppService],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map