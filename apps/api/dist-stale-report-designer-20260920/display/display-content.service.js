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
exports.DisplayContentService = void 0;
const common_1 = require("@nestjs/common");
const promises_1 = require("fs/promises");
const display_media_storage_1 = require("../display-media/display-media.storage");
const display_product_image_service_1 = require("../display-product-listing/display-product-image.service");
const display_product_snapshot_service_1 = require("../display-product-listing/display-product-snapshot.service");
const prisma_service_1 = require("../db/prisma/prisma.service");
let DisplayContentService = class DisplayContentService {
    constructor(prisma, storage, productSnapshots, productImages) {
        this.prisma = prisma;
        this.storage = storage;
        this.productSnapshots = productSnapshots;
        this.productImages = productImages;
    }
    async getManifest(principal, currentRevision, currentProductsRevision) {
        const credentialWhere = {
            id: principal.displayId,
            device: {
                is: {
                    id: principal.deviceId,
                    status: "LINKED",
                    credentialVersion: principal.credentialVersion,
                },
            },
        };
        const head = await this.prisma.display.findFirst({
            where: credentialWhere,
            select: { id: true, contentRevision: true, timeZone: true },
        });
        if (!head)
            throw this.invalidCredential();
        if (!head.timeZone) {
            throw new common_1.NotFoundException({
                code: "display_content_timezone_missing",
                message: "Configure a localização do Display antes de sincronizar conteúdo.",
            });
        }
        const serverTime = new Date().toISOString();
        let productContent = null;
        try {
            productContent = await this.productSnapshots.getDisplaySnapshot(head.id);
        }
        catch {
            productContent = null;
        }
        const parsedRevision = Number(currentRevision);
        const productsAreCurrent = productContent === null ||
            currentProductsRevision === undefined ||
            (productContent !== null &&
                currentProductsRevision === productContent.revision);
        if (currentRevision !== undefined &&
            Number.isSafeInteger(parsedRevision) &&
            parsedRevision === head.contentRevision &&
            productsAreCurrent) {
            return {
                displayId: head.id,
                revision: head.contentRevision,
                timeZone: head.timeZone,
                serverTime,
                upToDate: true,
                productsRevision: productContent?.revision ?? null,
                productsAvailable: productContent !== null,
            };
        }
        const display = await this.prisma.display.findFirst({
            where: {
                ...credentialWhere,
            },
            select: {
                id: true,
                contentRevision: true,
                timeZone: true,
                playlistAssignments: {
                    orderBy: { position: "asc" },
                    select: {
                        id: true,
                        position: true,
                        active: true,
                        scheduleType: true,
                        specificStartLocal: true,
                        specificEndLocal: true,
                        weekdays: true,
                        dailyStartTime: true,
                        dailyEndTime: true,
                        validFromLocalDate: true,
                        validUntilLocalDate: true,
                        playlist: {
                            select: {
                                id: true,
                                title: true,
                                defaultDisplaySeconds: true,
                                items: {
                                    orderBy: { position: "asc" },
                                    select: {
                                        id: true,
                                        position: true,
                                        media: true,
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!display)
            throw this.invalidCredential();
        if (!display.timeZone) {
            throw new common_1.NotFoundException({
                code: "display_content_timezone_missing",
                message: "Configure a localização do Display antes de sincronizar conteúdo.",
            });
        }
        return {
            displayId: display.id,
            revision: display.contentRevision,
            timeZone: display.timeZone,
            serverTime,
            upToDate: false,
            productsRevision: productContent?.revision ?? null,
            productsGeneratedAt: productContent?.generatedAt ?? null,
            productsAvailable: productContent !== null,
            productListings: productContent?.listings ?? null,
            playlists: display.playlistAssignments.map((assignment) => ({
                assignmentId: assignment.id,
                playlistId: assignment.playlist.id,
                title: assignment.playlist.title,
                order: assignment.position,
                active: assignment.active,
                defaultDisplaySeconds: assignment.playlist.defaultDisplaySeconds,
                schedule: {
                    type: assignment.scheduleType,
                    specificStartLocal: assignment.specificStartLocal,
                    specificEndLocal: assignment.specificEndLocal,
                    weekdays: assignment.weekdays,
                    dailyStartTime: assignment.dailyStartTime,
                    dailyEndTime: assignment.dailyEndTime,
                    validFromLocalDate: assignment.validFromLocalDate,
                    validUntilLocalDate: assignment.validUntilLocalDate,
                },
                items: assignment.playlist.items.map((item) => ({
                    itemId: item.id,
                    order: item.position,
                    media: {
                        id: item.media.id,
                        originalName: item.media.originalName,
                        type: item.media.type,
                        mimeType: item.media.mimeType,
                        sizeBytes: Number(item.media.sizeBytes),
                        sha256: item.media.sha256,
                        widthPixels: item.media.widthPixels,
                        heightPixels: item.media.heightPixels,
                        durationSeconds: item.media.durationSeconds,
                        downloadUrl: `/displays/content/media/${item.media.id}`,
                    },
                })),
            })),
        };
    }
    async getProductImageFile(principal, listingId, productId, imageHash) {
        const assignment = await this.prisma.displayProductListingAssignment.findFirst({
            where: {
                displayId: principal.displayId,
                active: true,
                listingId,
                display: {
                    device: {
                        is: {
                            id: principal.deviceId,
                            status: "LINKED",
                            credentialVersion: principal.credentialVersion,
                        },
                    },
                },
                listing: {
                    status: "ACTIVE",
                    products: { some: { productId } },
                },
            },
            select: { listing: { select: { storeId: true } } },
        });
        if (!assignment) {
            throw new common_1.NotFoundException({
                code: "display_product_image_not_found",
                message: "A imagem não pertence ao conteúdo atual deste Display.",
            });
        }
        return this.productImages.getProductImageVersion(assignment.listing.storeId, productId, imageHash);
    }
    async getMediaFile(principal, mediaId) {
        const media = await this.prisma.displayMedia.findFirst({
            where: {
                id: mediaId,
                playlistItems: {
                    some: {
                        playlist: {
                            displayAssignments: {
                                some: {
                                    displayId: principal.displayId,
                                    display: {
                                        device: {
                                            is: {
                                                id: principal.deviceId,
                                                status: "LINKED",
                                                credentialVersion: principal.credentialVersion,
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (!media) {
            throw new common_1.NotFoundException({
                code: "display_content_media_not_found",
                message: "A mídia não pertence ao conteúdo atual deste Display.",
            });
        }
        const absolutePath = this.storage.resolveStorageKey(media.storageKey);
        try {
            const fileStats = await (0, promises_1.stat)(absolutePath);
            if (!fileStats.isFile() || BigInt(fileStats.size) !== media.sizeBytes) {
                throw new Error("invalid-media-file");
            }
        }
        catch {
            throw new common_1.NotFoundException({
                code: "display_content_media_file_not_found",
                message: "O arquivo desta mídia não está disponível no armazenamento.",
            });
        }
        return {
            absolutePath,
            originalName: media.originalName,
            mimeType: media.mimeType,
            sha256: media.sha256,
        };
    }
    invalidCredential() {
        return new common_1.UnauthorizedException({
            code: "display_credential_invalid",
            message: "Credencial do Display invalida.",
        });
    }
};
exports.DisplayContentService = DisplayContentService;
exports.DisplayContentService = DisplayContentService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        display_media_storage_1.DisplayMediaStorage,
        display_product_snapshot_service_1.DisplayProductSnapshotService,
        display_product_image_service_1.DisplayProductImageService])
], DisplayContentService);
//# sourceMappingURL=display-content.service.js.map