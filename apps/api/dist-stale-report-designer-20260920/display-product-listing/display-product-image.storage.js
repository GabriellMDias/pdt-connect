"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProductImageStorageError = exports.FilesystemDisplayProductImageStorage = exports.DisplayProductImageStorage = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const display_product_image_config_1 = require("./display-product-image.config");
const PNG_SIGNATURE = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const SUPPORTED_IMAGES = [
    {
        mimeType: "image/jpeg",
        extension: ".jpg",
        matchesSignature: (buffer) => buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff,
    },
    {
        mimeType: "image/png",
        extension: ".png",
        matchesSignature: (buffer) => buffer.length >= PNG_SIGNATURE.length &&
            buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE),
    },
    {
        mimeType: "image/webp",
        extension: ".webp",
        matchesSignature: (buffer) => buffer.length >= 12 &&
            buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
            buffer.subarray(8, 12).toString("ascii") === "WEBP",
    },
];
class DisplayProductImageStorage {
}
exports.DisplayProductImageStorage = DisplayProductImageStorage;
let FilesystemDisplayProductImageStorage = class FilesystemDisplayProductImageStorage extends DisplayProductImageStorage {
    constructor(config) {
        super();
        this.settings = (0, display_product_image_config_1.getDisplayProductImageConfig)(config);
    }
    async persist(imageHash, mimeType, contents) {
        if (contents.length === 0) {
            throw new ProductImageStorageError("product_image_empty_file", "A imagem externa está vazia.");
        }
        const format = SUPPORTED_IMAGES.find((item) => item.mimeType === mimeType);
        if (!format || !format.matchesSignature(contents)) {
            throw new ProductImageStorageError("product_image_invalid_content_type", "A imagem externa possui formato inválido.");
        }
        if (contents.length > this.settings.maxImageBytes) {
            throw new ProductImageStorageError("product_image_too_large", "A imagem externa excede o tamanho máximo permitido.");
        }
        const normalizedHash = imageHash.toLowerCase();
        const storageKey = `${normalizedHash}${format.extension}`;
        const absolutePath = this.resolve(storageKey);
        await (0, promises_1.mkdir)(this.settings.storagePath, { recursive: true });
        if (!(0, fs_1.existsSync)(absolutePath)) {
            const temporaryPath = (0, path_1.join)(this.settings.storagePath, `.${normalizedHash}.${(0, crypto_1.randomUUID)()}.tmp`);
            try {
                await (0, promises_1.writeFile)(temporaryPath, contents, { flag: "wx" });
                try {
                    await (0, promises_1.rename)(temporaryPath, absolutePath);
                }
                catch (error) {
                    if (!(0, fs_1.existsSync)(absolutePath))
                        throw error;
                    await (0, promises_1.rm)(temporaryPath, { force: true });
                }
            }
            catch (error) {
                await (0, promises_1.rm)(temporaryPath, { force: true }).catch(() => undefined);
                if (error instanceof ProductImageStorageError)
                    throw error;
                throw new ProductImageStorageError("product_image_storage_write_failed", "Não foi possível persistir a imagem do produto.");
            }
        }
        return {
            storageKey,
            absolutePath,
            mimeType: format.mimeType,
            sizeBytes: BigInt(contents.length),
        };
    }
    resolve(storageKey) {
        const normalizedKey = storageKey.trim().toLowerCase();
        if (!/^[a-f0-9]{32,128}\.(jpg|png|webp)$/.test(normalizedKey)) {
            throw new ProductImageStorageError("product_image_invalid_storage_key", "A chave de armazenamento da imagem é inválida.");
        }
        const absolutePath = (0, path_1.resolve)((0, path_1.join)(this.settings.storagePath, normalizedKey));
        const relativePath = (0, path_1.relative)(this.settings.storagePath, absolutePath);
        if (!relativePath ||
            relativePath === ".." ||
            relativePath.startsWith(`..${path_1.sep}`) ||
            (0, path_1.isAbsolute)(relativePath)) {
            throw new ProductImageStorageError("product_image_invalid_storage_key", "A chave de armazenamento da imagem é inválida.");
        }
        return absolutePath;
    }
    async isAvailable(storageKey, expectedSize) {
        try {
            const file = await (0, promises_1.stat)(this.resolve(storageKey));
            return file.isFile() && BigInt(file.size) === expectedSize;
        }
        catch {
            return false;
        }
    }
};
exports.FilesystemDisplayProductImageStorage = FilesystemDisplayProductImageStorage;
exports.FilesystemDisplayProductImageStorage = FilesystemDisplayProductImageStorage = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], FilesystemDisplayProductImageStorage);
class ProductImageStorageError extends common_1.InternalServerErrorException {
    constructor(code, message) {
        super({ code, message });
    }
}
exports.ProductImageStorageError = ProductImageStorageError;
//# sourceMappingURL=display-product-image.storage.js.map