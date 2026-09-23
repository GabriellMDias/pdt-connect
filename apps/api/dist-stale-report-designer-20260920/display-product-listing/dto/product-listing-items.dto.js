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
exports.UpdateProductListingHighlightDto = exports.ProductListingItemsBatchDto = void 0;
const swagger_1 = require("@nestjs/swagger");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
function parseProductIds(value) {
    return Array.isArray(value) ? value.map((item) => Number(item)) : value;
}
class ProductListingItemsBatchDto {
}
exports.ProductListingItemsBatchDto = ProductListingItemsBatchDto;
__decorate([
    (0, swagger_1.ApiProperty)({ type: [Number], maxItems: 1000 }),
    (0, class_transformer_1.Transform)(({ value }) => parseProductIds(value)),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(1000),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    (0, class_validator_1.Max)(2_147_483_647, { each: true }),
    __metadata("design:type", Array)
], ProductListingItemsBatchDto.prototype, "productIds", void 0);
class UpdateProductListingHighlightDto {
}
exports.UpdateProductListingHighlightDto = UpdateProductListingHighlightDto;
__decorate([
    (0, swagger_1.ApiProperty)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateProductListingHighlightDto.prototype, "highlight", void 0);
//# sourceMappingURL=product-listing-items.dto.js.map