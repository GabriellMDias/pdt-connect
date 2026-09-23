import { ConfigService } from "@nestjs/config";
export declare const DISPLAY_PRODUCT_SNAPSHOT_DEFAULTS: Readonly<{
    cacheTtlSeconds: 90;
    imageResolutionConcurrency: 6;
}>;
export type DisplayProductSnapshotConfig = {
    cacheTtlMs: number;
    imageResolutionConcurrency: number;
};
export declare function getDisplayProductSnapshotConfig(config: ConfigService): DisplayProductSnapshotConfig;
