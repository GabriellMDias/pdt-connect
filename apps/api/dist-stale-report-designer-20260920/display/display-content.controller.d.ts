import type { Response } from "express";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayContentService } from "./display-content.service";
export declare class DisplayContentController {
    private readonly service;
    constructor(service: DisplayContentService);
    manifest(req: {
        display: DisplayPrincipal;
    }, revision?: string, productsRevision?: string): Promise<{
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
        productListings: (import("../display-product-listing/display-product-snapshot.service").ProductListingSnapshot & {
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
    media(req: {
        display: DisplayPrincipal;
    }, mediaId: string, response: Response): Promise<void>;
    productImage(request: {
        display: DisplayPrincipal;
        headers: Record<string, string | string[] | undefined>;
    }, listingId: string, productId: number, imageHash: string, response: Response): Promise<void>;
}
