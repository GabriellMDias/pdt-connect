import type { Response } from "express";
import { DisplayMediaType } from "@prisma/client";
import { DisplayMediaService } from "./display-media.service";
import { DisplayMediaStorage } from "./display-media.storage";
import { AddDisplayMediaPlaylistItemDto } from "./dto/add-display-media-playlist-item.dto";
import { CreateDisplayMediaPlaylistDto } from "./dto/create-display-media-playlist.dto";
import { ListDisplayMediaPlaylistsQueryDto } from "./dto/list-display-media-playlists.query.dto";
import { ListDisplayMediaQueryDto } from "./dto/list-display-media.query.dto";
import { ReorderDisplayMediaPlaylistItemsDto } from "./dto/reorder-display-media-playlist-items.dto";
import { UpdateDisplayMediaPlaylistDto } from "./dto/update-display-media-playlist.dto";
export declare class DisplayMediaController {
    private readonly service;
    private readonly storage;
    constructor(service: DisplayMediaService, storage: DisplayMediaStorage);
    uploadImage(file: Express.Multer.File | undefined): Promise<{
        sizeBytes: string;
        id: string;
        originalName: string;
        type: DisplayMediaType;
        mimeType: string;
        sha256: string;
        storageKey: string;
        widthPixels: number | null;
        heightPixels: number | null;
        durationSeconds: number | null;
        createdAt: Date;
    }>;
    uploadVideo(file: Express.Multer.File | undefined): Promise<{
        sizeBytes: string;
        id: string;
        originalName: string;
        type: DisplayMediaType;
        mimeType: string;
        sha256: string;
        storageKey: string;
        widthPixels: number | null;
        heightPixels: number | null;
        durationSeconds: number | null;
        createdAt: Date;
    }>;
    listMedia(query: ListDisplayMediaQueryDto): Promise<{
        items: {
            sizeBytes: string;
            id: string;
            originalName: string;
            type: DisplayMediaType;
            mimeType: string;
            sha256: string;
            storageKey: string;
            widthPixels: number | null;
            heightPixels: number | null;
            durationSeconds: number | null;
            createdAt: Date;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    getMediaContent(mediaId: string, response: Response): Promise<void>;
    createPlaylist(dto: CreateDisplayMediaPlaylistDto): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    listPlaylists(query: ListDisplayMediaPlaylistsQueryDto): Promise<{
        items: {
            id: string;
            title: string;
            defaultDisplaySeconds: number;
            itemCount: number;
            createdAt: Date;
            updatedAt: Date;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    getPlaylist(playlistId: string): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    updatePlaylist(playlistId: string, dto: UpdateDisplayMediaPlaylistDto): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    deletePlaylist(playlistId: string): Promise<{
        id: string;
        title: string;
        deleted: true;
    }>;
    addPlaylistItem(playlistId: string, dto: AddDisplayMediaPlaylistItemDto): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    removePlaylistItem(playlistId: string, itemId: string): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    reorderPlaylistItems(playlistId: string, dto: ReorderDisplayMediaPlaylistItemsDto): Promise<{
        id: string;
        title: string;
        defaultDisplaySeconds: number;
        createdAt: Date;
        updatedAt: Date;
        items: {
            id: string;
            position: number;
            createdAt: Date;
            media: {
                sizeBytes: string;
                id: string;
                originalName: string;
                type: DisplayMediaType;
                mimeType: string;
                sha256: string;
                storageKey: string;
                widthPixels: number | null;
                heightPixels: number | null;
                durationSeconds: number | null;
                createdAt: Date;
            };
        }[];
    }>;
    private upload;
}
