import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import { createReadStream, existsSync, mkdir as makeUploadDir } from "fs";
import { mkdir, open, rename, rm, stat } from "fs/promises";
import { diskStorage } from "multer";
import { join, resolve } from "path";
import { AppReleaseProduct } from "@prisma/client";
import { getStorageLayout } from "../storage/storage-layout";

type FinalizeUploadResult = {
  storagePath: string;
  absolutePath: string;
  downloadFilename: string;
  mimeType: string;
  fileSizeBytes: bigint;
  sha256: string;
};

const APK_MIME_TYPES = new Set([
  "application/vnd.android.package-archive",
  "application/octet-stream",
  "application/zip",
]);

function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[^\w\s.-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase();
}

function storageNamespace(product: AppReleaseProduct): string {
  return product === AppReleaseProduct.PDT_DISPLAY
    ? "display-updates"
    : "mobile-updates";
}

function tempUploadsDir(uploadsRoot: string, product: AppReleaseProduct) {
  return join(uploadsRoot, storageNamespace(product), "tmp");
}

export function androidUploadStorage(product: AppReleaseProduct) {
  return diskStorage({
    destination: (_req, _file, done) => {
      const dir = tempUploadsDir(getStorageLayout().uploads, product);
      makeUploadDir(dir, { recursive: true }, (error) => done(error, dir));
    },
    filename: (_req, _file, done) => done(null, `${randomUUID()}.apk`),
  });
}

@Injectable()
export class MobileUpdatesStorage {
  private readonly uploadsRoot = getStorageLayout().uploads;

  getTempUploadsDir(
    product: AppReleaseProduct = AppReleaseProduct.PDT_MOBILE,
  ): string {
    return tempUploadsDir(this.uploadsRoot, product);
  }

  getAndroidUploadsDir(
    product: AppReleaseProduct = AppReleaseProduct.PDT_MOBILE,
  ): string {
    return join(this.uploadsRoot, storageNamespace(product), "android");
  }

  resolveAbsolutePath(storagePath: string): string {
    const normalized = storagePath.replace(/\\/g, '/');
    if (!/^(mobile-updates|display-updates)\/android\/[^/]+\.apk$/.test(normalized)) {
      throw new BadRequestException('Caminho de APK inválido.');
    }
    return resolve(this.uploadsRoot, normalized);
  }

  async ensureDirectories(
    product: AppReleaseProduct = AppReleaseProduct.PDT_MOBILE,
  ): Promise<void> {
    await mkdir(this.getTempUploadsDir(product), { recursive: true });
    await mkdir(this.getAndroidUploadsDir(product), { recursive: true });
  }

  async finalizeAndroidUpload(params: {
    file: Express.Multer.File;
    versionName: string;
    buildNumber: number;
    product?: AppReleaseProduct;
  }): Promise<FinalizeUploadResult> {
    const product = params.product ?? AppReleaseProduct.PDT_MOBILE;
    await this.ensureDirectories(product);

    this.assertLooksLikeApk(params.file);

    const fileHandle = await open(params.file.path, "r");
    const signatureBuffer = Buffer.alloc(2);
    try {
      await fileHandle.read(signatureBuffer, 0, 2, 0);
    } finally {
      await fileHandle.close();
    }
    const signature = signatureBuffer.toString("utf8");
    if (signature !== "PK") {
      throw new BadRequestException(
        "O arquivo enviado não parece ser uma APK válida.",
      );
    }

    const sha256 = await this.sha256File(params.file.path);
    const fileStats = await stat(params.file.path);
    const productSlug =
      product === AppReleaseProduct.PDT_DISPLAY ? "pdt-display" : "pdt-mobile";
    const downloadFilename = `${productSlug}-${params.versionName}+${params.buildNumber}.apk`;
    // A rejected concurrent upload must never compensate another upload's file.
    const storedFilename = `${randomUUID()}-${params.buildNumber}-${slugify(params.versionName)}.apk`;
    const relativeStoragePath = [
      storageNamespace(product),
      "android",
      storedFilename,
    ].join("/");
    const absoluteTargetPath = join(
      this.getAndroidUploadsDir(product),
      storedFilename,
    );

    try {
      await rename(params.file.path, absoluteTargetPath);
    } catch (error) {
      throw new InternalServerErrorException(
        `Não foi possível mover a APK enviada para o armazenamento final. ${
          error instanceof Error ? error.message : ""
        }`.trim(),
      );
    }

    return {
      storagePath: relativeStoragePath,
      absolutePath: absoluteTargetPath,
      downloadFilename,
      mimeType:
        params.file.mimetype && APK_MIME_TYPES.has(params.file.mimetype)
          ? params.file.mimetype
          : "application/vnd.android.package-archive",
      fileSizeBytes: BigInt(fileStats.size),
      sha256,
    };
  }

  async deleteStoredFile(
    storagePath: string | null | undefined,
  ): Promise<void> {
    if (!storagePath) return;

    const absolutePath = this.resolveAbsolutePath(storagePath);
    if (!existsSync(absolutePath)) return;
    await rm(absolutePath, { force: true });
  }

  async deleteTempUpload(
    file: Express.Multer.File | null | undefined,
  ): Promise<void> {
    if (!file?.path) return;
    if (!existsSync(file.path)) return;
    await rm(file.path, { force: true });
  }

  private assertLooksLikeApk(file: Express.Multer.File) {
    if (!file?.path) {
      throw new BadRequestException("Selecione um arquivo APK.");
    }
    const originalName = String(file.originalname ?? "")
      .trim()
      .toLowerCase();
    if (!originalName.endsWith(".apk")) {
      throw new BadRequestException("Envie um arquivo APK válido.");
    }

    if (file.size <= 0) {
      throw new BadRequestException("O arquivo APK enviado está vazio.");
    }
  }

  private sha256File(path: string): Promise<string> {
    return new Promise((resolveHash, reject) => {
      const hash = createHash("sha256");
      const stream = createReadStream(path);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("error", reject);
      stream.on("end", () => resolveHash(hash.digest("hex")));
    });
  }
}
