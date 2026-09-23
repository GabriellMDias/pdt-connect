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
exports.FilesystemDisplayMediaStorage = exports.DisplayMediaStorage = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const display_media_config_1 = require("./display-media.config");
const PNG_SIGNATURE = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const SUPPORTED_FORMATS = [
    {
        type: client_1.DisplayMediaType.IMAGE,
        mimeType: "image/jpeg",
        extensions: [".jpg", ".jpeg"],
        canonicalExtension: ".jpg",
        matchesSignature: (header) => header.length >= 3 &&
            header[0] === 0xff &&
            header[1] === 0xd8 &&
            header[2] === 0xff,
    },
    {
        type: client_1.DisplayMediaType.IMAGE,
        mimeType: "image/png",
        extensions: [".png"],
        canonicalExtension: ".png",
        matchesSignature: (header) => header.length >= PNG_SIGNATURE.length &&
            header.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE),
    },
    {
        type: client_1.DisplayMediaType.IMAGE,
        mimeType: "image/webp",
        extensions: [".webp"],
        canonicalExtension: ".webp",
        matchesSignature: (header) => header.length >= 12 &&
            header.subarray(0, 4).toString("ascii") === "RIFF" &&
            header.subarray(8, 12).toString("ascii") === "WEBP",
    },
    {
        type: client_1.DisplayMediaType.VIDEO,
        mimeType: "video/mp4",
        extensions: [".mp4"],
        canonicalExtension: ".mp4",
        matchesSignature: (header) => header.length >= 12 && header.subarray(4, 8).toString("ascii") === "ftyp",
    },
    {
        type: client_1.DisplayMediaType.VIDEO,
        mimeType: "video/webm",
        extensions: [".webm"],
        canonicalExtension: ".webm",
        matchesSignature: (header) => header.length >= 4 &&
            header[0] === 0x1a &&
            header[1] === 0x45 &&
            header[2] === 0xdf &&
            header[3] === 0xa3,
    },
];
class DisplayMediaStorage {
}
exports.DisplayMediaStorage = DisplayMediaStorage;
let FilesystemDisplayMediaStorage = class FilesystemDisplayMediaStorage extends DisplayMediaStorage {
    constructor(config) {
        super();
        this.settings = (0, display_media_config_1.getDisplayMediaStorageConfig)(config);
    }
    async persistUpload(file, expectedType) {
        if (!file?.path) {
            throw this.invalidUpload("display_media_file_required", "Envie um arquivo no campo file.");
        }
        const fileStats = await (0, promises_1.stat)(file.path);
        if (!fileStats.isFile() || fileStats.size <= 0) {
            throw this.invalidUpload("display_media_empty_file", "O arquivo enviado está vazio.");
        }
        const maxBytes = expectedType === client_1.DisplayMediaType.IMAGE
            ? this.settings.imageMaxBytes
            : this.settings.videoMaxBytes;
        if (fileStats.size > maxBytes) {
            throw this.invalidUpload("display_media_file_too_large", `O arquivo excede o limite de ${maxBytes} bytes para este tipo de mídia.`);
        }
        const format = await this.validateFormat(file, expectedType);
        const sha256 = await this.calculateSha256(file.path);
        const storageKey = [
            "objects",
            sha256.slice(0, 2),
            `${sha256}${format.canonicalExtension}`,
        ].join("/");
        const absoluteTargetPath = this.resolveStorageKey(storageKey);
        await (0, promises_1.mkdir)((0, path_1.dirname)(absoluteTargetPath), { recursive: true });
        try {
            if ((0, fs_1.existsSync)(absoluteTargetPath)) {
                await (0, promises_1.rm)(file.path, { force: true });
            }
            else {
                await (0, promises_1.rename)(file.path, absoluteTargetPath);
            }
        }
        catch {
            if ((0, fs_1.existsSync)(absoluteTargetPath)) {
                await (0, promises_1.rm)(file.path, { force: true });
            }
            else {
                throw new common_1.InternalServerErrorException({
                    code: "display_media_storage_write_failed",
                    message: "Não foi possível persistir a mídia enviada.",
                });
            }
        }
        return {
            originalName: this.sanitizeOriginalName(file.originalname),
            type: expectedType,
            mimeType: format.mimeType,
            sizeBytes: BigInt(fileStats.size),
            sha256,
            storageKey,
            widthPixels: null,
            heightPixels: null,
            durationSeconds: null,
        };
    }
    async discardIncomingUpload(file) {
        if (!file?.path || !(0, fs_1.existsSync)(file.path))
            return;
        await (0, promises_1.rm)(file.path, { force: true });
    }
    resolveStorageKey(storageKey) {
        const normalizedKey = storageKey.replace(/\\/g, "/").trim();
        if (!/^objects\/[a-f0-9]{2}\/[a-f0-9]{64}\.(jpg|png|webp|mp4|webm)$/.test(normalizedKey)) {
            throw this.invalidUpload("display_media_invalid_storage_key", "A chave de armazenamento da mídia é inválida.");
        }
        const absolutePath = (0, path_1.resolve)((0, path_1.join)(this.settings.rootPath, normalizedKey));
        const relativePath = (0, path_1.relative)(this.settings.rootPath, absolutePath);
        if (!normalizedKey ||
            !relativePath ||
            relativePath === ".." ||
            relativePath.startsWith(`..${path_1.sep}`) ||
            (0, path_1.isAbsolute)(relativePath)) {
            throw this.invalidUpload("display_media_invalid_storage_key", "A chave de armazenamento da mídia é inválida.");
        }
        return absolutePath;
    }
    async validateFormat(file, expectedType) {
        const mimeType = String(file.mimetype ?? "")
            .trim()
            .toLowerCase();
        const extension = (0, path_1.extname)(file.originalname ?? "").toLowerCase();
        const format = SUPPORTED_FORMATS.find((candidate) => candidate.type === expectedType && candidate.mimeType === mimeType);
        if (!format) {
            throw this.invalidUpload("display_media_unsupported_mime_type", `O MIME type ${mimeType || "não informado"} não é suportado para este upload.`);
        }
        if (!format.extensions.includes(extension)) {
            throw this.invalidUpload("display_media_invalid_extension", `A extensão ${extension || "não informada"} não corresponde ao MIME type enviado.`);
        }
        const handle = await (0, promises_1.open)(file.path, "r");
        try {
            const header = Buffer.alloc(32);
            const { bytesRead } = await handle.read(header, 0, header.length, 0);
            if (!format.matchesSignature(header.subarray(0, bytesRead))) {
                throw this.invalidUpload("display_media_invalid_signature", "O conteúdo do arquivo não corresponde ao formato informado.");
            }
        }
        finally {
            await handle.close();
        }
        return format;
    }
    sanitizeOriginalName(value) {
        const name = (0, path_1.basename)(String(value ?? "").replace(/\\/g, "/"))
            .replace(/[\u0000-\u001f\u007f]/g, "")
            .trim();
        return (name || "midia").slice(0, 255);
    }
    calculateSha256(filePath) {
        return new Promise((resolveHash, reject) => {
            const hash = (0, crypto_1.createHash)("sha256");
            const stream = (0, fs_1.createReadStream)(filePath);
            stream.on("data", (chunk) => hash.update(chunk));
            stream.on("error", reject);
            stream.on("end", () => resolveHash(hash.digest("hex")));
        });
    }
    invalidUpload(code, message) {
        return new common_1.BadRequestException({ code, message });
    }
};
exports.FilesystemDisplayMediaStorage = FilesystemDisplayMediaStorage;
exports.FilesystemDisplayMediaStorage = FilesystemDisplayMediaStorage = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], FilesystemDisplayMediaStorage);
//# sourceMappingURL=display-media.storage.js.map