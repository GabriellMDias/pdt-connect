import { DisplayProductListingStatus } from "@prisma/client";
export declare class UpdateProductListingDto {
    storeId?: number;
    description?: string;
    status?: DisplayProductListingStatus;
    clearProductsOnStoreChange?: boolean;
}
