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
exports.GetProductListingQueryDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
function parseBoolean(value) {
    if (value === true || value === "true" || value === "1")
        return true;
    if (value === false || value === "false" || value === "0")
        return false;
    return value;
}
class GetProductListingQueryDto {
    constructor() {
        this.includeProducts = true;
    }
}
exports.GetProductListingQueryDto = GetProductListingQueryDto;
__decorate([
    (0, swagger_1.ApiPropertyOptional)({
        default: true,
        description: "Defina como false para obter somente o resumo sem carregar produtos do VRMaster",
    }),
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => parseBoolean(value)),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], GetProductListingQueryDto.prototype, "includeProducts", void 0);
//# sourceMappingURL=get-product-listing.query.dto.js.map