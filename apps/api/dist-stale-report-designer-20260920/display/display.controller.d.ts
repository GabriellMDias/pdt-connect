import { DisplayPrincipal } from "./display-auth.types";
import { DisplayService } from "./display.service";
import { DisplayPairingStatusQueryDto } from "./dto/display-pairing-status.query.dto";
import { DisplayHeartbeatDto } from "./dto/display-heartbeat.dto";
import { InitiateDisplayPairingDto } from "./dto/initiate-display-pairing.dto";
import { DisplayWeatherService } from "src/display-weather/display-weather.service";
import { MobileUpdatesService } from "src/mobile-updates/mobile-updates.service";
export declare class DisplayController {
    private readonly displayService;
    private readonly displayWeatherService;
    private readonly mobileUpdatesService;
    constructor(displayService: DisplayService, displayWeatherService: DisplayWeatherService, mobileUpdatesService: MobileUpdatesService);
    getAppRelease(req: {
        display: DisplayPrincipal;
        protocol?: string;
        headers: any;
        get?: any;
    }): Promise<{
        serverTime: string;
        product: "pdt-mobile" | "pdt-display";
        platform: "android";
        versionName: string;
        buildNumber: number;
        versionCode: number;
        required: boolean;
        publishedAt: string | null;
        changelog: string | null;
        downloadUrl: string;
        sha256: string;
        fileSizeBytes: number;
    }>;
    getWeather(req: {
        display: DisplayPrincipal;
    }): Promise<import("../display-weather/display-weather.types").DisplayWeatherResponse>;
    getConfiguration(req: {
        display: DisplayPrincipal;
    }): Promise<{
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
    pairingStatus(query: DisplayPairingStatusQueryDto, pairingToken?: string): Promise<{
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
    heartbeat(req: {
        display: DisplayPrincipal;
    }, dto: DisplayHeartbeatDto): Promise<{
        status: "ok";
        lastSeenAt: Date;
        lastHeartbeatAt: Date;
        serverTime: Date;
    }>;
}
