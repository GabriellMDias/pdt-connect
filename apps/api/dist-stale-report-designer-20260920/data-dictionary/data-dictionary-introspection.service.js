"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DataDictionaryIntrospectionService = void 0;
const common_1 = require("@nestjs/common");
const report_data_source_registry_1 = require("../report-data-sources/report-data-source.registry");
const postgres_introspection_utils_1 = require("../report-data-sources/postgres-introspection.utils");
let DataDictionaryIntrospectionService = class DataDictionaryIntrospectionService {
    constructor(sources) {
        this.sources = sources;
    }
    listSchemas(source) {
        return this.sources.get(source).listSchemas();
    }
    listObjects(source, schemaName) {
        return this.sources.get(source).listObjects(schemaName);
    }
    async preview(source, schemaName, objectName) {
        const result = await this.sources
            .get(source)
            .introspectObject(schemaName, objectName);
        return {
            ...result,
            suggestedLabel: (0, postgres_introspection_utils_1.humanizeDatabaseIdentifier)(result.objectName),
            fields: result.fields.map((field) => ({
                ...field,
                suggestedLabel: (0, postgres_introspection_utils_1.humanizeDatabaseIdentifier)(field.columnName),
            })),
        };
    }
};
exports.DataDictionaryIntrospectionService = DataDictionaryIntrospectionService;
exports.DataDictionaryIntrospectionService = DataDictionaryIntrospectionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [report_data_source_registry_1.ReportDataSourceRegistry])
], DataDictionaryIntrospectionService);
//# sourceMappingURL=data-dictionary-introspection.service.js.map