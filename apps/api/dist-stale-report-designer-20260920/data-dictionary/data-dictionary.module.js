"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataDictionaryModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../db/prisma/prisma.module");
const report_data_sources_module_1 = require("../report-data-sources/report-data-sources.module");
const data_dictionary_controller_1 = require("./data-dictionary.controller");
const data_dictionary_introspection_service_1 = require("./data-dictionary-introspection.service");
const data_dictionary_service_1 = require("./data-dictionary.service");
let DataDictionaryModule = class DataDictionaryModule {
};
exports.DataDictionaryModule = DataDictionaryModule;
exports.DataDictionaryModule = DataDictionaryModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, report_data_sources_module_1.ReportDataSourcesModule],
        controllers: [data_dictionary_controller_1.DataDictionaryController],
        providers: [data_dictionary_service_1.DataDictionaryService, data_dictionary_introspection_service_1.DataDictionaryIntrospectionService],
        exports: [data_dictionary_service_1.DataDictionaryService],
    })
], DataDictionaryModule);
//# sourceMappingURL=data-dictionary.module.js.map