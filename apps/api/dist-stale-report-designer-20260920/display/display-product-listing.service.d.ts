import { PrismaService } from "src/db/prisma/prisma.service";
import { CreateDisplayProductListingAssignmentDto } from "./dto/create-display-product-listing-assignment.dto";
import { ListAvailableDisplayProductListingsQueryDto } from "./dto/list-available-display-product-listings.query.dto";
import { ReorderDisplayProductListingAssignmentsDto } from "./dto/reorder-display-product-listing-assignments.dto";
import { ToggleDisplayProductListingAssignmentDto } from "./dto/toggle-display-product-listing-assignment.dto";
export declare class DisplayProductListingAssignmentService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    list(displayId: string): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            listing: {
                id: string;
                storeId: number;
                description: string;
                status: import(".prisma/client").$Enums.DisplayProductListingStatus;
                productCount: number;
                highlightCount: number;
                store: {
                    id: number;
                    description: string;
                    storeName: string;
                    activeStatus: boolean;
                };
            };
        }[];
    }>;
    listAvailable(displayId: string, query: ListAvailableDisplayProductListingsQueryDto): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            storeId: number;
            description: string;
            status: import(".prisma/client").$Enums.DisplayProductListingStatus;
            productCount: number;
            store: {
                id: number;
                description: string;
                storeName: string;
                activeStatus: boolean;
            };
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    create(displayId: string, dto: CreateDisplayProductListingAssignmentDto): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            listing: {
                id: string;
                storeId: number;
                description: string;
                status: import(".prisma/client").$Enums.DisplayProductListingStatus;
                productCount: number;
                highlightCount: number;
                store: {
                    id: number;
                    description: string;
                    storeName: string;
                    activeStatus: boolean;
                };
            };
        }[];
    }>;
    toggle(displayId: string, assignmentId: string, dto: ToggleDisplayProductListingAssignmentDto): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            listing: {
                id: string;
                storeId: number;
                description: string;
                status: import(".prisma/client").$Enums.DisplayProductListingStatus;
                productCount: number;
                highlightCount: number;
                store: {
                    id: number;
                    description: string;
                    storeName: string;
                    activeStatus: boolean;
                };
            };
        }[];
    }>;
    remove(displayId: string, assignmentId: string): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            listing: {
                id: string;
                storeId: number;
                description: string;
                status: import(".prisma/client").$Enums.DisplayProductListingStatus;
                productCount: number;
                highlightCount: number;
                store: {
                    id: number;
                    description: string;
                    storeName: string;
                    activeStatus: boolean;
                };
            };
        }[];
    }>;
    reorder(displayId: string, dto: ReorderDisplayProductListingAssignmentsDto): Promise<{
        displayId: string;
        displayStoreId: number;
        items: {
            id: string;
            position: number;
            active: boolean;
            createdAt: Date;
            updatedAt: Date;
            listing: {
                id: string;
                storeId: number;
                description: string;
                status: import(".prisma/client").$Enums.DisplayProductListingStatus;
                productCount: number;
                highlightCount: number;
                store: {
                    id: number;
                    description: string;
                    storeName: string;
                    activeStatus: boolean;
                };
            };
        }[];
    }>;
    private countHighlights;
    private assertDisplayExists;
    private lockDisplay;
    private replacePositions;
    private toAssignment;
    private toAvailableListing;
    private displayNotFound;
    private listingNotFound;
    private assignmentNotFound;
}
