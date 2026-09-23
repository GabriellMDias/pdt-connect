import { DisplayMediaType } from "@prisma/client";
export declare class ListDisplayMediaQueryDto {
    type?: DisplayMediaType;
    page: number;
    pageSize: number;
}
