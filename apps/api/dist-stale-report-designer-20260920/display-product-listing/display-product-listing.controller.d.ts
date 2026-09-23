import type { Request, Response } from "express";
import { CreateProductListingDto } from "./dto/create-product-listing.dto";
import { GetProductListingQueryDto } from "./dto/get-product-listing.query.dto";
import { ListMerchandisingQueryDto } from "./dto/merchandising.query.dto";
import { ListProductListingsQueryDto } from "./dto/list-product-listings.query.dto";
import { ProductListingItemsBatchDto, UpdateProductListingHighlightDto } from "./dto/product-listing-items.dto";
import { ProductFilterDto } from "./dto/product-filter.dto";
import { SearchDisplayProductsQueryDto } from "./dto/search-products.query.dto";
import { UpdateProductListingDto } from "./dto/update-product-listing.dto";
import { DisplayProductListingService } from "./display-product-listing.service";
import { DisplayProductImageService } from "./display-product-image.service";
export declare class DisplayProductListingController {
    private readonly service;
    private readonly productImages;
    constructor(service: DisplayProductListingService, productImages: DisplayProductImageService);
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
    listMerchandising(query: ListMerchandisingQueryDto): Promise<{
        level: number;
        parentPath: number[];
        items: {
            code: number;
            description: string;
            path: string;
        }[];
    }>;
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
    get(listingId: string, query: GetProductListingQueryDto): Promise<{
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
    getProductImage(listingId: string, productId: number, request: Request, response: Response): Promise<void>;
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
    addProducts(listingId: string, dto: ProductListingItemsBatchDto): Promise<{
        requested: number;
        added: number;
        alreadySelected: number;
    }>;
    removeProducts(listingId: string, dto: ProductListingItemsBatchDto): Promise<{
        requested: number;
        removed: number;
    }>;
    selectFiltered(listingId: string, filters: ProductFilterDto): Promise<{
        matched: number;
        added: number;
        alreadySelected: number;
    }>;
    updateHighlight(listingId: string, productId: number, dto: UpdateProductListingHighlightDto): Promise<{
        listingId: string;
        productId: number;
        highlight: boolean;
    }>;
}
