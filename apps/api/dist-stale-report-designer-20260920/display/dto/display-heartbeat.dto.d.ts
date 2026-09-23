import { DisplayMediaType, DisplayPlayerState, DisplayScreenOrientation, DisplayWeatherState, DisplayUpdaterState } from "@prisma/client";
declare class DeviceTelemetryDto {
    manufacturer?: string | null;
    model?: string | null;
    androidVersion?: string | null;
}
declare class ApplicationTelemetryDto {
    version?: string | null;
    build?: string | null;
}
declare class ScreenTelemetryDto {
    widthPixels?: number | null;
    heightPixels?: number | null;
    resolution?: string | null;
    orientation?: DisplayScreenOrientation | null;
}
declare class StorageTelemetryDto {
    totalBytes?: number | null;
    availableBytes?: number | null;
    usedBytes?: number | null;
    appBytes?: number | null;
    imagesBytes?: number | null;
    videosBytes?: number | null;
    temporaryBytes?: number | null;
}
declare class MemoryTelemetryDto {
    totalBytes?: number | null;
    availableBytes?: number | null;
    lowMemory?: boolean | null;
}
declare class DisplayErrorTelemetryDto {
    code: string;
    message: string;
    occurredAt: string;
}
declare class ProductContentTelemetryDto {
    configuredRevision?: string | null;
    activeRevision?: string | null;
    storedListingCount: number;
    productCount: number;
    imageCount: number;
    imageBytes: number;
    pendingImageDownloads: number;
    pendingImageBytes: number;
    lastSuccessfulSyncAt?: string | null;
    lastError?: DisplayErrorTelemetryDto | null;
}
declare class ContentTelemetryDto {
    configuredRevision?: number | null;
    activeRevision?: number | null;
    lastSuccessfulSyncAt?: string | null;
    associatedPlaylistCount?: number | null;
    localPlaylistCount?: number | null;
    activePlaylistIds?: string[];
    nextScheduleChangeAt?: string | null;
    timeZone?: string | null;
    observedAt?: string | null;
    serverClockOffsetMs?: number | null;
    pendingDownloadCount?: number | null;
    pendingDownloadBytes?: number | null;
    insufficientStorage?: boolean | null;
    storageError?: string | null;
    lastDownloadError?: DisplayErrorTelemetryDto | null;
    localImageCount?: number | null;
    localVideoCount?: number | null;
    localMediaBytes?: number | null;
    products?: ProductContentTelemetryDto;
}
declare class PlayerItemTelemetryDto {
    playlistId: string;
    playlistTitle: string;
    mediaId: string;
    mediaName: string;
    mediaType: DisplayMediaType;
    occurredAt: string;
}
declare class PlayerErrorTelemetryDto extends DisplayErrorTelemetryDto {
    playlistId?: string | null;
    mediaId?: string | null;
}
declare class ProductPageTelemetryDto {
    listingId: string;
    listingDescription: string;
    page: number;
    totalPages: number;
    productIds: number[];
    highlightedProductId?: number | null;
    occurredAt: string;
}
declare class PlayerTelemetryDto {
    state: DisplayPlayerState;
    current?: PlayerItemTelemetryDto | null;
    products?: ProductPageTelemetryDto | null;
    lastSuccessfulItem?: PlayerItemTelemetryDto | null;
    lastError?: PlayerErrorTelemetryDto | null;
}
declare class WeatherTelemetryDto {
    state: DisplayWeatherState;
    lastSuccessfulAt?: string | null;
    ageSeconds?: number | null;
    location?: string | null;
}
declare class UpdaterTelemetryDto {
    available: boolean;
    availableVersion?: string | null;
    availableBuild?: number | null;
    state: DisplayUpdaterState;
    lastError?: string | null;
}
export declare class DisplayHeartbeatDto {
    device?: DeviceTelemetryDto;
    application?: ApplicationTelemetryDto;
    screen?: ScreenTelemetryDto;
    storage?: StorageTelemetryDto;
    memory?: MemoryTelemetryDto;
    lastConfigurationSyncAt?: string | null;
    lastError?: DisplayErrorTelemetryDto | null;
    content?: ContentTelemetryDto;
    player?: PlayerTelemetryDto | null;
    weather?: WeatherTelemetryDto | null;
    updater?: UpdaterTelemetryDto | null;
}
export {};
