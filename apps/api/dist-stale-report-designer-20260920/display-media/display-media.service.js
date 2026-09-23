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
exports.DisplayMediaService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const promises_1 = require("fs/promises");
const prisma_service_1 = require("../db/prisma/prisma.service");
const display_media_storage_1 = require("./display-media.storage");
const PLAYLIST_INCLUDE = {
    items: {
        orderBy: { position: "asc" },
        include: { media: true },
    },
};
let DisplayMediaService = class DisplayMediaService {
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    async upload(file, type) {
        const stored = await this.storage.persistUpload(file, type);
        const existing = await this.prisma.displayMedia.findUnique({
            where: { sha256: stored.sha256 },
        });
        if (existing)
            return this.toMedia(existing);
        try {
            const media = await this.prisma.displayMedia.create({ data: stored });
            return this.toMedia(media);
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002") {
                const concurrent = await this.prisma.displayMedia.findUnique({
                    where: { sha256: stored.sha256 },
                });
                if (concurrent)
                    return this.toMedia(concurrent);
            }
            throw error;
        }
    }
    async listMedia(query) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 50;
        const where = query.type
            ? { type: query.type }
            : {};
        const [items, total] = await this.prisma.$transaction([
            this.prisma.displayMedia.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.displayMedia.count({ where }),
        ]);
        return {
            items: items.map((media) => this.toMedia(media)),
            total,
            page,
            pageSize,
        };
    }
    async getMediaFile(mediaId) {
        const media = await this.prisma.displayMedia.findUnique({
            where: { id: mediaId },
        });
        if (!media) {
            throw new common_1.NotFoundException({
                code: "display_media_not_found",
                message: "Mídia não encontrada.",
            });
        }
        const absolutePath = this.storage.resolveStorageKey(media.storageKey);
        try {
            const fileStats = await (0, promises_1.stat)(absolutePath);
            if (!fileStats.isFile())
                throw new Error("not-a-file");
        }
        catch {
            throw new common_1.NotFoundException({
                code: "display_media_file_not_found",
                message: "O arquivo desta mídia não está disponível no armazenamento.",
            });
        }
        return {
            absolutePath,
            originalName: media.originalName,
            mimeType: media.mimeType,
        };
    }
    async createPlaylist(dto) {
        const playlist = await this.prisma.displayMediaPlaylist.create({
            data: {
                title: dto.title,
                defaultDisplaySeconds: dto.defaultDisplaySeconds,
            },
            include: PLAYLIST_INCLUDE,
        });
        return this.toPlaylist(playlist);
    }
    async updatePlaylist(playlistId, dto) {
        if (dto.title === undefined && dto.defaultDisplaySeconds === undefined) {
            throw new common_1.BadRequestException({
                code: "display_media_playlist_empty_update",
                message: "Informe ao menos um campo para atualizar a playlist.",
            });
        }
        return this.prisma.$transaction(async (tx) => {
            try {
                const playlist = await tx.displayMediaPlaylist.update({
                    where: { id: playlistId },
                    data: {
                        ...(dto.title !== undefined ? { title: dto.title } : {}),
                        ...(dto.defaultDisplaySeconds !== undefined
                            ? { defaultDisplaySeconds: dto.defaultDisplaySeconds }
                            : {}),
                    },
                    include: PLAYLIST_INCLUDE,
                });
                await this.bumpAssignedDisplays(tx, playlistId);
                return this.toPlaylist(playlist);
            }
            catch (error) {
                this.rethrowPlaylistNotFound(error);
            }
        });
    }
    async getPlaylist(playlistId) {
        const playlist = await this.prisma.displayMediaPlaylist.findUnique({
            where: { id: playlistId },
            include: PLAYLIST_INCLUDE,
        });
        if (!playlist)
            throw this.playlistNotFound();
        return this.toPlaylist(playlist);
    }
    async listPlaylists(query) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 20;
        const [items, total] = await this.prisma.$transaction([
            this.prisma.displayMediaPlaylist.findMany({
                orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: { _count: { select: { items: true } } },
            }),
            this.prisma.displayMediaPlaylist.count(),
        ]);
        return {
            items: items.map((playlist) => ({
                id: playlist.id,
                title: playlist.title,
                defaultDisplaySeconds: playlist.defaultDisplaySeconds,
                itemCount: playlist._count.items,
                createdAt: playlist.createdAt,
                updatedAt: playlist.updatedAt,
            })),
            total,
            page,
            pageSize,
        };
    }
    async deletePlaylist(playlistId) {
        return this.prisma.$transaction(async (tx) => {
            await this.lockPlaylist(tx, playlistId);
            try {
                const deleted = await tx.displayMediaPlaylist.delete({
                    where: { id: playlistId },
                });
                return {
                    id: deleted.id,
                    title: deleted.title,
                    deleted: true,
                };
            }
            catch (error) {
                if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                    error.code === "P2003") {
                    throw new common_1.ConflictException({
                        code: "display_media_playlist_assigned",
                        message: "Remova esta playlist dos Displays associados antes de excluí-la.",
                    });
                }
                this.rethrowPlaylistNotFound(error);
            }
        });
    }
    async addPlaylistItem(playlistId, dto) {
        return this.prisma.$transaction(async (tx) => {
            await this.lockPlaylist(tx, playlistId);
            await this.assertPlaylistExists(tx, playlistId);
            const media = await tx.displayMedia.findUnique({
                where: { id: dto.mediaId },
                select: { id: true },
            });
            if (!media) {
                throw new common_1.NotFoundException({
                    code: "display_media_not_found",
                    message: "Mídia não encontrada.",
                });
            }
            const lastPosition = await tx.displayMediaPlaylistItem.aggregate({
                where: { playlistId },
                _max: { position: true },
            });
            await tx.displayMediaPlaylistItem.create({
                data: {
                    playlistId,
                    mediaId: dto.mediaId,
                    position: (lastPosition._max.position ?? -1) + 1,
                },
            });
            await this.touchPlaylist(tx, playlistId);
            await this.bumpAssignedDisplays(tx, playlistId);
            return this.getPlaylistWithClient(tx, playlistId);
        });
    }
    async removePlaylistItem(playlistId, itemId) {
        return this.prisma.$transaction(async (tx) => {
            await this.lockPlaylist(tx, playlistId);
            await this.assertPlaylistExists(tx, playlistId);
            const removed = await tx.displayMediaPlaylistItem.deleteMany({
                where: { id: itemId, playlistId },
            });
            if (removed.count !== 1) {
                throw new common_1.NotFoundException({
                    code: "display_media_playlist_item_not_found",
                    message: "Item não encontrado nesta playlist.",
                });
            }
            const remaining = await tx.displayMediaPlaylistItem.findMany({
                where: { playlistId },
                orderBy: { position: "asc" },
                select: { id: true },
            });
            await this.replacePositions(tx, remaining.map((item) => item.id));
            await this.touchPlaylist(tx, playlistId);
            await this.bumpAssignedDisplays(tx, playlistId);
            return this.getPlaylistWithClient(tx, playlistId);
        });
    }
    async reorderPlaylistItems(playlistId, dto) {
        return this.prisma.$transaction(async (tx) => {
            await this.lockPlaylist(tx, playlistId);
            await this.assertPlaylistExists(tx, playlistId);
            const current = await tx.displayMediaPlaylistItem.findMany({
                where: { playlistId },
                select: { id: true },
            });
            const currentIds = new Set(current.map((item) => item.id));
            if (currentIds.size !== dto.itemIds.length ||
                dto.itemIds.some((itemId) => !currentIds.has(itemId))) {
                throw new common_1.BadRequestException({
                    code: "display_media_playlist_invalid_order",
                    message: "A nova ordem deve conter todos os itens atuais da playlist exatamente uma vez.",
                });
            }
            await this.replacePositions(tx, dto.itemIds);
            await this.touchPlaylist(tx, playlistId);
            await this.bumpAssignedDisplays(tx, playlistId);
            return this.getPlaylistWithClient(tx, playlistId);
        });
    }
    async lockPlaylist(tx, playlistId) {
        await tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${"display-media-playlist:" + playlistId}, 0))::text`;
    }
    async assertPlaylistExists(tx, playlistId) {
        const playlist = await tx.displayMediaPlaylist.findUnique({
            where: { id: playlistId },
            select: { id: true },
        });
        if (!playlist)
            throw this.playlistNotFound();
    }
    async replacePositions(tx, orderedItemIds) {
        for (const [index, itemId] of orderedItemIds.entries()) {
            await tx.displayMediaPlaylistItem.update({
                where: { id: itemId },
                data: { position: -(index + 1) },
            });
        }
        for (const [index, itemId] of orderedItemIds.entries()) {
            await tx.displayMediaPlaylistItem.update({
                where: { id: itemId },
                data: { position: index },
            });
        }
    }
    touchPlaylist(tx, playlistId) {
        return tx.displayMediaPlaylist.update({
            where: { id: playlistId },
            data: { updatedAt: new Date() },
        });
    }
    bumpAssignedDisplays(tx, playlistId) {
        return tx.display.updateMany({
            where: { playlistAssignments: { some: { playlistId } } },
            data: { contentRevision: { increment: 1 } },
        });
    }
    async getPlaylistWithClient(tx, playlistId) {
        const playlist = await tx.displayMediaPlaylist.findUniqueOrThrow({
            where: { id: playlistId },
            include: PLAYLIST_INCLUDE,
        });
        return this.toPlaylist(playlist);
    }
    toPlaylist(playlist) {
        return {
            id: playlist.id,
            title: playlist.title,
            defaultDisplaySeconds: playlist.defaultDisplaySeconds,
            createdAt: playlist.createdAt,
            updatedAt: playlist.updatedAt,
            items: playlist.items.map((item) => ({
                id: item.id,
                position: item.position,
                createdAt: item.createdAt,
                media: this.toMedia(item.media),
            })),
        };
    }
    toMedia(media) {
        return {
            ...media,
            sizeBytes: media.sizeBytes.toString(),
        };
    }
    playlistNotFound() {
        return new common_1.NotFoundException({
            code: "display_media_playlist_not_found",
            message: "Playlist não encontrada.",
        });
    }
    rethrowPlaylistNotFound(error) {
        if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
            error.code === "P2025") {
            throw this.playlistNotFound();
        }
        throw error;
    }
};
exports.DisplayMediaService = DisplayMediaService;
exports.DisplayMediaService = DisplayMediaService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        display_media_storage_1.DisplayMediaStorage])
], DisplayMediaService);
//# sourceMappingURL=display-media.service.js.map