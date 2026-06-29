import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { createReadStream } from 'fs';
import { mkdir } from 'fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'path';
import type { Options as MulterOptions } from 'multer';
import { diskStorage } from 'multer';

export const MAX_SPED_FILE_SIZE = 100 * 1024 * 1024;

export type SpedStoredFileMetadata = {
  originalName: string;
  storedName: string;
  relativePath: string;
  size: number;
  mimeType: string;
  hashSha256: string;
};

export function getSpedStoragePath() {
  const configuredPath = process.env.SPED_STORAGE_PATH?.trim();
  return resolve(configuredPath || 'storage/sped');
}

export const spedUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: async (_request, _file, callback) => {
      const storagePath = getSpedStoragePath();

      try {
        await mkdir(storagePath, { recursive: true });
        callback(null, storagePath);
      } catch (error) {
        callback(error as Error, storagePath);
      }
    },
    filename: (_request, file, callback) => {
      callback(
        null,
        `${randomUUID()}${extname(file.originalname).toLowerCase()}`,
      );
    },
  }),
  limits: {
    files: 1,
    fileSize: MAX_SPED_FILE_SIZE,
  },
  fileFilter: (_request, file, callback) => {
    if (extname(file.originalname).toLowerCase() !== '.txt') {
      callback(
        new BadRequestException('Envie um arquivo SPED no formato .txt.'),
      );
      return;
    }

    callback(null, true);
  },
};

@Injectable()
export class SpedStorageService {
  resolveStoredFilePath(args: {
    relativePath?: string | null;
    storedName?: string | null;
  }) {
    const storagePath = getSpedStoragePath();
    const storageKey = (args.relativePath || args.storedName || '').replace(/\\/g, '/');

    if (!storageKey.trim()) {
      throw new BadRequestException(
        'Arquivo SPED sem caminho de armazenamento registrado.',
      );
    }

    const absoluteFilePath = resolve(join(storagePath, storageKey));
    const relativeFilePath = relative(storagePath, absoluteFilePath);

    if (
      !relativeFilePath ||
      relativeFilePath === '..' ||
      relativeFilePath.startsWith(`..${sep}`) ||
      isAbsolute(relativeFilePath)
    ) {
      throw new BadRequestException('Caminho de armazenamento SPED invalido.');
    }

    return absoluteFilePath;
  }

  async getMetadata(
    file: Express.Multer.File,
  ): Promise<SpedStoredFileMetadata> {
    const storagePath = getSpedStoragePath();
    const absoluteFilePath = resolve(file.path);
    const relativeFilePath = relative(storagePath, absoluteFilePath);

    if (
      !relativeFilePath ||
      relativeFilePath === '..' ||
      relativeFilePath.startsWith(`..${sep}`) ||
      isAbsolute(relativeFilePath)
    ) {
      throw new BadRequestException('Caminho de armazenamento SPED inválido.');
    }

    return {
      originalName: this.sanitizeOriginalName(file.originalname),
      storedName: basename(file.filename),
      relativePath: relativeFilePath.split(sep).join('/'),
      size: file.size,
      mimeType: file.mimetype || 'text/plain',
      hashSha256: await this.calculateSha256(absoluteFilePath),
    };
  }

  private sanitizeOriginalName(originalName: string) {
    return basename(originalName.replace(/\\/g, '/')) || 'arquivo-sped.txt';
  }

  private calculateSha256(filePath: string) {
    return new Promise<string>((resolveHash, reject) => {
      const hash = createHash('sha256');
      const stream = createReadStream(filePath);

      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('error', reject);
      stream.on('end', () => resolveHash(hash.digest('hex')));
    });
  }
}
