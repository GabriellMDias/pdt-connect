import { ConfigService } from "@nestjs/config";
export declare const PRODUCT_IMAGE_DEFAULTS: Readonly<{
    cacheTtlSeconds: number;
    requestTimeoutMs: 8000;
    maxImageBytes: number;
    clientCacheSeconds: number;
}>;
export type DisplayProductImageConfig = {
    storagePath: string;
    cacheTtlMs: number;
    requestTimeoutMs: number;
    maxImageBytes: number;
    clientCacheSeconds: number;
};
export declare function getDisplayProductImageConfig(config: ConfigService): DisplayProductImageConfig;
