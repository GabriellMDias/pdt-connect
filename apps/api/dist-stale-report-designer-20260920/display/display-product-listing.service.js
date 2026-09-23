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
exports.DisplayProductListingAssignmentService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../db/prisma/prisma.service");
const STORE_SELECT = {
    id: true,
    description: true,
    storeName: true,
    activeStatus: true,
};
const ASSIGNMENT_INCLUDE = {
    listing: {
        include: {
            store: { select: STORE_SELECT },
            _count: { select: { products: true } },
        },
    },
};
const AVAILABLE_LISTING_INCLUDE = {
    store: { select: STORE_SELECT },
    _count: { select: { products: true } },
};
let DisplayProductListingAssignmentService = class DisplayProductListingAssignmentService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(displayId) {
        const display = await this.prisma.display.findUnique({
            where: { id: displayId },
            select: {
                id: true,
                storeId: true,
                productListingAssignments: {
                    orderBy: { position: "asc" },
                    include: ASSIGNMENT_INCLUDE,
                },
            },
        });
        if (!display)
            throw this.displayNotFound();
        const highlightCounts = await this.countHighlights(display.productListingAssignments.map((item) => item.listingId));
        return {
            displayId: display.id,
            displayStoreId: display.storeId,
            items: display.productListingAssignments.map((assignment) => this.toAssignment(assignment, highlightCounts.get(assignment.listingId) ?? 0)),
        };
    }
    async listAvailable(displayId, query) {
        const display = await this.prisma.display.findUnique({
            where: { id: displayId },
            select: { id: true, storeId: true },
        });
        if (!display)
            throw this.displayNotFound();
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 10;
        const where = {
            status: client_1.DisplayProductListingStatus.ACTIVE,
            displayAssignments: { none: { displayId } },
            ...(query.description
                ? {
                    description: {
                        contains: query.description,
                        mode: "insensitive",
                    },
                }
                : {}),
        };
        const [items, total] = await this.prisma.$transaction([
            this.prisma.displayProductListing.findMany({
                where,
                include: AVAILABLE_LISTING_INCLUDE,
                orderBy: [{ description: "asc" }, { id: "asc" }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.displayProductListing.count({ where }),
        ]);
        return {
            displayId,
            displayStoreId: display.storeId,
            items: items.map((listing) => this.toAvailableListing(listing)),
            total,
            page,
            pageSize,
        };
    }
    async create(displayId, dto) {
        try {
            await this.prisma.$transaction(async (tx) => {
                await this.lockDisplay(tx, displayId);
                await this.assertDisplayExists(tx, displayId);
                const listing = await tx.displayProductListing.findUnique({
                    where: { id: dto.listingId },
                    select: { id: true, status: true },
                });
                if (!listing)
                    throw this.listingNotFound();
                if (listing.status !== client_1.DisplayProductListingStatus.ACTIVE) {
                    throw new common_1.BadRequestException({
                        code: "display_product_listing_inactive",
                        message: "Somente Listagens de Produtos ativas podem ser vinculadas.",
                    });
                }
                const lastPosition = await tx.displayProductListingAssignment.aggregate({
                    where: { displayId },
                    _max: { position: true },
                });
                await tx.displayProductListingAssignment.create({
                    data: {
                        displayId,
                        listingId: dto.listingId,
                        position: (lastPosition._max.position ?? -1) + 1,
                        active: dto.active ?? true,
                    },
                });
            });
        }
        catch (error) {
            if (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002") {
                throw new common_1.ConflictException({
                    code: "display_product_listing_already_assigned",
                    message: "Esta Listagem de Produtos já está vinculada ao Display.",
                });
            }
            throw error;
        }
        return this.list(displayId);
    }
    async toggle(displayId, assignmentId, dto) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const updated = await tx.displayProductListingAssignment.updateMany({
                where: { id: assignmentId, displayId },
                data: { active: dto.active },
            });
            if (updated.count !== 1)
                throw this.assignmentNotFound();
        });
        return this.list(displayId);
    }
    async remove(displayId, assignmentId) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const removed = await tx.displayProductListingAssignment.deleteMany({
                where: { id: assignmentId, displayId },
            });
            if (removed.count !== 1)
                throw this.assignmentNotFound();
            const remaining = await tx.displayProductListingAssignment.findMany({
                where: { displayId },
                orderBy: { position: "asc" },
                select: { id: true },
            });
            await this.replacePositions(tx, remaining.map((item) => item.id));
        });
        return this.list(displayId);
    }
    async reorder(displayId, dto) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockDisplay(tx, displayId);
            await this.assertDisplayExists(tx, displayId);
            const current = await tx.displayProductListingAssignment.findMany({
                where: { displayId },
                select: { id: true },
            });
            const currentIds = new Set(current.map((item) => item.id));
            if (currentIds.size !== dto.assignmentIds.length ||
                dto.assignmentIds.some((id) => !currentIds.has(id))) {
                throw new common_1.BadRequestException({
                    code: "display_product_listing_invalid_order",
                    message: "A nova ordem deve conter todas as associações atuais exatamente uma vez.",
                });
            }
            await this.replacePositions(tx, dto.assignmentIds);
        });
        return this.list(displayId);
    }
    async countHighlights(listingIds) {
        if (listingIds.length === 0)
            return new Map();
        const rows = await this.prisma.displayProductListingItem.groupBy({
            by: ["listingId"],
            where: { listingId: { in: listingIds }, highlight: true },
            _count: { _all: true },
        });
        return new Map(rows.map((row) => [row.listingId, row._count._all]));
    }
    async assertDisplayExists(tx, displayId) {
        const display = await tx.display.findUnique({
            where: { id: displayId },
            select: { id: true },
        });
        if (!display)
            throw this.displayNotFound();
    }
    lockDisplay(tx, displayId) {
        return tx.$queryRaw `SELECT pg_advisory_xact_lock(hashtextextended(${"display-product-listings:" + displayId}, 0))::text`;
    }
    async replacePositions(tx, assignmentIds) {
        for (const [index, id] of assignmentIds.entries()) {
            await tx.displayProductListingAssignment.update({
                where: { id },
                data: { position: -(index + 1) },
            });
        }
        for (const [index, id] of assignmentIds.entries()) {
            await tx.displayProductListingAssignment.update({
                where: { id },
                data: { position: index },
            });
        }
    }
    toAssignment(assignment, highlightCount) {
        return {
            id: assignment.id,
            position: assignment.position,
            active: assignment.active,
            createdAt: assignment.createdAt,
            updatedAt: assignment.updatedAt,
            listing: {
                id: assignment.listing.id,
                storeId: assignment.listing.storeId,
                description: assignment.listing.description,
                status: assignment.listing.status,
                productCount: assignment.listing._count.products,
                highlightCount,
                store: assignment.listing.store,
            },
        };
    }
    toAvailableListing(listing) {
        return {
            id: listing.id,
            storeId: listing.storeId,
            description: listing.description,
            status: listing.status,
            productCount: listing._count.products,
            store: listing.store,
        };
    }
    displayNotFound() {
        return new common_1.NotFoundException({
            code: "display_not_found",
            message: "Display não encontrado.",
        });
    }
    listingNotFound() {
        return new common_1.NotFoundException({
            code: "display_product_listing_not_found",
            message: "Listagem de Produtos não encontrada.",
        });
    }
    assignmentNotFound() {
        return new common_1.NotFoundException({
            code: "display_product_listing_assignment_not_found",
            message: "Vínculo de Listagem de Produtos não encontrado neste Display.",
        });
    }
};
exports.DisplayProductListingAssignmentService = DisplayProductListingAssignmentService;
exports.DisplayProductListingAssignmentService = DisplayProductListingAssignmentService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DisplayProductListingAssignmentService);
//# sourceMappingURL=display-product-listing.service.js.map