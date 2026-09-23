import { DisplayProductListingStatus } from "@prisma/client";
export declare class CreateProductListingDto {
    storeId: number;
    description: string;
    status: DisplayProductListingStatus;
}
