"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportBuilderModule = void 0;
const common_1 = require("@nestjs/common");
const report_data_sources_module_1 = require("../report-data-sources/report-data-sources.module");
const prisma_module_1 = require("../db/prisma/prisma.module");
const report_builder_controller_1 = require("./report-builder.controller");
const report_builder_service_1 = require("./report-builder.service");
const report_sql_service_1 = require("./report-sql.service");
let ReportBuilderModule = class ReportBuilderModule {
};
exports.ReportBuilderModule = ReportBuilderModule;
exports.ReportBuilderModule = ReportBuilderModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, report_data_sources_module_1.ReportDataSourcesModule],
        controllers: [report_builder_controller_1.ReportBuilderController],
        providers: [report_builder_service_1.ReportBuilderService, report_sql_service_1.ReportSqlService],
        exports: [report_builder_service_1.ReportBuilderService, report_sql_service_1.ReportSqlService],
    })
], ReportBuilderModule);
//# sourceMappingURL=report-builder.module.js.map