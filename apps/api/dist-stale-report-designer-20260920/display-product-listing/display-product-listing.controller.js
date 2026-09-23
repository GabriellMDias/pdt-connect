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
exports.DisplayProductListingController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const create_product_listing_dto_1 = require("./dto/create-product-listing.dto");
const get_product_listing_query_dto_1 = require("./dto/get-product-listing.query.dto");
const merchandising_query_dto_1 = require("./dto/merchandising.query.dto");
const list_product_listings_query_dto_1 = require("./dto/list-product-listings.query.dto");
const product_listing_items_dto_1 = require("./dto/product-listing-items.dto");
const product_filter_dto_1 = require("./dto/product-filter.dto");
const search_products_query_dto_1 = require("./dto/search-products.query.dto");
const update_product_listing_dto_1 = require("./dto/update-product-listing.dto");
const display_product_listing_service_1 = require("./display-product-listing.service");
const display_product_image_service_1 = require("./display-product-image.service");
let DisplayProductListingController = class DisplayProductListingController {
    constructor(service, productImages) {
        this.service = service;
        this.productImages = productImages;
    }
    searchProducts(query) {
        return this.service.searchProducts(query);
    }
    listMerchandising(query) {
        return this.service.listMerchandising(query);
    }
    list(query) {
        return this.service.list(query);
    }
    create(dto) {
        return this.service.create(dto);
    }
    get(listingId, query) {
        return this.service.get(listingId, query.includeProducts);
    }
    async getProductImage(listingId, productId, request, response) {
        const image = await this.productImages.getProductImage(listingId, productId);
        if (request.headers["if-none-match"] === image.etag) {
            response.status(304).end();
            return;
        }
        await new Promise((resolve, reject) => {
            response.sendFile(image.absolutePath, {
                headers: {
                    "Content-Type": image.mimeType,
                    "Content-Length": image.sizeBytes.toString(),
                    "Cache-Control": `private, max-age=${image.clientCacheSeconds}`,
                    ETag: image.etag,
                },
            }, (error) => {
                if (error)
                    reject(error);
                else
                    resolve();
            });
        });
    }
    update(listingId, dto) {
        return this.service.update(listingId, dto);
    }
    remove(listingId) {
        return this.service.remove(listingId);
    }
    addProducts(listingId, dto) {
        return this.service.addProducts(listingId, dto);
    }
    removeProducts(listingId, dto) {
        return this.service.removeProducts(listingId, dto);
    }
    selectFiltered(listingId, filters) {
        return this.service.selectFiltered(listingId, filters);
    }
    updateHighlight(listingId, productId, dto) {
        return this.service.updateHighlight(listingId, productId, dto);
    }
};
exports.DisplayProductListingController = DisplayProductListingController;
__decorate([
    (0, common_1.Get)("products/search"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:consultar", "displays:consultar"),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [search_products_query_dto_1.SearchDisplayProductsQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "searchProducts", null);
__decorate([
    (0, common_1.Get)("merchandising"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:consultar", "displays:consultar"),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [merchandising_query_dto_1.ListMerchandisingQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "listMerchandising", null);
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:consultar", "displays:consultar"),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [list_product_listings_query_dto_1.ListProductListingsQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_product_listing_dto_1.CreateProductListingDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(":id"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:consultar", "displays:consultar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, get_product_listing_query_dto_1.GetProductListingQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "get", null);
__decorate([
    (0, common_1.Get)(":id/products/:productId/image"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:consultar", "displays:consultar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)("productId", common_1.ParseIntPipe)),
    __param(2, (0, common_1.Req)()),
    __param(3, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number, Object, Object]),
    __metadata("design:returntype", Promise)
], DisplayProductListingController.prototype, "getProductImage", null);
__decorate([
    (0, common_1.Patch)(":id"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_product_listing_dto_1.UpdateProductListingDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(":id"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "remove", null);
__decorate([
    (0, common_1.Post)(":id/products"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, product_listing_items_dto_1.ProductListingItemsBatchDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "addProducts", null);
__decorate([
    (0, common_1.Delete)(":id/products"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, product_listing_items_dto_1.ProductListingItemsBatchDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "removeProducts", null);
__decorate([
    (0, common_1.Post)(":id/products/select-filtered"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, product_filter_dto_1.ProductFilterDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "selectFiltered", null);
__decorate([
    (0, common_1.Patch)(":id/products/:productId"),
    (0, permissions_decorator_1.PermissionsAny)("display-product-listings:gerenciar", "displays:editar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)("productId", common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number, product_listing_items_dto_1.UpdateProductListingHighlightDto]),
    __metadata("design:returntype", void 0)
], DisplayProductListingController.prototype, "updateHighlight", null);
exports.DisplayProductListingController = DisplayProductListingController = __decorate([
    (0, swagger_1.ApiTags)("display-product-listings"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.UsePipes)(new common_1.ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
    })),
    (0, common_1.Controller)("display-product-listings"),
    __metadata("design:paramtypes", [display_product_listing_service_1.DisplayProductListingService,
        display_product_image_service_1.DisplayProductImageService])
], DisplayProductListingController);
//# sourceMappingURL=display-product-listing.controller.js.map