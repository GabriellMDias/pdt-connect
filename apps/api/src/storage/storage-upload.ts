import { ConflictException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { lstat, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { diskStorage } from "multer";
import type { MulterOptions } from "@nestjs/platform-express/multer/interfaces/multer-options.interface";
import { getStorageLayout } from "./storage-layout";
import { safeFileName } from "./storage-files.service";
import { ConfigService } from "@nestjs/config";

export function managedUploadOptions(config: ConfigService): MulterOptions {
  const configured = Number(
    config.get<string>("STORAGE_FILE_MAX_BYTES") || 104_857_600,
  );
  return {
    limits: {
      files: 1,
      fields: 0,
      parts: 2,
      fileSize:
        Number.isSafeInteger(configured) && configured > 0
          ? configured
          : 104_857_600,
    },
    fileFilter: (_request, file, callback) => {
      try {
        if (getStorageLayout(config).mode !== "centralized")
          throw new ConflictException(
            "Ative o armazenamento central antes de enviar arquivos.",
          );
        // Browsers send UTF-8 multipart filenames; Busboy decodes parameter bytes as Latin-1.
        const bytes = Buffer.from(file.originalname, "latin1");
        const decoded = bytes.toString("utf8");
        file.originalname = safeFileName(
          Buffer.from(decoded, "utf8").equals(bytes)
            ? decoded
            : file.originalname,
        );
        callback(null, true);
      } catch (error) {
        callback(error as Error, false);
      }
    },
    storage: diskStorage({
      destination: (_request, _file, callback) => {
        const directory = join(
          getStorageLayout(config).uploads,
          "managed-incoming",
        );
        void (async () => {
          await mkdir(directory, { recursive: true, mode: 0o700 });
          for (const folder of [getStorageLayout(config).uploads, directory]) {
            const info = await lstat(folder);
            if (!info.isDirectory() || info.isSymbolicLink())
              throw new ConflictException(
                "Área temporária de upload inválida.",
              );
          }
          callback(null, directory);
        })().catch((error) => callback(error as Error, directory));
      },
      filename: (_request, _file, callback) =>
        callback(null, `${randomUUID()}.upload`),
    }),
  };
}
