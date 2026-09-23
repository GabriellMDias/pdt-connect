import { ConfigService } from "@nestjs/config";
import { DisplayProductListingStatus } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { DisplayProductImageService } from "./display-product-image.service";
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
    listings: Array<ProductListingSnapshot & {
        assignmentId: string;
        order: number;
        active: true;
    }>;
};
export declare function stableSnapshotHash(value: unknown): string;
export declare function buildProductListingSnapshotRevision(input: {
    id: string;
    description: string;
    store: {
        id: number;
        description: string | null;
        storeName: string | null;
    };
    status: DisplayProductListingStatus;
    products: DisplayProductSnapshotProduct[];
}): string;
export declare class DisplayProductSnapshotService {
    private readonly prisma;
    private readonly pg;
    private readonly productImages;
    private readonly settings;
    private readonly cache;
    private readonly inFlight;
    constructor(prisma: PrismaService, pg: PgService, productImages: DisplayProductImageService, config: ConfigService);
    invalidate(listingId: string): void;
    getDisplaySnapshot(displayId: string): Promise<DisplayProductSnapshot>;
    getListingSnapshot(listingId: string): Promise<ProductListingSnapshot>;
    private buildListingSnapshot;
    private findProducts;
    private safeSize;
    private mapWithConcurrency;
}
