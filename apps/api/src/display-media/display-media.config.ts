import { ConfigService } from "@nestjs/config";
import type { MulterModuleOptions } from "@nestjs/platform-express";
import { randomUUID } from "crypto";
import { mkdir } from "fs/promises";
import { diskStorage } from "multer";
import { resolve } from "path";

const MEBIBYTE = 1024 * 1024;

export const DISPLAY_MEDIA_DEFAULT_LIMITS = Object.freeze({
  imageBytes: 25 * MEBIBYTE,
  videoBytes: 512 * MEBIBYTE,
});

export const DISPLAY_MEDIA_DEFAULT_PLAYLIST_SECONDS = 10;
export const DISPLAY_MEDIA_MAX_PLAYLIST_SECONDS = 86_400;

export type DisplayMediaStorageConfig = {
  rootPath: string;
  incomingPath: string;
  objectsPath: string;
  imageMaxBytes: number;
  videoMaxBytes: number;
};

function positiveSafeInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getDisplayMediaStorageConfig(
  config: ConfigService,
): DisplayMediaStorageConfig {
  const configuredRoot = config
    .get<string>("DISPLAY_MEDIA_STORAGE_PATH")
    ?.trim();
  const rootPath = resolve(configuredRoot || "storage/pdt-display-media");

  return {
    rootPath,
    incomingPath: resolve(rootPath, "incoming"),
    objectsPath: resolve(rootPath, "objects"),
    imageMaxBytes: positiveSafeInteger(
      config.get("DISPLAY_MEDIA_IMAGE_MAX_BYTES"),
      DISPLAY_MEDIA_DEFAULT_LIMITS.imageBytes,
    ),
    videoMaxBytes: positiveSafeInteger(
      config.get("DISPLAY_MEDIA_VIDEO_MAX_BYTES"),
      DISPLAY_MEDIA_DEFAULT_LIMITS.videoBytes,
    ),
  };
}

export function createDisplayMediaMulterOptions(
  config: ConfigService,
): MulterModuleOptions {
  const settings = getDisplayMediaStorageConfig(config);

  return {
    storage: diskStorage({
      destination: (_request, _file, callback) => {
        void mkdir(settings.incomingPath, { recursive: true })
          .then(() => callback(null, settings.incomingPath))
          .catch((error) => callback(error as Error, settings.incomingPath));
      },
      filename: (_request, _file, callback) => {
        callback(null, `${randomUUID()}.upload`);
      },
    }),
    limits: {
      files: 1,
      fileSize: Math.max(settings.imageMaxBytes, settings.videoMaxBytes),
    },
  };
}
