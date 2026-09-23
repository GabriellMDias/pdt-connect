import { ConfigService } from "@nestjs/config";
import { DisplayMediaType } from "@prisma/client";
export type StoredDisplayMediaFile = {
    originalName: string;
    type: DisplayMediaType;
    mimeType: string;
    sizeBytes: bigint;
    sha256: string;
    storageKey: string;
    widthPixels: number | null;
    heightPixels: number | null;
    durationSeconds: number | null;
};
export declare abstract class DisplayMediaStorage {
    abstract persistUpload(file: Express.Multer.File | undefined, expectedType: DisplayMediaType): Promise<StoredDisplayMediaFile>;
    abstract discardIncomingUpload(file: Express.Multer.File | null | undefined): Promise<void>;
    abstract resolveStorageKey(storageKey: string): string;
}
export declare class FilesystemDisplayMediaStorage extends DisplayMediaStorage {
    private readonly settings;
    constructor(config: ConfigService);
    persistUpload(file: Express.Multer.File | undefined, expectedType: DisplayMediaType): Promise<StoredDisplayMediaFile>;
    discardIncomingUpload(file: Express.Multer.File | null | undefined): Promise<void>;
    resolveStorageKey(storageKey: string): string;
    private validateFormat;
    private sanitizeOriginalName;
    private calculateSha256;
    private invalidUpload;
}
