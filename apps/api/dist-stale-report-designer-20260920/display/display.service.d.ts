import { ConfigService } from "@nestjs/config";
import { PrismaService } from "src/db/prisma/prisma.service";
import { DisplayPrincipal } from "./display-auth.types";
import { DisplayHeartbeatDto } from "./dto/display-heartbeat.dto";
import { CreateDisplayDto } from "./dto/create-display.dto";
import { InitiateDisplayPairingDto } from "./dto/initiate-display-pairing.dto";
import { LinkDisplayDto } from "./dto/link-display.dto";
import { LookupDisplayPairingDto } from "./dto/lookup-display-pairing.dto";
import { UnlinkDisplayDto } from "./dto/unlink-display.dto";
import { UpdateDisplayConfigurationDto } from "./dto/update-display-configuration.dto";
export declare class DisplayService {
    private readonly prisma;
    private readonly rootSecret;
    private readonly pairingCodeTtlMs;
    private readonly pairingDeliveryTtlMs;
    constructor(prisma: PrismaService, config: ConfigService);
    initiatePairing(dto: InitiateDisplayPairingDto): Promise<{
        deviceId: string;
        displayId: string;
        deviceIdentifier: string;
        status: "PENDING";
        pairingCode: string;
        pairingToken: string;
        expiresAt: Date;
        serverTime: Date;
    }>;
    getPairingStatus(deviceIdentifier: string, pairingToken?: string): Promise<{
        deviceId: string;
        displayId: string;
        deviceIdentifier: string;
        status: "PENDING" | "EXPIRED";
        linked: boolean;
        expiresAt: Date;
        serverTime: Date;
        name?: undefined;
        linkedAt?: undefined;
        deviceToken?: undefined;
    } | {
        displayId: string;
        deviceId: string;
        deviceIdentifier: string;
        name: string;
        status: "LINKED";
        linked: boolean;
        linkedAt: Date;
        deviceToken: string;
        serverTime: Date;
        expiresAt?: undefined;
    }>;
    lookupPairing(dto: LookupDisplayPairingDto): Promise<{
        deviceId: string;
        deviceIdentifier: string;
        deviceIdentifierMasked: string;
        status: "PENDING";
        createdAt: Date;
        expiresAt: Date;
    }>;
    linkDisplay(displayId: string, userId: number, dto: LinkDisplayDto): Promise<{
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
        diagnostics: {
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
    }>;
    createDisplay(dto: CreateDisplayDto): Promise<{
        updatedAt: Date;
        credentialVersion: number;
        configurationRevision: number;
        contentRevision: number;
        configuration: {
            storeId: number;
            store: {
                id: number;
                name: string;
            };
            locationState: string;
            locationCityCode: number;
            locationCityName: string;
            timeZone: string;
            listTransitionSeconds: number;
            promoTransitionSeconds: number;
            theme: "DEFAULT" | "BAKERY" | "ROTISSERIE" | "PRODUCE" | "BUTCHERY";
            footerText: string;
            verticalLayout: boolean;
            showLogo: boolean;
            promotionalOnly: boolean;
            showNews: boolean;
        };
        diagnostics: {
            device: {
                manufacturer: string;
                model: string;
                androidVersion: string;
            };
            application: {
                version: string;
                build: string;
                updater: {
                    updateAvailable: boolean;
                    availableVersion: string;
                    availableBuild: number;
                    state: "ERROR" | "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY";
                    lastError: string;
                };
            };
            storage: {
                totalBytes: string;
                availableBytes: string;
                usedBytes: string;
                appBytes: string;
                imagesBytes: string;
                videosBytes: string;
                temporaryBytes: string;
                freePercentage: number;
                usedPercentage: number;
                health: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            };
            memory: {
                totalBytes: string;
                availableBytes: string;
                lowMemory: boolean;
            };
            screen: {
                widthPixels: number;
                heightPixels: number;
                resolution: string;
                orientation: "UNKNOWN" | "LANDSCAPE" | "PORTRAIT" | "SQUARE";
            };
            synchronization: {
                lastHeartbeatAt: Date;
                lastConfigurationSyncAt: Date;
                telemetryReceivedAt: Date;
            };
            content: {
                configuredRevision: number;
                reportedConfiguredRevision: number;
                activeRevision: number;
                status: "PENDING" | "SYNCHRONIZED";
                associatedPlaylistCount: number;
                localPlaylistCount: number;
                activePlaylistIds: string[];
                nextScheduleChangeAt: Date;
                lastSuccessfulSyncAt: Date;
            };
            products: {
                configuredRevision: string;
                activeRevision: string;
                status: "ERROR" | "PENDING" | "SYNCHRONIZED";
                storedListingCount: number;
                productCount: number;
                imageCount: number;
                imageBytes: string;
                pendingImageDownloads: number;
                pendingImageBytes: string;
                lastSuccessfulSyncAt: Date;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            downloads: {
                pendingCount: number;
                pendingBytes: string;
                insufficientStorage: boolean;
                storageError: string;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            clock: {
                timeZone: string;
                observedAt: Date;
                serverOffsetMs: number;
                significantDifference: boolean;
            };
            localMedia: {
                imageCount: number;
                videoCount: number;
                totalBytes: string;
            };
            player: {
                state: "STARTING" | "PLAYING" | "IDLE_NO_SCHEDULE" | "IDLE_NO_VALID_MEDIA";
                current: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    startedAt: Date;
                };
                products: {
                    listingId: string;
                    listingDescription: string;
                    page: number;
                    totalPages: number;
                    productIds: number[];
                    highlightedProductId: number;
                    startedAt: Date;
                };
                lastSuccessfulItem: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    finishedAt: Date;
                };
                lastError: {
                    playlistId: string;
                    mediaId: string;
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            weather: {
                state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
                lastSuccessfulAt: Date;
                ageSeconds: number;
                location: string;
            };
            lastError: {
                code: string;
                message: string;
                occurredAt: Date;
            };
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
    }>;
    listDisplays(): Promise<{
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
        diagnostics: {
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
    }[]>;
    getDisplay(displayId: string): Promise<{
        updatedAt: Date;
        credentialVersion: number;
        configurationRevision: number;
        contentRevision: number;
        configuration: {
            storeId: number;
            store: {
                id: number;
                name: string;
            };
            locationState: string;
            locationCityCode: number;
            locationCityName: string;
            timeZone: string;
            listTransitionSeconds: number;
            promoTransitionSeconds: number;
            theme: "DEFAULT" | "BAKERY" | "ROTISSERIE" | "PRODUCE" | "BUTCHERY";
            footerText: string;
            verticalLayout: boolean;
            showLogo: boolean;
            promotionalOnly: boolean;
            showNews: boolean;
        };
        diagnostics: {
            device: {
                manufacturer: string;
                model: string;
                androidVersion: string;
            };
            application: {
                version: string;
                build: string;
                updater: {
                    updateAvailable: boolean;
                    availableVersion: string;
                    availableBuild: number;
                    state: "ERROR" | "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY";
                    lastError: string;
                };
            };
            storage: {
                totalBytes: string;
                availableBytes: string;
                usedBytes: string;
                appBytes: string;
                imagesBytes: string;
                videosBytes: string;
                temporaryBytes: string;
                freePercentage: number;
                usedPercentage: number;
                health: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            };
            memory: {
                totalBytes: string;
                availableBytes: string;
                lowMemory: boolean;
            };
            screen: {
                widthPixels: number;
                heightPixels: number;
                resolution: string;
                orientation: "UNKNOWN" | "LANDSCAPE" | "PORTRAIT" | "SQUARE";
            };
            synchronization: {
                lastHeartbeatAt: Date;
                lastConfigurationSyncAt: Date;
                telemetryReceivedAt: Date;
            };
            content: {
                configuredRevision: number;
                reportedConfiguredRevision: number;
                activeRevision: number;
                status: "PENDING" | "SYNCHRONIZED";
                associatedPlaylistCount: number;
                localPlaylistCount: number;
                activePlaylistIds: string[];
                nextScheduleChangeAt: Date;
                lastSuccessfulSyncAt: Date;
            };
            products: {
                configuredRevision: string;
                activeRevision: string;
                status: "ERROR" | "PENDING" | "SYNCHRONIZED";
                storedListingCount: number;
                productCount: number;
                imageCount: number;
                imageBytes: string;
                pendingImageDownloads: number;
                pendingImageBytes: string;
                lastSuccessfulSyncAt: Date;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            downloads: {
                pendingCount: number;
                pendingBytes: string;
                insufficientStorage: boolean;
                storageError: string;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            clock: {
                timeZone: string;
                observedAt: Date;
                serverOffsetMs: number;
                significantDifference: boolean;
            };
            localMedia: {
                imageCount: number;
                videoCount: number;
                totalBytes: string;
            };
            player: {
                state: "STARTING" | "PLAYING" | "IDLE_NO_SCHEDULE" | "IDLE_NO_VALID_MEDIA";
                current: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    startedAt: Date;
                };
                products: {
                    listingId: string;
                    listingDescription: string;
                    page: number;
                    totalPages: number;
                    productIds: number[];
                    highlightedProductId: number;
                    startedAt: Date;
                };
                lastSuccessfulItem: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    finishedAt: Date;
                };
                lastError: {
                    playlistId: string;
                    mediaId: string;
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            weather: {
                state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
                lastSuccessfulAt: Date;
                ageSeconds: number;
                location: string;
            };
            lastError: {
                code: string;
                message: string;
                occurredAt: Date;
            };
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
    }>;
    updateConfiguration(displayId: string, dto: UpdateDisplayConfigurationDto): Promise<{
        updatedAt: Date;
        credentialVersion: number;
        configurationRevision: number;
        contentRevision: number;
        configuration: {
            storeId: number;
            store: {
                id: number;
                name: string;
            };
            locationState: string;
            locationCityCode: number;
            locationCityName: string;
            timeZone: string;
            listTransitionSeconds: number;
            promoTransitionSeconds: number;
            theme: "DEFAULT" | "BAKERY" | "ROTISSERIE" | "PRODUCE" | "BUTCHERY";
            footerText: string;
            verticalLayout: boolean;
            showLogo: boolean;
            promotionalOnly: boolean;
            showNews: boolean;
        };
        diagnostics: {
            device: {
                manufacturer: string;
                model: string;
                androidVersion: string;
            };
            application: {
                version: string;
                build: string;
                updater: {
                    updateAvailable: boolean;
                    availableVersion: string;
                    availableBuild: number;
                    state: "ERROR" | "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY";
                    lastError: string;
                };
            };
            storage: {
                totalBytes: string;
                availableBytes: string;
                usedBytes: string;
                appBytes: string;
                imagesBytes: string;
                videosBytes: string;
                temporaryBytes: string;
                freePercentage: number;
                usedPercentage: number;
                health: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            };
            memory: {
                totalBytes: string;
                availableBytes: string;
                lowMemory: boolean;
            };
            screen: {
                widthPixels: number;
                heightPixels: number;
                resolution: string;
                orientation: "UNKNOWN" | "LANDSCAPE" | "PORTRAIT" | "SQUARE";
            };
            synchronization: {
                lastHeartbeatAt: Date;
                lastConfigurationSyncAt: Date;
                telemetryReceivedAt: Date;
            };
            content: {
                configuredRevision: number;
                reportedConfiguredRevision: number;
                activeRevision: number;
                status: "PENDING" | "SYNCHRONIZED";
                associatedPlaylistCount: number;
                localPlaylistCount: number;
                activePlaylistIds: string[];
                nextScheduleChangeAt: Date;
                lastSuccessfulSyncAt: Date;
            };
            products: {
                configuredRevision: string;
                activeRevision: string;
                status: "ERROR" | "PENDING" | "SYNCHRONIZED";
                storedListingCount: number;
                productCount: number;
                imageCount: number;
                imageBytes: string;
                pendingImageDownloads: number;
                pendingImageBytes: string;
                lastSuccessfulSyncAt: Date;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            downloads: {
                pendingCount: number;
                pendingBytes: string;
                insufficientStorage: boolean;
                storageError: string;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            clock: {
                timeZone: string;
                observedAt: Date;
                serverOffsetMs: number;
                significantDifference: boolean;
            };
            localMedia: {
                imageCount: number;
                videoCount: number;
                totalBytes: string;
            };
            player: {
                state: "STARTING" | "PLAYING" | "IDLE_NO_SCHEDULE" | "IDLE_NO_VALID_MEDIA";
                current: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    startedAt: Date;
                };
                products: {
                    listingId: string;
                    listingDescription: string;
                    page: number;
                    totalPages: number;
                    productIds: number[];
                    highlightedProductId: number;
                    startedAt: Date;
                };
                lastSuccessfulItem: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    finishedAt: Date;
                };
                lastError: {
                    playlistId: string;
                    mediaId: string;
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            weather: {
                state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
                lastSuccessfulAt: Date;
                ageSeconds: number;
                location: string;
            };
            lastError: {
                code: string;
                message: string;
                occurredAt: Date;
            };
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
    }>;
    unlinkDisplay(displayId: string, userId: number, dto: UnlinkDisplayDto): Promise<{
        updatedAt: Date;
        credentialVersion: number;
        configurationRevision: number;
        contentRevision: number;
        configuration: {
            storeId: number;
            store: {
                id: number;
                name: string;
            };
            locationState: string;
            locationCityCode: number;
            locationCityName: string;
            timeZone: string;
            listTransitionSeconds: number;
            promoTransitionSeconds: number;
            theme: "DEFAULT" | "BAKERY" | "ROTISSERIE" | "PRODUCE" | "BUTCHERY";
            footerText: string;
            verticalLayout: boolean;
            showLogo: boolean;
            promotionalOnly: boolean;
            showNews: boolean;
        };
        diagnostics: {
            device: {
                manufacturer: string;
                model: string;
                androidVersion: string;
            };
            application: {
                version: string;
                build: string;
                updater: {
                    updateAvailable: boolean;
                    availableVersion: string;
                    availableBuild: number;
                    state: "ERROR" | "IDLE" | "AVAILABLE" | "DOWNLOADING" | "READY";
                    lastError: string;
                };
            };
            storage: {
                totalBytes: string;
                availableBytes: string;
                usedBytes: string;
                appBytes: string;
                imagesBytes: string;
                videosBytes: string;
                temporaryBytes: string;
                freePercentage: number;
                usedPercentage: number;
                health: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            };
            memory: {
                totalBytes: string;
                availableBytes: string;
                lowMemory: boolean;
            };
            screen: {
                widthPixels: number;
                heightPixels: number;
                resolution: string;
                orientation: "UNKNOWN" | "LANDSCAPE" | "PORTRAIT" | "SQUARE";
            };
            synchronization: {
                lastHeartbeatAt: Date;
                lastConfigurationSyncAt: Date;
                telemetryReceivedAt: Date;
            };
            content: {
                configuredRevision: number;
                reportedConfiguredRevision: number;
                activeRevision: number;
                status: "PENDING" | "SYNCHRONIZED";
                associatedPlaylistCount: number;
                localPlaylistCount: number;
                activePlaylistIds: string[];
                nextScheduleChangeAt: Date;
                lastSuccessfulSyncAt: Date;
            };
            products: {
                configuredRevision: string;
                activeRevision: string;
                status: "ERROR" | "PENDING" | "SYNCHRONIZED";
                storedListingCount: number;
                productCount: number;
                imageCount: number;
                imageBytes: string;
                pendingImageDownloads: number;
                pendingImageBytes: string;
                lastSuccessfulSyncAt: Date;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            downloads: {
                pendingCount: number;
                pendingBytes: string;
                insufficientStorage: boolean;
                storageError: string;
                lastError: {
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            clock: {
                timeZone: string;
                observedAt: Date;
                serverOffsetMs: number;
                significantDifference: boolean;
            };
            localMedia: {
                imageCount: number;
                videoCount: number;
                totalBytes: string;
            };
            player: {
                state: "STARTING" | "PLAYING" | "IDLE_NO_SCHEDULE" | "IDLE_NO_VALID_MEDIA";
                current: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    startedAt: Date;
                };
                products: {
                    listingId: string;
                    listingDescription: string;
                    page: number;
                    totalPages: number;
                    productIds: number[];
                    highlightedProductId: number;
                    startedAt: Date;
                };
                lastSuccessfulItem: {
                    playlistId: string;
                    playlistTitle: string;
                    mediaId: string;
                    mediaName: string;
                    mediaType: "IMAGE" | "VIDEO";
                    finishedAt: Date;
                };
                lastError: {
                    playlistId: string;
                    mediaId: string;
                    code: string;
                    message: string;
                    occurredAt: Date;
                };
            };
            weather: {
                state: "UPDATED" | "CACHED" | "STALE_HIDDEN" | "UNAVAILABLE";
                lastSuccessfulAt: Date;
                ageSeconds: number;
                location: string;
            };
            lastError: {
                code: string;
                message: string;
                occurredAt: Date;
            };
            connectionStatus: "NOT_LINKED" | "ONLINE" | "OFFLINE";
            online: boolean;
            appVersion: string;
            appBuild: string;
            storageFreePercentage: number;
            storageHealth: "UNKNOWN" | "CRITICAL" | "ATTENTION" | "HEALTHY";
            telemetryReceivedAt: Date;
            lastHeartbeatAt: Date;
        };
        id: string;
        name: string;
        status: "LINKED" | "UNLINKED";
        createdAt: Date;
        linkedAt: Date;
        lastSeenAt: Date;
        store: {
            id: number;
            name: string;
        };
        device: {
            id: string;
            identifier: string;
            identifierMasked: string;
            credentialVersion: number;
            linkedAt: Date;
            lastSeenAt: Date;
        };
    }>;
    deleteDisplay(displayId: string): Promise<{
        id: string;
        name: string;
        deleted: true;
        removed: {
            removedDevices: number;
            playlistAssignments: number;
            productListingAssignments: number;
        };
    }>;
    authenticateDeviceCredential(rawToken: string): Promise<DisplayPrincipal>;
    heartbeat(principal: DisplayPrincipal, dto?: DisplayHeartbeatDto): Promise<{
        status: "ok";
        lastSeenAt: Date;
        lastHeartbeatAt: Date;
        serverTime: Date;
    }>;
    getDeviceConfiguration(principal: DisplayPrincipal): Promise<{
        displayId: string;
        name: string;
        configurationRevision: number;
        contentRevision: number;
        serverTime: Date;
        updatedAt: Date;
        configuration: {
            storeId: number;
            store: {
                id: number;
                name: string;
            };
            locationState: string;
            locationCityCode: number;
            locationCityName: string;
            timeZone: string;
            listTransitionSeconds: number;
            promoTransitionSeconds: number;
            theme: import(".prisma/client").$Enums.DisplayTheme;
            footerText: string;
            verticalLayout: boolean;
            showLogo: boolean;
            promotionalOnly: boolean;
            showNews: boolean;
        };
    }>;
    private findByPairingCode;
    private assertCodeCanBeLinked;
    private assertPairingSession;
    private invalidPairingSession;
    private invalidCredential;
    private displayNotFound;
    private assertValidLocation;
    private assertStoreExists;
    private assertLocationCanBeCleared;
    private storeName;
    private toDisplayListItem;
    private toDisplayDetails;
    private telemetryUpdateData;
    private acceptedClientDate;
    private validClientDate;
    private toDiagnosticsSummary;
    private toDiagnostics;
    private storageDiagnostics;
    private percentage;
    private isAtOrBelowPercentage;
    private byteString;
    private isDisplayOnline;
    private generatePairingCode;
    private normalizeCode;
    private formatPairingCode;
    private deriveSecret;
    private hashPairingCode;
    private hashPairingSecret;
    private buildDeviceCredential;
    private hashDeviceCredential;
    private safeHashEquals;
    private maskIdentifier;
    private readPositiveInt;
}
