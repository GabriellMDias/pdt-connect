import { ProductFilterDto } from "./product-filter.dto";
export declare class SearchDisplayProductsQueryDto extends ProductFilterDto {
    listingId?: string;
    selectedOnly?: boolean;
    page: number;
    pageSize: number;
}
