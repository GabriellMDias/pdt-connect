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
var DisplayProductImageService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DisplayProductImageService = void 0;
const common_1 = require("@nestjs/common");
const axios_1 = require("@nestjs/axios");
const config_1 = require("@nestjs/config");
const axios_2 = require("axios");
const rxjs_1 = require("rxjs");
const prisma_service_1 = require("../db/prisma/prisma.service");
const pg_service_1 = require("../db/pg/pg.service");
const display_product_query_1 = require("./display-product-query");
const display_product_image_config_1 = require("./display-product-image.config");
const display_product_image_storage_1 = require("./display-product-image.storage");
let DisplayProductImageService = DisplayProductImageService_1 = class DisplayProductImageService {
    constructor(prisma, pg, http, storage, config) {
        this.prisma = prisma;
        this.pg = pg;
        this.http = http;
        this.storage = storage;
        this.logger = new common_1.Logger(DisplayProductImageService_1.name);
        this.inFlight = new Map();
        this.downloads = new Map();
        this.settings = (0, display_product_image_config_1.getDisplayProductImageConfig)(config);
    }
    async getProductImage(listingId, productId) {
        const listing = await this.prisma.displayProductListing.findUnique({
            where: { id: listingId },
            select: { storeId: true },
        });
        if (!listing) {
            throw new common_1.NotFoundException({
                code: "display_product_listing_not_found",
                message: "Listagem de produtos não encontrada.",
            });
        }
        return this.getProductImageForStore(listing.storeId, productId);
    }
    async getProductImageForStore(storeId, productId) {
        const requestKey = `${storeId}:${productId}`;
        const pending = this.inFlight.get(requestKey);
        if (pending)
            return pending;
        const request = this.resolveProductImage(storeId, productId).finally(() => this.inFlight.delete(requestKey));
        this.inFlight.set(requestKey, request);
        return request;
    }
    async getProductImageVersion(storeId, productId, expectedImageHash) {
        const normalizedHash = expectedImageHash.trim().toLowerCase();
        if (!/^[a-f0-9]{32,128}$/.test(normalizedHash)) {
            throw new common_1.NotFoundException({
                code: "product_image_version_not_found",
                message: "Imagem indisponível.",
            });
        }
        const cached = await this.prisma.displayProductImageCache.findUnique({
            where: { storeId_productId: { storeId, productId } },
        });
        if (cached?.imageHash === normalizedHash &&
            (await this.storage.isAvailable(cached.storageKey, cached.sizeBytes))) {
            return this.toImageFile(cached);
        }
        const resolved = await this.getProductImageForStore(storeId, productId);
        if (resolved.imageHash !== normalizedHash) {
            throw new common_1.NotFoundException({
                code: "product_image_version_not_found",
                message: "Imagem indisponível.",
            });
        }
        return resolved;
    }
    async resolveProductImage(storeId, productId) {
        const cache = await this.prisma.displayProductImageCache.findUnique({
            where: { storeId_productId: { storeId, productId } },
        });
        const cacheAvailable = cache
            ? await this.storage.isAvailable(cache.storageKey, cache.sizeBytes)
            : false;
        if (cache && cacheAvailable && this.isFresh(cache.lastVerifiedAt)) {
            return this.toImageFile(cache);
        }
        try {
            const ean = await this.resolveProductEan(storeId, productId);
            const credentials = await this.loadMobilesimConfiguration(storeId);
            const imageHash = await this.fetchImageHash(credentials, ean);
            if (cache && cache.imageHash === imageHash && cacheAvailable) {
                const verified = await this.prisma.displayProductImageCache.update({
                    where: { id: cache.id },
                    data: { ean, lastVerifiedAt: new Date() },
                });
                return this.toImageFile(verified);
            }
            const stored = await this.reuseOrDownload(credentials, imageHash);
            const now = new Date();
            const updated = await this.prisma.displayProductImageCache.upsert({
                where: { storeId_productId: { storeId, productId } },
                create: {
                    storeId,
                    productId,
                    ean,
                    imageHash,
                    storageKey: stored.storageKey,
                    mimeType: stored.mimeType,
                    sizeBytes: stored.sizeBytes,
                    obtainedAt: now,
                    lastVerifiedAt: now,
                },
                update: {
                    ean,
                    imageHash,
                    storageKey: stored.storageKey,
                    mimeType: stored.mimeType,
                    sizeBytes: stored.sizeBytes,
                    obtainedAt: now,
                    lastVerifiedAt: now,
                },
            });
            return this.toImageFile(updated);
        }
        catch (error) {
            if (cache && cacheAvailable && this.canUseStaleCache(error)) {
                this.logger.warn(`Falha ao revalidar imagem; cache anterior preservado (loja=${storeId}, produto=${productId}).`);
                return this.toImageFile(cache);
            }
            this.logResolutionFailure(storeId, productId, error);
            throw error;
        }
    }
    async resolveProductEan(storeId, productId) {
        const built = (0, display_product_query_1.buildProductSearchQueries)({ storeId, productIds: [productId] }, 1, 1);
        const result = await this.pg.query(built.dataSql, built.dataParameters);
        const ean = String(result.rows[0]?.codigoBarras ?? "").trim();
        if (!ean) {
            throw new common_1.NotFoundException({
                code: "product_image_ean_unavailable",
                message: "Imagem indisponível.",
            });
        }
        return ean;
    }
    async loadMobilesimConfiguration(storeId) {
        const result = await this.pg.query(`
        SELECT
          BTRIM(baseurl)::text AS "baseUrl",
          BTRIM(token)::text AS token
        FROM connect.configuracao
        WHERE id_loja = $1::int
          AND NULLIF(BTRIM(baseurl), '') IS NOT NULL
          AND NULLIF(BTRIM(token), '') IS NOT NULL
        LIMIT 1
      `, [storeId]);
        const configuration = result.rows[0];
        if (!configuration?.baseUrl || !configuration.token) {
            throw new common_1.ServiceUnavailableException({
                code: "product_image_configuration_unavailable",
                message: "Imagem indisponível.",
            });
        }
        this.validateBaseUrl(configuration.baseUrl);
        return configuration;
    }
    async fetchImageHash(configuration, ean) {
        const url = this.buildUrl(configuration.baseUrl, `user/v1.02/productdetails/${encodeURIComponent(ean)}`);
        let response;
        try {
            response = await (0, rxjs_1.firstValueFrom)(this.http.get(url, {
                headers: {
                    Authorization: `Bearer ${configuration.token}`,
                    Store: "598",
                    Isu: "0",
                },
                timeout: this.settings.requestTimeoutMs,
                maxRedirects: 0,
                validateStatus: () => true,
            }));
        }
        catch (error) {
            throw this.externalRequestError(error);
        }
        if (response.status === 401 || response.status === 403) {
            throw new common_1.BadGatewayException({
                code: "product_image_external_auth_failed",
                message: "Imagem indisponível.",
            });
        }
        if (response.status === 404) {
            throw new common_1.NotFoundException({
                code: "product_image_not_found",
                message: "Imagem indisponível.",
            });
        }
        if (response.status < 200 || response.status >= 300) {
            throw new common_1.BadGatewayException({
                code: "product_image_external_request_failed",
                message: "Imagem indisponível.",
            });
        }
        if (response.data?.cod !== 100 || !response.data?.return?.product) {
            throw new common_1.BadGatewayException({
                code: "product_image_invalid_details_response",
                message: "Imagem indisponível.",
            });
        }
        const imageHash = response.data.return.product.imghash;
        if (typeof imageHash !== "string" || !imageHash.trim()) {
            throw new common_1.NotFoundException({
                code: "product_image_hash_unavailable",
                message: "Imagem indisponível.",
            });
        }
        const normalizedHash = imageHash.trim().toLowerCase();
        if (!/^[a-f0-9]{32,128}$/.test(normalizedHash)) {
            throw new common_1.NotFoundException({
                code: "product_image_hash_unavailable",
                message: "Imagem indisponível.",
            });
        }
        return normalizedHash;
    }
    async reuseOrDownload(configuration, imageHash) {
        const existing = await this.prisma.displayProductImageCache.findFirst({
            where: { imageHash },
            orderBy: { obtainedAt: "desc" },
        });
        if (existing &&
            (await this.storage.isAvailable(existing.storageKey, existing.sizeBytes))) {
            return {
                storageKey: existing.storageKey,
                absolutePath: this.storage.resolve(existing.storageKey),
                mimeType: existing.mimeType,
                sizeBytes: existing.sizeBytes,
            };
        }
        const pending = this.downloads.get(imageHash);
        if (pending)
            return pending;
        const download = this.downloadImage(configuration, imageHash).finally(() => this.downloads.delete(imageHash));
        this.downloads.set(imageHash, download);
        return download;
    }
    async downloadImage(configuration, imageHash) {
        const url = this.buildUrl(configuration.baseUrl, `services/v1.00/image/${encodeURIComponent(imageHash)}`);
        let response;
        try {
            response = await (0, rxjs_1.firstValueFrom)(this.http.get(url, {
                headers: {
                    Authorization: `Bearer ${configuration.token}`,
                    Store: "598",
                },
                responseType: "arraybuffer",
                timeout: this.settings.requestTimeoutMs,
                maxRedirects: 0,
                maxContentLength: this.settings.maxImageBytes,
                maxBodyLength: this.settings.maxImageBytes,
                validateStatus: () => true,
            }));
        }
        catch (error) {
            throw this.externalRequestError(error);
        }
        if (response.status === 401 || response.status === 403) {
            throw new common_1.BadGatewayException({
                code: "product_image_external_auth_failed",
                message: "Imagem indisponível.",
            });
        }
        if (response.status === 404) {
            throw new common_1.NotFoundException({
                code: "product_image_not_found",
                message: "Imagem indisponível.",
            });
        }
        if (response.status < 200 || response.status >= 300) {
            throw new common_1.BadGatewayException({
                code: "product_image_download_failed",
                message: "Imagem indisponível.",
            });
        }
        const contentType = String(response.headers["content-type"] ?? "")
            .split(";", 1)[0]
            .trim()
            .toLowerCase();
        const contents = Buffer.from(response.data);
        try {
            return await this.storage.persist(imageHash, contentType, contents);
        }
        catch (error) {
            if (error instanceof display_product_image_storage_1.ProductImageStorageError)
                throw error;
            throw new display_product_image_storage_1.ProductImageStorageError("product_image_storage_write_failed", "Não foi possível persistir a imagem do produto.");
        }
    }
    toImageFile(cache) {
        return {
            absolutePath: this.storage.resolve(cache.storageKey),
            mimeType: cache.mimeType,
            sizeBytes: cache.sizeBytes,
            imageHash: cache.imageHash,
            etag: `"${cache.imageHash}"`,
            clientCacheSeconds: this.settings.clientCacheSeconds,
        };
    }
    isFresh(lastVerifiedAt) {
        return Date.now() - lastVerifiedAt.getTime() <= this.settings.cacheTtlMs;
    }
    validateBaseUrl(value) {
        try {
            const url = new URL(value);
            if (!["http:", "https:"].includes(url.protocol) ||
                url.username ||
                url.password) {
                throw new Error("invalid URL");
            }
        }
        catch {
            throw new common_1.ServiceUnavailableException({
                code: "product_image_configuration_invalid",
                message: "Imagem indisponível.",
            });
        }
    }
    buildUrl(baseUrl, path) {
        const base = new URL(baseUrl);
        base.search = "";
        base.hash = "";
        base.pathname = `${base.pathname.replace(/\/+$/, "")}/${path}`;
        return base.toString();
    }
    externalRequestError(error) {
        if ((0, axios_2.isAxiosError)(error) && error.code === "ECONNABORTED") {
            return new common_1.GatewayTimeoutException({
                code: "product_image_external_timeout",
                message: "Imagem indisponível.",
            });
        }
        return new common_1.ServiceUnavailableException({
            code: "product_image_external_unavailable",
            message: "Imagem indisponível.",
        });
    }
    canUseStaleCache(error) {
        return (error instanceof common_1.ServiceUnavailableException ||
            error instanceof common_1.GatewayTimeoutException ||
            error instanceof common_1.BadGatewayException);
    }
    logResolutionFailure(storeId, productId, error) {
        const code = error instanceof display_product_image_storage_1.ProductImageStorageError
            ? "storage"
            : error instanceof common_1.NotFoundException
                ? "not_found"
                : "external";
        this.logger.warn(`Imagem de produto indisponível (loja=${storeId}, produto=${productId}, tipo=${code}).`);
    }
};
exports.DisplayProductImageService = DisplayProductImageService;
exports.DisplayProductImageService = DisplayProductImageService = DisplayProductImageService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        pg_service_1.PgService,
        axios_1.HttpService,
        display_product_image_storage_1.DisplayProductImageStorage,
        config_1.ConfigService])
], DisplayProductImageService);
//# sourceMappingURL=display-product-image.service.js.map