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
exports.DataDictionaryController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const data_dictionary_introspection_service_1 = require("./data-dictionary-introspection.service");
const data_dictionary_service_1 = require("./data-dictionary.service");
const data_dictionary_dto_1 = require("./dto/data-dictionary.dto");
let DataDictionaryController = class DataDictionaryController {
    constructor(service, introspection) {
        this.service = service;
        this.introspection = introspection;
    }
    listSchemas(query) {
        return this.introspection.listSchemas(query.source);
    }
    listObjects(query) {
        return this.introspection.listObjects(query.source, query.schemaName);
    }
    preview(dto) {
        return this.introspection.preview(dto.source, dto.schemaName, dto.objectName);
    }
    listEntities(query) {
        return this.service.listEntities(query);
    }
    importEntity(dto) {
        return this.service.importEntity(dto);
    }
    getEntity(id) {
        return this.service.getEntity(id);
    }
    updateEntity(id, dto) {
        return this.service.updateEntity(id, dto);
    }
    updateField(id, dto) {
        return this.service.updateField(id, dto);
    }
    listRelations(query) {
        return this.service.listRelations(query);
    }
    createRelation(dto) {
        return this.service.createRelation(dto);
    }
    updateRelation(id, dto) {
        return this.service.updateRelation(id, dto);
    }
};
exports.DataDictionaryController = DataDictionaryController;
__decorate([
    (0, common_1.Get)('introspection/schemas'),
    (0, permissions_decorator_1.PermissionsAny)('data-dictionary:consultar', 'data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Listar schemas permitidos de uma fonte' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.SourceQueryDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "listSchemas", null);
__decorate([
    (0, common_1.Get)('introspection/objects'),
    (0, permissions_decorator_1.PermissionsAny)('data-dictionary:consultar', 'data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Listar tabelas e views permitidas de um schema' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.ObjectsQueryDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "listObjects", null);
__decorate([
    (0, common_1.Post)('introspection/preview'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Visualizar metadados detectados sem persisti-los' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.IntrospectionPreviewDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "preview", null);
__decorate([
    (0, common_1.Get)('entities'),
    (0, permissions_decorator_1.PermissionsAny)('data-dictionary:consultar', 'data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Listar entidades do Dicionário de Dados' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.ListDataDictionaryEntitiesDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "listEntities", null);
__decorate([
    (0, common_1.Post)('entities/import'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Confirmar importação de uma tabela ou view' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.ImportDataDictionaryEntityDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "importEntity", null);
__decorate([
    (0, common_1.Get)('entities/:id'),
    (0, permissions_decorator_1.PermissionsAny)('data-dictionary:consultar', 'data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Consultar entidade, campos e relações' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "getEntity", null);
__decorate([
    (0, common_1.Patch)('entities/:id'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Editar metadados de uma entidade' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, data_dictionary_dto_1.UpdateDataDictionaryEntityDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "updateEntity", null);
__decorate([
    (0, common_1.Patch)('fields/:id'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Editar metadados de um campo' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, data_dictionary_dto_1.UpdateDataDictionaryFieldDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "updateField", null);
__decorate([
    (0, common_1.Get)('relations'),
    (0, permissions_decorator_1.PermissionsAny)('data-dictionary:consultar', 'data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Listar relações do Dicionário de Dados' }),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.ListDataDictionaryRelationsDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "listRelations", null);
__decorate([
    (0, common_1.Post)('relations'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Criar uma relação entre entidades e campos' }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [data_dictionary_dto_1.CreateDataDictionaryRelationDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "createRelation", null);
__decorate([
    (0, common_1.Patch)('relations/:id'),
    (0, permissions_decorator_1.Permissions)('data-dictionary:manter'),
    (0, swagger_1.ApiOperation)({ summary: 'Editar ou ativar/desativar uma relação' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, data_dictionary_dto_1.UpdateDataDictionaryRelationDto]),
    __metadata("design:returntype", void 0)
], DataDictionaryController.prototype, "updateRelation", null);
exports.DataDictionaryController = DataDictionaryController = __decorate([
    (0, swagger_1.ApiTags)('data-dictionary'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.Controller)('data-dictionary'),
    __metadata("design:paramtypes", [data_dictionary_service_1.DataDictionaryService,
        data_dictionary_introspection_service_1.DataDictionaryIntrospectionService])
], DataDictionaryController);
//# sourceMappingURL=data-dictionary.controller.js.map