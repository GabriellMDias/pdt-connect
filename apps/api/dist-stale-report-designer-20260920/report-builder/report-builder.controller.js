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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportBuilderController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const client_1 = require("@prisma/client");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const report_builder_dto_1 = require("./dto/report-builder.dto");
const report_builder_service_1 = require("./report-builder.service");
const report_sql_service_1 = require("./report-sql.service");
let ReportBuilderController = class ReportBuilderController {
    constructor(reports, sql) {
        this.reports = reports;
        this.sql = sql;
    }
    list() {
        return this.reports.list();
    }
    create(dto) {
        return this.reports.create(dto);
    }
    get(id) {
        return this.reports.get(id);
    }
    draft(id) {
        return this.reports.draft(id);
    }
    save(id, dto) {
        return this.reports.saveDraft(id, dto);
    }
    publish(id) {
        return this.reports.publish(id);
    }
    async validateQuery(id, dto) {
        await this.reports.get(id);
        return this.sql.validate(dto.sqlText);
    }
    async fields(id, dto) {
        const report = await this.reports.get(id);
        const result = await this.sql.execute(report.dataSource, dto.sqlText, dto.parameters, 0);
        return {
            fields: result.fields.map((field) => ({
                name: field.name,
                label: field.name,
                pgTypeId: field.dataTypeId,
                type: logicalTypeByOid(field.dataTypeId),
                visible: true,
            })),
        };
    }
    async sample(id, dto) {
        const report = await this.reports.get(id);
        return this.sql.execute(report.dataSource, dto.sqlText, dto.parameters, dto.limit ?? 20);
    }
};
exports.ReportBuilderController = ReportBuilderController;
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.PermissionsAny)("reports:consultar", "reports:manter"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [report_builder_dto_1.CreateReportDto]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(":id"),
    (0, permissions_decorator_1.PermissionsAny)("reports:consultar", "reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "get", null);
__decorate([
    (0, common_1.Get)(":id/draft"),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "draft", null);
__decorate([
    (0, common_1.Patch)(":id/draft"),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, report_builder_dto_1.SaveDraftDto]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "save", null);
__decorate([
    (0, common_1.Post)(":id/publish"),
    (0, permissions_decorator_1.Permissions)("reports:publicar"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "publish", null);
__decorate([
    (0, common_1.Post)(":id/query/validate"),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, report_builder_dto_1.ReportQueryDto]),
    __metadata("design:returntype", Promise)
], ReportBuilderController.prototype, "validateQuery", null);
__decorate([
    (0, common_1.Post)(":id/query/fields"),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, report_builder_dto_1.ReportQueryDto]),
    __metadata("design:returntype", Promise)
], ReportBuilderController.prototype, "fields", null);
__decorate([
    (0, common_1.Post)(":id/query/sample"),
    (0, permissions_decorator_1.Permissions)("reports:manter"),
    __param(0, (0, common_1.Param)("id", common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, report_builder_dto_1.ReportQueryDto]),
    __metadata("design:returntype", Promise)
], ReportBuilderController.prototype, "sample", null);
exports.ReportBuilderController = ReportBuilderController = __decorate([
    (0, swagger_1.ApiTags)("reports"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.Controller)("reports"),
    __metadata("design:paramtypes", [report_builder_service_1.ReportBuilderService,
        report_sql_service_1.ReportSqlService])
], ReportBuilderController);
function logicalTypeByOid(oid) {
    if ([20, 21, 23, 26].includes(oid))
        return client_1.DataDictionaryLogicalType.INTEGER;
    if ([700, 701, 1700].includes(oid))
        return client_1.DataDictionaryLogicalType.DECIMAL;
    if (oid === 16)
        return client_1.DataDictionaryLogicalType.BOOLEAN;
    if (oid === 1082)
        return client_1.DataDictionaryLogicalType.DATE;
    if ([1114, 1184].includes(oid))
        return client_1.DataDictionaryLogicalType.DATETIME;
    if (oid === 1083)
        return client_1.DataDictionaryLogicalType.TIME;
    if (oid === 2950)
        return client_1.DataDictionaryLogicalType.UUID;
    if ([114, 3802].includes(oid))
        return client_1.DataDictionaryLogicalType.JSON;
    if ([25, 1042, 1043].includes(oid))
        return client_1.DataDictionaryLogicalType.TEXT;
    return "UNKNOWN";
}
//# sourceMappingURL=report-builder.controller.js.map