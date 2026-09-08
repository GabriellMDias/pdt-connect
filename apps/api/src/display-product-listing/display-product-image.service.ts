import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import type { DisplayProductImageCache } from "@prisma/client";
import { isAxiosError } from "axios";
import { firstValueFrom } from "rxjs";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import {
  buildProductSearchQueries,
  type ProductSearchRow,
} from "./display-product-query";
import {
  type DisplayProductImageConfig,
  getDisplayProductImageConfig,
} from "./display-product-image.config";
import {
  DisplayProductImageStorage,
  ProductImageStorageError,
  type StoredProductImage,
} from "./display-product-image.storage";

type MobilesimConfigurationRow = {
  baseUrl: string;
  token: string;
};

type ProductDetailsResponse = {
  cod?: number;
  return?: {
    product?: {
      imghash?: unknown;
    };
  };
};

export type ProductImageFile = {
  absolutePath: string;
  mimeType: string;
  sizeBytes: bigint;
  imageHash: string;
  etag: string;
  clientCacheSeconds: number;
};

@Injectable()
export class DisplayProductImageService {
  private readonly logger = new Logger(DisplayProductImageService.name);
  private readonly settings: DisplayProductImageConfig;
  private readonly inFlight = new Map<string, Promise<ProductImageFile>>();
  private readonly downloads = new Map<string, Promise<StoredProductImage>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pg: PgService,
    private readonly http: HttpService,
    private readonly storage: DisplayProductImageStorage,
    config: ConfigService,
  ) {
    this.settings = getDisplayProductImageConfig(config);
  }

  async getProductImage(
    listingId: string,
    productId: number,
  ): Promise<ProductImageFile> {
    const listing = await this.prisma.displayProductListing.findUnique({
      where: { id: listingId },
      select: { storeId: true },
    });
    if (!listing) {
      throw new NotFoundException({
        code: "display_product_listing_not_found",
        message: "Listagem de produtos não encontrada.",
      });
    }

    return this.getProductImageForStore(listing.storeId, productId);
  }

  async getProductImageForStore(
    storeId: number,
    productId: number,
  ): Promise<ProductImageFile> {
    const requestKey = `${storeId}:${productId}`;
    const pending = this.inFlight.get(requestKey);
    if (pending) return pending;

    const request = this.resolveProductImage(storeId, productId).finally(() =>
      this.inFlight.delete(requestKey),
    );
    this.inFlight.set(requestKey, request);
    return request;
  }

  async getProductImageVersion(
    storeId: number,
    productId: number,
    expectedImageHash: string,
  ): Promise<ProductImageFile> {
    const normalizedHash = expectedImageHash.trim().toLowerCase();
    if (!/^[a-f0-9]{32,128}$/.test(normalizedHash)) {
      throw new NotFoundException({
        code: "product_image_version_not_found",
        message: "Imagem indisponível.",
      });
    }
    const cached = await this.prisma.displayProductImageCache.findUnique({
      where: { storeId_productId: { storeId, productId } },
    });
    if (
      cached?.imageHash === normalizedHash &&
      (await this.storage.isAvailable(cached.storageKey, cached.sizeBytes))
    ) {
      return this.toImageFile(cached);
    }

    const resolved = await this.getProductImageForStore(storeId, productId);
    if (resolved.imageHash !== normalizedHash) {
      throw new NotFoundException({
        code: "product_image_version_not_found",
        message: "Imagem indisponível.",
      });
    }
    return resolved;
  }

  private async resolveProductImage(
    storeId: number,
    productId: number,
  ): Promise<ProductImageFile> {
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
    } catch (error) {
      if (cache && cacheAvailable && this.canUseStaleCache(error)) {
        this.logger.warn(
          `Falha ao revalidar imagem; cache anterior preservado (loja=${storeId}, produto=${productId}).`,
        );
        return this.toImageFile(cache);
      }
      this.logResolutionFailure(storeId, productId, error);
      throw error;
    }
  }

  private async resolveProductEan(
    storeId: number,
    productId: number,
  ): Promise<string> {
    const built = buildProductSearchQueries(
      { storeId, productIds: [productId] },
      1,
      1,
    );
    const result = await this.pg.query<ProductSearchRow>(
      built.dataSql,
      built.dataParameters,
    );
    const ean = String(result.rows[0]?.codigoBarras ?? "").trim();
    if (!ean) {
      throw new NotFoundException({
        code: "product_image_ean_unavailable",
        message: "Imagem indisponível.",
      });
    }
    return ean;
  }

  private async loadMobilesimConfiguration(
    storeId: number,
  ): Promise<MobilesimConfigurationRow> {
    const result = await this.pg.query<MobilesimConfigurationRow>(
      `
        SELECT
          BTRIM(baseurl)::text AS "baseUrl",
          BTRIM(token)::text AS token
        FROM connect.configuracao
        WHERE id_loja = $1::int
          AND NULLIF(BTRIM(baseurl), '') IS NOT NULL
          AND NULLIF(BTRIM(token), '') IS NOT NULL
        LIMIT 1
      `,
      [storeId],
    );
    const configuration = result.rows[0];
    if (!configuration?.baseUrl || !configuration.token) {
      throw new ServiceUnavailableException({
        code: "product_image_configuration_unavailable",
        message: "Imagem indisponível.",
      });
    }
    this.validateBaseUrl(configuration.baseUrl);
    return configuration;
  }

  private async fetchImageHash(
    configuration: MobilesimConfigurationRow,
    ean: string,
  ): Promise<string> {
    const url = this.buildUrl(
      configuration.baseUrl,
      `user/v1.02/productdetails/${encodeURIComponent(ean)}`,
    );
    let response;
    try {
      response = await firstValueFrom(
        this.http.get<ProductDetailsResponse>(url, {
          headers: {
            Authorization: `Bearer ${configuration.token}`,
            Store: "598",
            Isu: "0",
          },
          timeout: this.settings.requestTimeoutMs,
          maxRedirects: 0,
          validateStatus: () => true,
        }),
      );
    } catch (error) {
      throw this.externalRequestError(error);
    }

    if (response.status === 401 || response.status === 403) {
      throw new BadGatewayException({
        code: "product_image_external_auth_failed",
        message: "Imagem indisponível.",
      });
    }
    if (response.status === 404) {
      throw new NotFoundException({
        code: "product_image_not_found",
        message: "Imagem indisponível.",
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new BadGatewayException({
        code: "product_image_external_request_failed",
        message: "Imagem indisponível.",
      });
    }

    if (response.data?.cod !== 100 || !response.data?.return?.product) {
      throw new BadGatewayException({
        code: "product_image_invalid_details_response",
        message: "Imagem indisponível.",
      });
    }
    const imageHash = response.data.return.product.imghash;
    if (typeof imageHash !== "string" || !imageHash.trim()) {
      throw new NotFoundException({
        code: "product_image_hash_unavailable",
        message: "Imagem indisponível.",
      });
    }
    const normalizedHash = imageHash.trim().toLowerCase();
    if (!/^[a-f0-9]{32,128}$/.test(normalizedHash)) {
      throw new NotFoundException({
        code: "product_image_hash_unavailable",
        message: "Imagem indisponível.",
      });
    }
    return normalizedHash;
  }

  private async reuseOrDownload(
    configuration: MobilesimConfigurationRow,
    imageHash: string,
  ): Promise<StoredProductImage> {
    const existing = await this.prisma.displayProductImageCache.findFirst({
      where: { imageHash },
      orderBy: { obtainedAt: "desc" },
    });
    if (
      existing &&
      (await this.storage.isAvailable(existing.storageKey, existing.sizeBytes))
    ) {
      return {
        storageKey: existing.storageKey,
        absolutePath: this.storage.resolve(existing.storageKey),
        mimeType: existing.mimeType,
        sizeBytes: existing.sizeBytes,
      };
    }

    const pending = this.downloads.get(imageHash);
    if (pending) return pending;
    const download = this.downloadImage(configuration, imageHash).finally(() =>
      this.downloads.delete(imageHash),
    );
    this.downloads.set(imageHash, download);
    return download;
  }

  private async downloadImage(
    configuration: MobilesimConfigurationRow,
    imageHash: string,
  ): Promise<StoredProductImage> {
    const url = this.buildUrl(
      configuration.baseUrl,
      `services/v1.00/image/${encodeURIComponent(imageHash)}`,
    );
    let response;
    try {
      response = await firstValueFrom(
        this.http.get<ArrayBuffer>(url, {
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
        }),
      );
    } catch (error) {
      throw this.externalRequestError(error);
    }

    if (response.status === 401 || response.status === 403) {
      throw new BadGatewayException({
        code: "product_image_external_auth_failed",
        message: "Imagem indisponível.",
      });
    }
    if (response.status === 404) {
      throw new NotFoundException({
        code: "product_image_not_found",
        message: "Imagem indisponível.",
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new BadGatewayException({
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
    } catch (error) {
      if (error instanceof ProductImageStorageError) throw error;
      throw new ProductImageStorageError(
        "product_image_storage_write_failed",
        "Não foi possível persistir a imagem do produto.",
      );
    }
  }

  private toImageFile(cache: DisplayProductImageCache): ProductImageFile {
    return {
      absolutePath: this.storage.resolve(cache.storageKey),
      mimeType: cache.mimeType,
      sizeBytes: cache.sizeBytes,
      imageHash: cache.imageHash,
      etag: `"${cache.imageHash}"`,
      clientCacheSeconds: this.settings.clientCacheSeconds,
    };
  }

  private isFresh(lastVerifiedAt: Date): boolean {
    return Date.now() - lastVerifiedAt.getTime() <= this.settings.cacheTtlMs;
  }

  private validateBaseUrl(value: string): void {
    try {
      const url = new URL(value);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      ) {
        throw new Error("invalid URL");
      }
    } catch {
      throw new ServiceUnavailableException({
        code: "product_image_configuration_invalid",
        message: "Imagem indisponível.",
      });
    }
  }

  private buildUrl(baseUrl: string, path: string): string {
    const base = new URL(baseUrl);
    base.search = "";
    base.hash = "";
    base.pathname = `${base.pathname.replace(/\/+$/, "")}/${path}`;
    return base.toString();
  }

  private externalRequestError(error: unknown): Error {
    if (isAxiosError(error) && error.code === "ECONNABORTED") {
      return new GatewayTimeoutException({
        code: "product_image_external_timeout",
        message: "Imagem indisponível.",
      });
    }
    return new ServiceUnavailableException({
      code: "product_image_external_unavailable",
      message: "Imagem indisponível.",
    });
  }

  private canUseStaleCache(error: unknown): boolean {
    return (
      error instanceof ServiceUnavailableException ||
      error instanceof GatewayTimeoutException ||
      error instanceof BadGatewayException
    );
  }

  private logResolutionFailure(
    storeId: number,
    productId: number,
    error: unknown,
  ): void {
    const code =
      error instanceof ProductImageStorageError
        ? "storage"
        : error instanceof NotFoundException
          ? "not_found"
          : "external";
    this.logger.warn(
      `Imagem de produto indisponível (loja=${storeId}, produto=${productId}, tipo=${code}).`,
    );
  }
}
