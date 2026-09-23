"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportDataSourcesModule = void 0;
const common_1 = require("@nestjs/common");
const pg_module_1 = require("../db/pg/pg.module");
const pdt_connect_data_source_adapter_1 = require("./pdt-connect-data-source.adapter");
const report_data_source_registry_1 = require("./report-data-source.registry");
const vrmaster_data_source_adapter_1 = require("./vrmaster-data-source.adapter");
let ReportDataSourcesModule = class ReportDataSourcesModule {
};
exports.ReportDataSourcesModule = ReportDataSourcesModule;
exports.ReportDataSourcesModule = ReportDataSourcesModule = __decorate([
    (0, common_1.Module)({
        imports: [pg_module_1.PgModule],
        providers: [
            vrmaster_data_source_adapter_1.VrMasterDataSourceAdapter,
            pdt_connect_data_source_adapter_1.PdtConnectDataSourceAdapter,
            report_data_source_registry_1.ReportDataSourceRegistry,
        ],
        exports: [report_data_source_registry_1.ReportDataSourceRegistry],
    })
], ReportDataSourcesModule);
//# sourceMappingURL=report-data-sources.module.js.map