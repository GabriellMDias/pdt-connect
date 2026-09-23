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
exports.UpdateDisplayConfigurationDto = void 0;
const client_1 = require("@prisma/client");
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const display_constants_1 = require("../display.constants");
const trim = ({ value }) => typeof value === "string" ? value.trim() : value;
const trimNullable = ({ value }) => {
    if (typeof value !== "string")
        return value;
    const normalized = value.trim();
    return normalized || null;
};
class UpdateDisplayConfigurationDto {
}
exports.UpdateDisplayConfigurationDto = UpdateDisplayConfigurationDto;
__decorate([
    (0, class_transformer_1.Transform)(trim),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    (0, swagger_1.ApiProperty)({ example: "TV Padaria" }),
    __metadata("design:type", String)
], UpdateDisplayConfigurationDto.prototype, "name", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, swagger_1.ApiPropertyOptional)({ example: 1, nullable: true }),
    __metadata("design:type", Number)
], UpdateDisplayConfigurationDto.prototype, "storeId", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => typeof value === "string" ? value.trim().toUpperCase() : value),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[A-Z]{2}$/),
    (0, class_validator_1.IsIn)(display_constants_1.BRAZIL_STATE_CODES),
    (0, swagger_1.ApiPropertyOptional)({ example: "SP", nullable: true }),
    __metadata("design:type", String)
], UpdateDisplayConfigurationDto.prototype, "locationState", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1_000_000),
    (0, class_validator_1.Max)(9_999_999),
    (0, swagger_1.ApiPropertyOptional)({ example: 3550308, nullable: true }),
    __metadata("design:type", Number)
], UpdateDisplayConfigurationDto.prototype, "locationCityCode", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimNullable),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(120),
    (0, swagger_1.ApiPropertyOptional)({ example: "São Paulo", nullable: true }),
    __metadata("design:type", String)
], UpdateDisplayConfigurationDto.prototype, "locationCityName", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, swagger_1.ApiProperty)({ example: 15, minimum: 1 }),
    __metadata("design:type", Number)
], UpdateDisplayConfigurationDto.prototype, "listTransitionSeconds", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, swagger_1.ApiProperty)({ example: 10, minimum: 1 }),
    __metadata("design:type", Number)
], UpdateDisplayConfigurationDto.prototype, "promoTransitionSeconds", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(client_1.DisplayTheme),
    (0, swagger_1.ApiProperty)({ enum: client_1.DisplayTheme, example: client_1.DisplayTheme.DEFAULT }),
    __metadata("design:type", String)
], UpdateDisplayConfigurationDto.prototype, "theme", void 0);
__decorate([
    (0, class_transformer_1.Transform)(trimNullable),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(280),
    (0, swagger_1.ApiPropertyOptional)({ nullable: true, maxLength: 280 }),
    __metadata("design:type", String)
], UpdateDisplayConfigurationDto.prototype, "footerText", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    (0, swagger_1.ApiProperty)({ example: false }),
    __metadata("design:type", Boolean)
], UpdateDisplayConfigurationDto.prototype, "verticalLayout", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    (0, swagger_1.ApiProperty)({ example: true }),
    __metadata("design:type", Boolean)
], UpdateDisplayConfigurationDto.prototype, "showLogo", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    (0, swagger_1.ApiProperty)({ example: false }),
    __metadata("design:type", Boolean)
], UpdateDisplayConfigurationDto.prototype, "promotionalOnly", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    (0, swagger_1.ApiProperty)({ example: false }),
    __metadata("design:type", Boolean)
], UpdateDisplayConfigurationDto.prototype, "showNews", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, swagger_1.ApiProperty)({ example: 1, minimum: 1 }),
    __metadata("design:type", Number)
], UpdateDisplayConfigurationDto.prototype, "expectedConfigurationRevision", void 0);
//# sourceMappingURL=update-display-configuration.dto.js.map