import { DisplayMediaStorage } from "src/display-media/display-media.storage";
import { DisplayProductImageService } from "src/display-product-listing/display-product-image.service";
import { DisplayProductSnapshotService } from "src/display-product-listing/display-product-snapshot.service";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayPrincipal } from "./display-auth.types";
export declare class DisplayContentService {
    private readonly prisma;
    private readonly storage;
    private readonly productSnapshots;
    private readonly productImages;
    constructor(prisma: PrismaService, storage: DisplayMediaStorage, productSnapshots: DisplayProductSnapshotService, productImages: DisplayProductImageService);
    getManifest(principal: DisplayPrincipal, currentRevision?: string, currentProductsRevision?: string): Promise<{
        displayId: string;
        revision: number;
        timeZone: string;
        serverTime: string;
        upToDate: true;
        productsRevision: string;
        productsAvailable: boolean;
        productsGeneratedAt?: undefined;
        productListings?: undefined;
        playlists?: undefined;
    } | {
        displayId: string;
        revision: number;
        timeZone: string;
        serverTime: string;
        upToDate: false;
        productsRevision: string;
        productsGeneratedAt: string;
        productsAvailable: boolean;
        productListings: (import("src/display-product-listing/display-product-snapshot.service").ProductListingSnapshot & {
            assignmentId: string;
            order: number;
            active: true;
        })[];
        playlists: {
            assignmentId: string;
            playlistId: string;
            title: string;
            order: number;
            active: boolean;
            defaultDisplaySeconds: number;
            schedule: {
                type: import(".prisma/client").$Enums.DisplayPlaylistScheduleType;
                specificStartLocal: string;
                specificEndLocal: string;
                weekdays: number[];
                dailyStartTime: string;
                dailyEndTime: string;
                validFromLocalDate: string;
                validUntilLocalDate: string;
            };
            items: {
                itemId: string;
                order: number;
                media: {
                    id: string;
                    originalName: string;
                    type: import(".prisma/client").$Enums.DisplayMediaType;
                    mimeType: string;
                    sizeBytes: number;
                    sha256: string;
                    widthPixels: number;
                    heightPixels: number;
                    durationSeconds: number;
                    downloadUrl: string;
                };
            }[];
        }[];
    }>;
    getProductImageFile(principal: DisplayPrincipal, listingId: string, productId: number, imageHash: string): Promise<import("src/display-product-listing/display-product-image.service").ProductImageFile>;
    getMediaFile(principal: DisplayPrincipal, mediaId: string): Promise<{
        absolutePath: string;
        originalName: string;
        mimeType: string;
        sha256: string;
    }>;
    private invalidCredential;
}
