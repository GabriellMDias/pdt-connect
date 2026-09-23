import { InternalServerErrorException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
export type StoredProductImage = {
    storageKey: string;
    absolutePath: string;
    mimeType: string;
    sizeBytes: bigint;
};
export declare abstract class DisplayProductImageStorage {
    abstract persist(imageHash: string, mimeType: string, contents: Buffer): Promise<StoredProductImage>;
    abstract resolve(storageKey: string): string;
    abstract isAvailable(storageKey: string, expectedSize: bigint): Promise<boolean>;
}
export declare class FilesystemDisplayProductImageStorage extends DisplayProductImageStorage {
    private readonly settings;
    constructor(config: ConfigService);
    persist(imageHash: string, mimeType: string, contents: Buffer): Promise<StoredProductImage>;
    resolve(storageKey: string): string;
    isAvailable(storageKey: string, expectedSize: bigint): Promise<boolean>;
}
export declare class ProductImageStorageError extends InternalServerErrorException {
    constructor(code: string, message: string);
}
