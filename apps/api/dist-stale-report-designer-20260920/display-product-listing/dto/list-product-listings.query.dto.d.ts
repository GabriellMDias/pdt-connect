import { DisplayProductListingStatus } from "@prisma/client";
export declare class ListProductListingsQueryDto {
    storeId?: number;
    status?: DisplayProductListingStatus;
    description?: string;
    page: number;
    pageSize: number;
}
