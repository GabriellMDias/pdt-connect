import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DisplayMediaType } from "@prisma/client";
import { createHash } from "crypto";
import { createReadStream, existsSync } from "fs";
import { mkdir, open, rename, rm, stat } from "fs/promises";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "path";
import {
  getDisplayMediaStorageConfig,
  type DisplayMediaStorageConfig,
} from "./display-media.config";

type SupportedFormat = {
  type: DisplayMediaType;
  mimeType: string;
  extensions: readonly string[];
  canonicalExtension: string;
  matchesSignature: (header: Buffer) => boolean;
};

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

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const SUPPORTED_FORMATS: readonly SupportedFormat[] = [
  {
    type: DisplayMediaType.IMAGE,
    mimeType: "image/jpeg",
    extensions: [".jpg", ".jpeg"],
    canonicalExtension: ".jpg",
    matchesSignature: (header) =>
      header.length >= 3 &&
      header[0] === 0xff &&
      header[1] === 0xd8 &&
      header[2] === 0xff,
  },
  {
    type: DisplayMediaType.IMAGE,
    mimeType: "image/png",
    extensions: [".png"],
    canonicalExtension: ".png",
    matchesSignature: (header) =>
      header.length >= PNG_SIGNATURE.length &&
      header.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE),
  },
  {
    type: DisplayMediaType.IMAGE,
    mimeType: "image/webp",
    extensions: [".webp"],
    canonicalExtension: ".webp",
    matchesSignature: (header) =>
      header.length >= 12 &&
      header.subarray(0, 4).toString("ascii") === "RIFF" &&
      header.subarray(8, 12).toString("ascii") === "WEBP",
  },
  {
    type: DisplayMediaType.VIDEO,
    mimeType: "video/mp4",
    extensions: [".mp4"],
    canonicalExtension: ".mp4",
    matchesSignature: (header) =>
      header.length >= 12 && header.subarray(4, 8).toString("ascii") === "ftyp",
  },
  {
    type: DisplayMediaType.VIDEO,
    mimeType: "video/webm",
    extensions: [".webm"],
    canonicalExtension: ".webm",
    matchesSignature: (header) =>
      header.length >= 4 &&
      header[0] === 0x1a &&
      header[1] === 0x45 &&
      header[2] === 0xdf &&
      header[3] === 0xa3,
  },
];

export abstract class DisplayMediaStorage {
  abstract persistUpload(
    file: Express.Multer.File | undefined,
    expectedType: DisplayMediaType,
  ): Promise<StoredDisplayMediaFile>;

  abstract discardIncomingUpload(
    file: Express.Multer.File | null | undefined,
  ): Promise<void>;

  abstract resolveStorageKey(storageKey: string): string;
}

@Injectable()
export class FilesystemDisplayMediaStorage extends DisplayMediaStorage {
  private readonly settings: DisplayMediaStorageConfig;

  constructor(config: ConfigService) {
    super();
    this.settings = getDisplayMediaStorageConfig(config);
  }

  async persistUpload(
    file: Express.Multer.File | undefined,
    expectedType: DisplayMediaType,
  ): Promise<StoredDisplayMediaFile> {
    if (!file?.path) {
      throw this.invalidUpload(
        "display_media_file_required",
        "Envie um arquivo no campo file.",
      );
    }

    const fileStats = await stat(file.path);
    if (!fileStats.isFile() || fileStats.size <= 0) {
      throw this.invalidUpload(
        "display_media_empty_file",
        "O arquivo enviado está vazio.",
      );
    }

    const maxBytes =
      expectedType === DisplayMediaType.IMAGE
        ? this.settings.imageMaxBytes
        : this.settings.videoMaxBytes;
    if (fileStats.size > maxBytes) {
      throw this.invalidUpload(
        "display_media_file_too_large",
        `O arquivo excede o limite de ${maxBytes} bytes para este tipo de mídia.`,
      );
    }

    const format = await this.validateFormat(file, expectedType);
    const sha256 = await this.calculateSha256(file.path);
    const storageKey = [
      "objects",
      sha256.slice(0, 2),
      `${sha256}${format.canonicalExtension}`,
    ].join("/");
    const absoluteTargetPath = this.resolveStorageKey(storageKey);

    await mkdir(dirname(absoluteTargetPath), { recursive: true });
    try {
      if (existsSync(absoluteTargetPath)) {
        await rm(file.path, { force: true });
      } else {
        await rename(file.path, absoluteTargetPath);
      }
    } catch {
      if (existsSync(absoluteTargetPath)) {
        await rm(file.path, { force: true });
      } else {
        throw new InternalServerErrorException({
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

  async discardIncomingUpload(
    file: Express.Multer.File | null | undefined,
  ): Promise<void> {
    if (!file?.path || !existsSync(file.path)) return;
    await rm(file.path, { force: true });
  }

  resolveStorageKey(storageKey: string): string {
    const normalizedKey = storageKey.replace(/\\/g, "/").trim();
    if (
      !/^objects\/[a-f0-9]{2}\/[a-f0-9]{64}\.(jpg|png|webp|mp4|webm)$/.test(
        normalizedKey,
      )
    ) {
      throw this.invalidUpload(
        "display_media_invalid_storage_key",
        "A chave de armazenamento da mídia é inválida.",
      );
    }
    const absolutePath = resolve(join(this.settings.rootPath, normalizedKey));
    const relativePath = relative(this.settings.rootPath, absolutePath);
    if (
      !normalizedKey ||
      !relativePath ||
      relativePath === ".." ||
      relativePath.startsWith(`..${sep}`) ||
      isAbsolute(relativePath)
    ) {
      throw this.invalidUpload(
        "display_media_invalid_storage_key",
        "A chave de armazenamento da mídia é inválida.",
      );
    }
    return absolutePath;
  }

  private async validateFormat(
    file: Express.Multer.File,
    expectedType: DisplayMediaType,
  ): Promise<SupportedFormat> {
    const mimeType = String(file.mimetype ?? "")
      .trim()
      .toLowerCase();
    const extension = extname(file.originalname ?? "").toLowerCase();
    const format = SUPPORTED_FORMATS.find(
      (candidate) =>
        candidate.type === expectedType && candidate.mimeType === mimeType,
    );

    if (!format) {
      throw this.invalidUpload(
        "display_media_unsupported_mime_type",
        `O MIME type ${mimeType || "não informado"} não é suportado para este upload.`,
      );
    }
    if (!format.extensions.includes(extension)) {
      throw this.invalidUpload(
        "display_media_invalid_extension",
        `A extensão ${extension || "não informada"} não corresponde ao MIME type enviado.`,
      );
    }

    const handle = await open(file.path, "r");
    try {
      const header = Buffer.alloc(32);
      const { bytesRead } = await handle.read(header, 0, header.length, 0);
      if (!format.matchesSignature(header.subarray(0, bytesRead))) {
        throw this.invalidUpload(
          "display_media_invalid_signature",
          "O conteúdo do arquivo não corresponde ao formato informado.",
        );
      }
    } finally {
      await handle.close();
    }

    return format;
  }

  private sanitizeOriginalName(value: string): string {
    const name = basename(String(value ?? "").replace(/\\/g, "/"))
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim();
    return (name || "midia").slice(0, 255);
  }

  private calculateSha256(filePath: string): Promise<string> {
    return new Promise((resolveHash, reject) => {
      const hash = createHash("sha256");
      const stream = createReadStream(filePath);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("error", reject);
      stream.on("end", () => resolveHash(hash.digest("hex")));
    });
  }

  private invalidUpload(code: string, message: string): BadRequestException {
    return new BadRequestException({ code, message });
  }
}
