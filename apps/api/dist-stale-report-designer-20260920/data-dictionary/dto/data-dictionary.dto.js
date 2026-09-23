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
exports.UpdateDataDictionaryRelationDto = exports.CreateDataDictionaryRelationDto = exports.ListDataDictionaryRelationsDto = exports.UpdateDataDictionaryFieldDto = exports.UpdateDataDictionaryEntityDto = exports.ListDataDictionaryEntitiesDto = exports.ImportDataDictionaryEntityDto = exports.ImportFieldOverrideDto = exports.IntrospectionPreviewDto = exports.ObjectsQueryDto = exports.SourceQueryDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_$]*$/;
class SourceQueryDto {
}
exports.SourceQueryDto = SourceQueryDto;
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DataDictionarySource),
    __metadata("design:type", String)
], SourceQueryDto.prototype, "source", void 0);
class ObjectsQueryDto extends SourceQueryDto {
}
exports.ObjectsQueryDto = ObjectsQueryDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(IDENTIFIER_PATTERN),
    __metadata("design:type", String)
], ObjectsQueryDto.prototype, "schemaName", void 0);
class IntrospectionPreviewDto extends ObjectsQueryDto {
}
exports.IntrospectionPreviewDto = IntrospectionPreviewDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(IDENTIFIER_PATTERN),
    __metadata("design:type", String)
], IntrospectionPreviewDto.prototype, "objectName", void 0);
class ImportFieldOverrideDto {
}
exports.ImportFieldOverrideDto = ImportFieldOverrideDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(IDENTIFIER_PATTERN),
    __metadata("design:type", String)
], ImportFieldOverrideDto.prototype, "columnName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], ImportFieldOverrideDto.prototype, "label", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    __metadata("design:type", String)
], ImportFieldOverrideDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.DataDictionaryLogicalType),
    __metadata("design:type", String)
], ImportFieldOverrideDto.prototype, "logicalType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ImportFieldOverrideDto.prototype, "visible", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ImportFieldOverrideDto.prototype, "searchable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ImportFieldOverrideDto.prototype, "filterable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ImportFieldOverrideDto.prototype, "sortable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], ImportFieldOverrideDto.prototype, "defaultFormat", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ImportFieldOverrideDto.prototype, "displayOrder", void 0);
class ImportDataDictionaryEntityDto extends IntrospectionPreviewDto {
}
exports.ImportDataDictionaryEntityDto = ImportDataDictionaryEntityDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], ImportDataDictionaryEntityDto.prototype, "label", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], ImportDataDictionaryEntityDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ImportDataDictionaryEntityDto.prototype, "active", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ImportFieldOverrideDto),
    __metadata("design:type", Array)
], ImportDataDictionaryEntityDto.prototype, "fields", void 0);
class ListDataDictionaryEntitiesDto {
}
exports.ListDataDictionaryEntitiesDto = ListDataDictionaryEntitiesDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.DataDictionarySource),
    __metadata("design:type", String)
], ListDataDictionaryEntitiesDto.prototype, "source", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], ListDataDictionaryEntitiesDto.prototype, "search", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => {
        if (value === undefined || value === '')
            return undefined;
        if (value === true || value === 'true')
            return true;
        if (value === false || value === 'false')
            return false;
        return value;
    }),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ListDataDictionaryEntitiesDto.prototype, "active", void 0);
class UpdateDataDictionaryEntityDto {
}
exports.UpdateDataDictionaryEntityDto = UpdateDataDictionaryEntityDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], UpdateDataDictionaryEntityDto.prototype, "label", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], UpdateDataDictionaryEntityDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryEntityDto.prototype, "active", void 0);
class UpdateDataDictionaryFieldDto {
}
exports.UpdateDataDictionaryFieldDto = UpdateDataDictionaryFieldDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], UpdateDataDictionaryFieldDto.prototype, "label", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    __metadata("design:type", String)
], UpdateDataDictionaryFieldDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.DataDictionaryLogicalType),
    __metadata("design:type", String)
], UpdateDataDictionaryFieldDto.prototype, "logicalType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryFieldDto.prototype, "visible", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryFieldDto.prototype, "searchable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryFieldDto.prototype, "filterable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryFieldDto.prototype, "sortable", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], UpdateDataDictionaryFieldDto.prototype, "defaultFormat", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateDataDictionaryFieldDto.prototype, "displayOrder", void 0);
class ListDataDictionaryRelationsDto {
}
exports.ListDataDictionaryRelationsDto = ListDataDictionaryRelationsDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ListDataDictionaryRelationsDto.prototype, "entityId", void 0);
class CreateDataDictionaryRelationDto {
}
exports.CreateDataDictionaryRelationDto = CreateDataDictionaryRelationDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], CreateDataDictionaryRelationDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDataDictionaryRelationDto.prototype, "sourceEntityId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDataDictionaryRelationDto.prototype, "sourceFieldId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDataDictionaryRelationDto.prototype, "targetEntityId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDataDictionaryRelationDto.prototype, "targetFieldId", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DataDictionaryRelationType),
    __metadata("design:type", String)
], CreateDataDictionaryRelationDto.prototype, "relationType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateDataDictionaryRelationDto.prototype, "active", void 0);
class UpdateDataDictionaryRelationDto {
}
exports.UpdateDataDictionaryRelationDto = UpdateDataDictionaryRelationDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], UpdateDataDictionaryRelationDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateDataDictionaryRelationDto.prototype, "sourceEntityId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateDataDictionaryRelationDto.prototype, "sourceFieldId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateDataDictionaryRelationDto.prototype, "targetEntityId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], UpdateDataDictionaryRelationDto.prototype, "targetFieldId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(client_1.DataDictionaryRelationType),
    __metadata("design:type", String)
], UpdateDataDictionaryRelationDto.prototype, "relationType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateDataDictionaryRelationDto.prototype, "active", void 0);
//# sourceMappingURL=data-dictionary.dto.js.map