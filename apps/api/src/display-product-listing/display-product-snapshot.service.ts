import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "crypto";
import { DisplayProductListingStatus } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import {
  buildProductSearchQueries,
  type ProductSearchRow,
} from "./display-product-query";
import { DisplayProductImageService } from "./display-product-image.service";
import {
  getDisplayProductSnapshotConfig,
  type DisplayProductSnapshotConfig,
} from "./display-product-snapshot.config";

export type DisplayProductSnapshotProduct = {
  idProduto: number;
  descricaoLojaVirtual: string | null;
  descricaoCompleta: string;
  descricao: string;
  codigoBarras: string;
  precoNormal: string | null;
  precoOferta: string | null;
  precoConnect: string | null;
  emOferta: boolean;
  destaque: boolean;
  possuiImagem: boolean;
  imghash: string | null;
  imageDownloadUrl: string | null;
  imageSizeBytes: number | null;
  imageMimeType: string | null;
};

export type ProductListingSnapshot = {
  id: string;
  description: string;
  store: {
    id: number;
    description: string | null;
    storeName: string | null;
  };
  status: DisplayProductListingStatus;
  revision: string;
  generatedAt: string;
  products: DisplayProductSnapshotProduct[];
};

export type DisplayProductSnapshot = {
  revision: string;
  generatedAt: string;
  listings: Array<
    ProductListingSnapshot & {
      assignmentId: string;
      order: number;
      active: true;
    }
  >;
};

type CachedSnapshot = {
  expiresAt: number;
  value: ProductListingSnapshot;
};

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value;
}

export function stableSnapshotHash(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(stableValue(value)))
    .digest("hex");
}

export function buildProductListingSnapshotRevision(input: {
  id: string;
  description: string;
  store: {
    id: number;
    description: string | null;
    storeName: string | null;
  };
  status: DisplayProductListingStatus;
  products: DisplayProductSnapshotProduct[];
}): string {
  return stableSnapshotHash(input);
}

@Injectable()
export class DisplayProductSnapshotService {
  private readonly settings: DisplayProductSnapshotConfig;
  private readonly cache = new Map<string, CachedSnapshot>();
  private readonly inFlight = new Map<
    string,
    Promise<ProductListingSnapshot>
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly pg: PgService,
    private readonly productImages: DisplayProductImageService,
    config: ConfigService,
  ) {
    this.settings = getDisplayProductSnapshotConfig(config);
  }

  invalidate(listingId: string): void {
    this.cache.delete(listingId);
  }

  async getDisplaySnapshot(displayId: string): Promise<DisplayProductSnapshot> {
    const assignments =
      await this.prisma.displayProductListingAssignment.findMany({
        where: {
          displayId,
          active: true,
          listing: { status: DisplayProductListingStatus.ACTIVE },
        },
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          listingId: true,
        },
      });

    const snapshots = await Promise.all(
      assignments.map((assignment) =>
        this.getListingSnapshot(assignment.listingId),
      ),
    );
    const listings = snapshots.map((snapshot, index) => ({
      ...snapshot,
      assignmentId: assignments[index].id,
      order: assignments[index].position,
      active: true as const,
    }));
    const generatedAt = new Date().toISOString();
    return {
      revision: stableSnapshotHash(
        listings.map((listing) => ({
          assignmentId: listing.assignmentId,
          order: listing.order,
          active: listing.active,
          listingId: listing.id,
          listingRevision: listing.revision,
        })),
      ),
      generatedAt,
      listings,
    };
  }

  async getListingSnapshot(listingId: string): Promise<ProductListingSnapshot> {
    const cached = this.cache.get(listingId);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = this.inFlight.get(listingId);
    if (pending) return pending;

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

  private async buildListingSnapshot(
    listingId: string,
  ): Promise<ProductListingSnapshot> {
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
    const availableItems = listing.products.filter((item) =>
      rowsById.has(item.productId),
    );
    const images = await this.mapWithConcurrency(
      availableItems,
      this.settings.imageResolutionConcurrency,
      async (item) => {
        try {
          return await this.productImages.getProductImageForStore(
            listing.storeId,
            item.productId,
          );
        } catch {
          return null;
        }
      },
    );

    const products = availableItems.map((item, index) => {
      const row = rowsById.get(item.productId)!;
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
      } satisfies DisplayProductSnapshotProduct;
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

  private async findProducts(storeId: number, productIds: number[]) {
    if (productIds.length === 0) return [];
    const query = buildProductSearchQueries(
      { storeId, productIds },
      1,
      productIds.length,
    );
    const result = await this.pg.query<ProductSearchRow>(
      query.dataSql,
      query.dataParameters,
    );
    return result.rows;
  }

  private safeSize(size: bigint): number | null {
    const value = Number(size);
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  private async mapWithConcurrency<T, R>(
    items: T[],
    concurrency: number,
    mapper: (item: T) => Promise<R>,
  ): Promise<R[]> {
    const results = new Array<R>(items.length);
    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await mapper(items[index]);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, () =>
        worker(),
      ),
    );
    return results;
  }
}
