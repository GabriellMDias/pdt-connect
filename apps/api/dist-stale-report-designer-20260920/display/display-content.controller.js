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
exports.DisplayContentController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const display_auth_guard_1 = require("./display-auth.guard");
const display_content_service_1 = require("./display-content.service");
let DisplayContentController = class DisplayContentController {
    constructor(service) {
        this.service = service;
    }
    manifest(req, revision, productsRevision) {
        return this.service.getManifest(req.display, revision, productsRevision);
    }
    async media(req, mediaId, response) {
        const media = await this.service.getMediaFile(req.display, mediaId);
        await new Promise((resolve, reject) => {
            response.sendFile(media.absolutePath, {
                headers: {
                    "Content-Type": media.mimeType,
                    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
                    "Cache-Control": "private, max-age=31536000, immutable",
                    "X-Content-SHA256": media.sha256,
                },
            }, (error) => (error ? reject(error) : resolve()));
        });
    }
    async productImage(request, listingId, productId, imageHash, response) {
        const image = await this.service.getProductImageFile(request.display, listingId, productId, imageHash);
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
            }, (error) => (error ? reject(error) : resolve()));
        });
    }
};
exports.DisplayContentController = DisplayContentController;
__decorate([
    (0, common_1.Get)("manifest"),
    (0, common_1.Header)("Cache-Control", "private, no-store"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)("revision")),
    __param(2, (0, common_1.Query)("productsRevision")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], DisplayContentController.prototype, "manifest", null);
__decorate([
    (0, common_1.Get)("media/:mediaId"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("mediaId", new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], DisplayContentController.prototype, "media", null);
__decorate([
    (0, common_1.Get)("product-images/:listingId/:productId/:imageHash"),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("listingId", new common_1.ParseUUIDPipe())),
    __param(2, (0, common_1.Param)("productId", common_1.ParseIntPipe)),
    __param(3, (0, common_1.Param)("imageHash")),
    __param(4, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Number, String, Object]),
    __metadata("design:returntype", Promise)
], DisplayContentController.prototype, "productImage", null);
exports.DisplayContentController = DisplayContentController = __decorate([
    (0, swagger_1.ApiTags)("display-content"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(display_auth_guard_1.DisplayAuthGuard),
    (0, common_1.Controller)("displays/content"),
    __metadata("design:paramtypes", [display_content_service_1.DisplayContentService])
], DisplayContentController);
//# sourceMappingURL=display-content.controller.js.map