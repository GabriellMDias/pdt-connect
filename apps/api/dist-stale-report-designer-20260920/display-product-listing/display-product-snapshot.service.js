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
exports.DisplayProductSnapshotService = void 0;
exports.stableSnapshotHash = stableSnapshotHash;
exports.buildProductListingSnapshotRevision = buildProductListingSnapshotRevision;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../db/prisma/prisma.service");
const pg_service_1 = require("../db/pg/pg.service");
const display_product_query_1 = require("./display-product-query");
const display_product_image_service_1 = require("./display-product-image.service");
const display_product_snapshot_config_1 = require("./display-product-snapshot.config");
function stableValue(value) {
    if (Array.isArray(value))
        return value.map(stableValue);
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value)
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([key, item]) => [key, stableValue(item)]));
    }
    return value;
}
function stableSnapshotHash(value) {
    return (0, crypto_1.createHash)("sha256")
        .update(JSON.stringify(stableValue(value)))
        .digest("hex");
}
function buildProductListingSnapshotRevision(input) {
    return stableSnapshotHash(input);
}
let DisplayProductSnapshotService = class DisplayProductSnapshotService {
    constructor(prisma, pg, productImages, config) {
        this.prisma = prisma;
        this.pg = pg;
        this.productImages = productImages;
        this.cache = new Map();
        this.inFlight = new Map();
        this.settings = (0, display_product_snapshot_config_1.getDisplayProductSnapshotConfig)(config);
    }
    invalidate(listingId) {
        this.cache.delete(listingId);
    }
    async getDisplaySnapshot(displayId) {
        const assignments = await this.prisma.displayProductListingAssignment.findMany({
            where: {
                displayId,
                active: true,
                listing: { status: client_1.DisplayProductListingStatus.ACTIVE },
            },
            orderBy: { position: "asc" },
            select: {
                id: true,
                position: true,
                listingId: true,
            },
        });
        const snapshots = await Promise.all(assignments.map((assignment) => this.getListingSnapshot(assignment.listingId)));
        const listings = snapshots.map((snapshot, index) => ({
            ...snapshot,
            assignmentId: assignments[index].id,
            order: assignments[index].position,
            active: true,
        }));
        const generatedAt = new Date().toISOString();
        return {
            revision: stableSnapshotHash(listings.map((listing) => ({
                assignmentId: listing.assignmentId,
                order: listing.order,
                active: listing.active,
                listingId: listing.id,
                listingRevision: listing.revision,
            }))),
            generatedAt,
            listings,
        };
    }
    async getListingSnapshot(listingId) {
        const cached = this.cache.get(listingId);
        if (cached && cached.expiresAt > Date.now())
            return cached.value;
        const pending = this.inFlight.get(listingId);
        if (pending)
            return pending;
        const request = this.buildListingSnapshot(listingId)
            .then((value) => {
            this.cache.set(listingId, {
                value,
                expiresAt: Date.now() + this.settings.cacheTtlMs,
            });
            return value;
        })
            .finally(() => this.inFlight.delete(listingId));
        this.inFlight.set(listingId, request);
        return request;
    }
    async buildListingSnapshot(listingId) {
        const listing = await this.prisma.displayProductListing.findUniqueOrThrow({
            where: { id: listingId },
            select: {
                id: true,
                storeId: true,
                description: true,
                status: true,
                store: {
                    select: { id: true, description: true, storeName: true },
                },
                products: {
                    orderBy: { productId: "asc" },
                    select: { productId: true, highlight: true },
                },
            },
        });
        const productIds = listing.products.map((item) => item.productId);
        const rows = await this.findProducts(listing.storeId, productIds);
        const rowsById = new Map(rows.map((row) => [row.idProduto, row]));
        const availableItems = listing.products.filter((item) => rowsById.has(item.productId));
        const images = await this.mapWithConcurrency(availableItems, this.settings.imageResolutionConcurrency, async (item) => {
            try {
                return await this.productImages.getProductImageForStore(listing.storeId, item.productId);
            }
            catch {
                return null;
            }
        });
        const products = availableItems.map((item, index) => {
            const row = rowsById.get(item.productId);
            const image = images[index];
            const possuiImagem = image !== null;
            return {
                idProduto: row.idProduto,
                descricaoLojaVirtual: row.descricaoLojaVirtual,
                descricaoCompleta: row.descricaoCompleta,
                descricao: row.descricaoLojaVirtual || row.descricaoCompleta,
                codigoBarras: row.codigoBarras,
                precoNormal: row.precoNormal,
                precoOferta: row.precoOferta,
                precoConnect: row.precoConnect,
                emOferta: row.precoOferta !== null,
                destaque: item.highlight && possuiImagem,
                possuiImagem,
                imghash: image?.imageHash ?? null,
                imageDownloadUrl: image
                    ? `/displays/content/product-images/${listing.id}/${row.idProduto}/${image.imageHash}`
                    : null,
                imageSizeBytes: image ? this.safeSize(image.sizeBytes) : null,
                imageMimeType: image?.mimeType ?? null,
            };
        });
        const revision = buildProductListingSnapshotRevision({
            id: listing.id,
            description: listing.description,
            store: listing.store,
            status: listing.status,
            products,
        });
        return {
            id: listing.id,
            description: listing.description,
            store: listing.store,
            status: listing.status,
            revision,
            generatedAt: new Date().toISOString(),
            products,
        };
    }
    async findProducts(storeId, productIds) {
        if (productIds.length === 0)
            return [];
        const query = (0, display_product_query_1.buildProductSearchQueries)({ storeId, productIds }, 1, productIds.length);
        const result = await this.pg.query(query.dataSql, query.dataParameters);
        return result.rows;
    }
    safeSize(size) {
        const value = Number(size);
        return Number.isSafeInteger(value) && value > 0 ? value : null;
    }
    async mapWithConcurrency(items, concurrency, mapper) {
        const results = new Array(items.length);
        let nextIndex = 0;
        const worker = async () => {
            while (nextIndex < items.length) {
                const index = nextIndex;
                nextIndex += 1;
                results[index] = await mapper(items[index]);
            }
        };
        await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
        return results;
    }
};
exports.DisplayProductSnapshotService = DisplayProductSnapshotService;
exports.DisplayProductSnapshotService = DisplayProductSnapshotService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        pg_service_1.PgService,
        display_product_image_service_1.DisplayProductImageService,
        config_1.ConfigService])
], DisplayProductSnapshotService);
//# sourceMappingURL=display-product-snapshot.service.js.map