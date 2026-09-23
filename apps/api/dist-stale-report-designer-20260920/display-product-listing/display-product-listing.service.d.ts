import { PrismaService } from "src/db/prisma/prisma.service";
import { PgService } from "src/db/pg/pg.service";
import { CreateProductListingDto } from "./dto/create-product-listing.dto";
import { ListMerchandisingQueryDto } from "./dto/merchandising.query.dto";
import { ListProductListingsQueryDto } from "./dto/list-product-listings.query.dto";
import { ProductListingItemsBatchDto, UpdateProductListingHighlightDto } from "./dto/product-listing-items.dto";
import { ProductFilterDto } from "./dto/product-filter.dto";
import { SearchDisplayProductsQueryDto } from "./dto/search-products.query.dto";
import { UpdateProductListingDto } from "./dto/update-product-listing.dto";
import { DisplayProductImageService } from "./display-product-image.service";
import { DisplayProductSnapshotService } from "./display-product-snapshot.service";
export declare class DisplayProductListingService {
    private readonly prisma;
    private readonly pg;
    private readonly productImages;
    private readonly snapshots;
    constructor(prisma: PrismaService, pg: PgService, productImages: DisplayProductImageService, snapshots: DisplayProductSnapshotService);
    list(query: ListProductListingsQueryDto): Promise<{
        items: {
            id: string;
            storeId: number;
            store: unknown;
            description: string;
            status: import(".prisma/client").$Enums.DisplayProductListingStatus;
            productCount: number;
            createdAt: Date;
            updatedAt: Date;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    create(dto: CreateProductListingDto): Promise<{
        id: string;
        storeId: number;
        store: unknown;
        description: string;
        status: import(".prisma/client").$Enums.DisplayProductListingStatus;
        productCount: number;
        createdAt: Date;
        updatedAt: Date;
    }>;
    get(listingId: string, includeProducts?: boolean): Promise<{
        id: string;
        storeId: number;
        store: unknown;
        description: string;
        status: import(".prisma/client").$Enums.DisplayProductListingStatus;
        productCount: number;
        createdAt: Date;
        updatedAt: Date;
    } | {
        id: string;
        storeId: number;
        store: {
            id: number;
            description: string;
            storeName: string;
            activeStatus: boolean;
        };
        description: string;
        status: import(".prisma/client").$Enums.DisplayProductListingStatus;
        createdAt: Date;
        updatedAt: Date;
        productCount: number;
        products: ({
            idProduto: number;
            descricaoCompleta: string;
            descricaoLojaVirtual: string;
            codigoBarras: string;
            precoNormal: string;
            precoOferta: string;
            precoConnect: string;
            merchandising: {
                level: number;
                code: number | null;
                description: string | null;
            }[];
            merchandisingPath: string;
            selected: boolean;
            highlight: boolean;
            availableForStore: boolean;
        } | {
            idProduto: number;
            selected: boolean;
            highlight: boolean;
            availableForStore: boolean;
        })[];
    }>;
    update(listingId: string, dto: UpdateProductListingDto): Promise<{
        id: string;
        storeId: number;
        store: unknown;
        description: string;
        status: import(".prisma/client").$Enums.DisplayProductListingStatus;
        productCount: number;
        createdAt: Date;
        updatedAt: Date;
    }>;
    remove(listingId: string): Promise<{
        id: string;
        deleted: true;
    }>;
    searchProducts(query: SearchDisplayProductsQueryDto): Promise<{
        items: {
            idProduto: number;
            descricaoCompleta: string;
            descricaoLojaVirtual: string;
            codigoBarras: string;
            precoNormal: string;
            precoOferta: string;
            precoConnect: string;
            merchandising: {
                level: number;
                code: number | null;
                description: string | null;
            }[];
            merchandisingPath: string;
            selected: boolean;
            highlight: boolean;
            availableForStore: boolean;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    addProducts(listingId: string, dto: ProductListingItemsBatchDto): Promise<{
        requested: number;
        added: number;
        alreadySelected: number;
    }>;
    removeProducts(listingId: string, dto: ProductListingItemsBatchDto): Promise<{
        requested: number;
        removed: number;
    }>;
    updateHighlight(listingId: string, productId: number, dto: UpdateProductListingHighlightDto): Promise<{
        listingId: string;
        productId: number;
        highlight: boolean;
    }>;
    selectFiltered(listingId: string, filters: ProductFilterDto): Promise<{
        matched: number;
        added: number;
        alreadySelected: number;
    }>;
    listMerchandising(query: ListMerchandisingQueryDto): Promise<{
        level: number;
        parentPath: number[];
        items: {
            code: number;
            description: string;
            path: string;
        }[];
    }>;
    private findProductsByIds;
    private findAvailableProductIds;
    private findFilteredProductIds;
    private getListingStore;
    private assertStoreExists;
    private toListingSummary;
    private toProduct;
    private listingNotFound;
    private chunk;
}
