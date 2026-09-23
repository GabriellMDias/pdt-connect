import { ConfigService } from "@nestjs/config";
import { PrismaService } from "src/db/prisma/prisma.service";
import type { DisplayPrincipal } from "src/display/display-auth.types";
import { type DisplayWeatherLocation, type DisplayWeatherResponse } from "./display-weather.types";
import { WeatherApiProvider } from "./weatherapi.provider";
export declare class DisplayWeatherService {
    private readonly prisma;
    private readonly provider;
    private readonly settings;
    private readonly cache;
    private readonly inFlight;
    constructor(prisma: PrismaService, provider: WeatherApiProvider, config: ConfigService);
    getForDisplay(principal: DisplayPrincipal): Promise<DisplayWeatherResponse>;
    getForLocation(location: DisplayWeatherLocation): Promise<DisplayWeatherResponse>;
    private refresh;
    private response;
}
