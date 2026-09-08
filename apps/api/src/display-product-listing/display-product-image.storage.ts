import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "crypto";
import { existsSync } from "fs";
import { mkdir, rename, rm, stat, writeFile } from "fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "path";
import {
  type DisplayProductImageConfig,
  getDisplayProductImageConfig,
} from "./display-product-image.config";

type SupportedImage = {
  mimeType: string;
  extension: string;
  matchesSignature: (buffer: Buffer) => boolean;
};

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const SUPPORTED_IMAGES: readonly SupportedImage[] = [
  {
    mimeType: "image/jpeg",
    extension: ".jpg",
    matchesSignature: (buffer) =>
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff,
  },
  {
    mimeType: "image/png",
    extension: ".png",
    matchesSignature: (buffer) =>
      buffer.length >= PNG_SIGNATURE.length &&
      buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE),
  },
  {
    mimeType: "image/webp",
    extension: ".webp",
    matchesSignature: (buffer) =>
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

export type StoredProductImage = {
  storageKey: string;
  absolutePath: string;
  mimeType: string;
  sizeBytes: bigint;
};

export abstract class DisplayProductImageStorage {
  abstract persist(
    imageHash: string,
    mimeType: string,
    contents: Buffer,
  ): Promise<StoredProductImage>;

  abstract resolve(storageKey: string): string;

  abstract isAvailable(
    storageKey: string,
    expectedSize: bigint,
  ): Promise<boolean>;
}

@Injectable()
export class FilesystemDisplayProductImageStorage extends DisplayProductImageStorage {
  private readonly settings: DisplayProductImageConfig;

  constructor(config: ConfigService) {
    super();
    this.settings = getDisplayProductImageConfig(config);
  }

  async persist(
    imageHash: string,
    mimeType: string,
    contents: Buffer,
  ): Promise<StoredProductImage> {
    if (contents.length === 0) {
      throw new ProductImageStorageError(
        "product_image_empty_file",
        "A imagem externa está vazia.",
      );
    }
    const format = SUPPORTED_IMAGES.find((item) => item.mimeType === mimeType);
    if (!format || !format.matchesSignature(contents)) {
      throw new ProductImageStorageError(
        "product_image_invalid_content_type",
        "A imagem externa possui formato inválido.",
      );
    }
    if (contents.length > this.settings.maxImageBytes) {
      throw new ProductImageStorageError(
        "product_image_too_large",
        "A imagem externa excede o tamanho máximo permitido.",
      );
    }

    const normalizedHash = imageHash.toLowerCase();
    const storageKey = `${normalizedHash}${format.extension}`;
    const absolutePath = this.resolve(storageKey);
    await mkdir(this.settings.storagePath, { recursive: true });

    if (!existsSync(absolutePath)) {
      const temporaryPath = join(
        this.settings.storagePath,
        `.${normalizedHash}.${randomUUID()}.tmp`,
      );
      try {
        await writeFile(temporaryPath, contents, { flag: "wx" });
        try {
          await rename(temporaryPath, absolutePath);
        } catch (error) {
          if (!existsSync(absolutePath)) throw error;
          await rm(temporaryPath, { force: true });
        }
      } catch (error) {
        await rm(temporaryPath, { force: true }).catch(() => undefined);
        if (error instanceof ProductImageStorageError) throw error;
        throw new ProductImageStorageError(
          "product_image_storage_write_failed",
          "Não foi possível persistir a imagem do produto.",
        );
      }
    }

    return {
      storageKey,
      absolutePath,
      mimeType: format.mimeType,
      sizeBytes: BigInt(contents.length),
    };
  }

  resolve(storageKey: string): string {
    const normalizedKey = storageKey.trim().toLowerCase();
    if (!/^[a-f0-9]{32,128}\.(jpg|png|webp)$/.test(normalizedKey)) {
      throw new ProductImageStorageError(
        "product_image_invalid_storage_key",
        "A chave de armazenamento da imagem é inválida.",
      );
    }
    const absolutePath = resolve(
      join(this.settings.storagePath, normalizedKey),
    );
    const relativePath = relative(this.settings.storagePath, absolutePath);
    if (
      !relativePath ||
      relativePath === ".." ||
      relativePath.startsWith(`..${sep}`) ||
      isAbsolute(relativePath)
    ) {
      throw new ProductImageStorageError(
        "product_image_invalid_storage_key",
        "A chave de armazenamento da imagem é inválida.",
      );
    }
    return absolutePath;
  }

  async isAvailable(
    storageKey: string,
    expectedSize: bigint,
  ): Promise<boolean> {
    try {
      const file = await stat(this.resolve(storageKey));
      return file.isFile() && BigInt(file.size) === expectedSize;
    } catch {
      return false;
    }
  }
}

export class ProductImageStorageError extends InternalServerErrorException {
  constructor(code: string, message: string) {
    super({ code, message });
  }
}
