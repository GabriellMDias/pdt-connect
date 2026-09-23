import { ConfigService } from "@nestjs/config";
export declare const DISPLAY_WEATHER_DEFAULTS: Readonly<{
    cacheTtlMs: number;
    staleFallbackMs: number;
    requestTimeoutMs: 8000;
}>;
export type DisplayWeatherConfig = {
    cacheTtlMs: number;
    staleFallbackMs: number;
    requestTimeoutMs: number;
};
export declare function getDisplayWeatherConfig(config: ConfigService): DisplayWeatherConfig;
