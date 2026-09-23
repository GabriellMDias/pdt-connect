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
exports.DisplayMediaController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const permissions_decorator_1 = require("../auth/decorators/permissions.decorator");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permissions_guard_1 = require("../auth/guards/permissions.guard");
const display_media_service_1 = require("./display-media.service");
const display_media_storage_1 = require("./display-media.storage");
const add_display_media_playlist_item_dto_1 = require("./dto/add-display-media-playlist-item.dto");
const create_display_media_playlist_dto_1 = require("./dto/create-display-media-playlist.dto");
const list_display_media_playlists_query_dto_1 = require("./dto/list-display-media-playlists.query.dto");
const list_display_media_query_dto_1 = require("./dto/list-display-media.query.dto");
const reorder_display_media_playlist_items_dto_1 = require("./dto/reorder-display-media-playlist-items.dto");
const update_display_media_playlist_dto_1 = require("./dto/update-display-media-playlist.dto");
const FILE_UPLOAD_BODY = {
    schema: {
        type: "object",
        properties: {
            file: { type: "string", format: "binary" },
        },
        required: ["file"],
    },
};
let DisplayMediaController = class DisplayMediaController {
    constructor(service, storage) {
        this.service = service;
        this.storage = storage;
    }
    uploadImage(file) {
        return this.upload(file, client_1.DisplayMediaType.IMAGE);
    }
    uploadVideo(file) {
        return this.upload(file, client_1.DisplayMediaType.VIDEO);
    }
    listMedia(query) {
        return this.service.listMedia(query);
    }
    async getMediaContent(mediaId, response) {
        const media = await this.service.getMediaFile(mediaId);
        await new Promise((resolve, reject) => {
            response.sendFile(media.absolutePath, {
                headers: {
                    "Content-Type": media.mimeType,
                    "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(media.originalName)}`,
                    "Cache-Control": "private, max-age=3600",
                },
            }, (error) => (error ? reject(error) : resolve()));
        });
    }
    createPlaylist(dto) {
        return this.service.createPlaylist(dto);
    }
    listPlaylists(query) {
        return this.service.listPlaylists(query);
    }
    getPlaylist(playlistId) {
        return this.service.getPlaylist(playlistId);
    }
    updatePlaylist(playlistId, dto) {
        return this.service.updatePlaylist(playlistId, dto);
    }
    deletePlaylist(playlistId) {
        return this.service.deletePlaylist(playlistId);
    }
    addPlaylistItem(playlistId, dto) {
        return this.service.addPlaylistItem(playlistId, dto);
    }
    removePlaylistItem(playlistId, itemId) {
        return this.service.removePlaylistItem(playlistId, itemId);
    }
    reorderPlaylistItems(playlistId, dto) {
        return this.service.reorderPlaylistItems(playlistId, dto);
    }
    async upload(file, type) {
        try {
            return await this.service.upload(file, type);
        }
        finally {
            await this.storage.discardIncomingUpload(file);
        }
    }
};
exports.DisplayMediaController = DisplayMediaController;
__decorate([
    (0, common_1.Post)("images"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)("file")),
    (0, swagger_1.ApiConsumes)("multipart/form-data"),
    (0, swagger_1.ApiBody)(FILE_UPLOAD_BODY),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "uploadImage", null);
__decorate([
    (0, common_1.Post)("videos"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)("file")),
    (0, swagger_1.ApiConsumes)("multipart/form-data"),
    (0, swagger_1.ApiBody)(FILE_UPLOAD_BODY),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "uploadVideo", null);
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.Permissions)("display-media:consultar"),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [list_display_media_query_dto_1.ListDisplayMediaQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "listMedia", null);
__decorate([
    (0, common_1.Get)(":id/content"),
    (0, permissions_decorator_1.Permissions)("display-media:consultar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], DisplayMediaController.prototype, "getMediaContent", null);
__decorate([
    (0, common_1.Post)("playlists"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_display_media_playlist_dto_1.CreateDisplayMediaPlaylistDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "createPlaylist", null);
__decorate([
    (0, common_1.Get)("playlists"),
    (0, permissions_decorator_1.Permissions)("display-media:consultar"),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [list_display_media_playlists_query_dto_1.ListDisplayMediaPlaylistsQueryDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "listPlaylists", null);
__decorate([
    (0, common_1.Get)("playlists/:id"),
    (0, permissions_decorator_1.Permissions)("display-media:consultar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "getPlaylist", null);
__decorate([
    (0, common_1.Patch)("playlists/:id"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_display_media_playlist_dto_1.UpdateDisplayMediaPlaylistDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "updatePlaylist", null);
__decorate([
    (0, common_1.Delete)("playlists/:id"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "deletePlaylist", null);
__decorate([
    (0, common_1.Post)("playlists/:id/items"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, add_display_media_playlist_item_dto_1.AddDisplayMediaPlaylistItemDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "addPlaylistItem", null);
__decorate([
    (0, common_1.Delete)("playlists/:id/items/:itemId"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Param)("itemId", new common_1.ParseUUIDPipe())),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "removePlaylistItem", null);
__decorate([
    (0, common_1.Patch)("playlists/:id/items/order"),
    (0, permissions_decorator_1.Permissions)("display-media:gerenciar"),
    __param(0, (0, common_1.Param)("id", new common_1.ParseUUIDPipe())),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, reorder_display_media_playlist_items_dto_1.ReorderDisplayMediaPlaylistItemsDto]),
    __metadata("design:returntype", void 0)
], DisplayMediaController.prototype, "reorderPlaylistItems", null);
exports.DisplayMediaController = DisplayMediaController = __decorate([
    (0, swagger_1.ApiTags)("display-media"),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permissions_guard_1.PermissionsGuard),
    (0, common_1.UsePipes)(new common_1.ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
    })),
    (0, common_1.Controller)("display-media"),
    __metadata("design:paramtypes", [display_media_service_1.DisplayMediaService,
        display_media_storage_1.DisplayMediaStorage])
], DisplayMediaController);
//# sourceMappingURL=display-media.controller.js.map