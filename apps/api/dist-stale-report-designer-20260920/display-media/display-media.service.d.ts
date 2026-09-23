import { DisplayMediaType } from "@prisma/client";
import { PrismaService } from "src/db/prisma/prisma.service";
import { AddDisplayMediaPlaylistItemDto } from "./dto/add-display-media-playlist-item.dto";
import { CreateDisplayMediaPlaylistDto } from "./dto/create-display-media-playlist.dto";
import { ListDisplayMediaPlaylistsQueryDto } from "./dto/list-display-media-playlists.query.dto";
import { ListDisplayMediaQueryDto } from "./dto/list-display-media.query.dto";
import { ReorderDisplayMediaPlaylistItemsDto } from "./dto/reorder-display-media-playlist-items.dto";
import { UpdateDisplayMediaPlaylistDto } from "./dto/update-display-media-playlist.dto";
import { DisplayMediaStorage } from "./display-media.storage";
export declare class DisplayMediaService {
    private readonly prisma;
    private readonly storage;
    constructor(prisma: PrismaService, storage: DisplayMediaStorage);
    upload(file: Express.Multer.File | undefined, type: DisplayMediaType): Promise<{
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
    getMediaFile(mediaId: string): Promise<{
        absolutePath: string;
        originalName: string;
        mimeType: string;
    }>;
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
    private lockPlaylist;
    private assertPlaylistExists;
    private replacePositions;
    private touchPlaylist;
    private bumpAssignedDisplays;
    private getPlaylistWithClient;
    private toPlaylist;
    private toMedia;
    private playlistNotFound;
    private rethrowPlaylistNotFound;
}
