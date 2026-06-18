import { BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { SpedStorageService } from './sped-storage.service';

describe('SpedStorageService', () => {
  const originalStoragePath = process.env.SPED_STORAGE_PATH;
  const service = new SpedStorageService();
  let storagePath: string;

  beforeEach(async () => {
    storagePath = await mkdtemp(join(tmpdir(), 'pdt-sped-storage-'));
    process.env.SPED_STORAGE_PATH = storagePath;
  });

  afterEach(async () => {
    if (originalStoragePath === undefined) {
      delete process.env.SPED_STORAGE_PATH;
    } else {
      process.env.SPED_STORAGE_PATH = originalStoragePath;
    }
    await rm(storagePath, { recursive: true, force: true });
  });

  it('returns safe metadata and the SHA-256 hash for a stored file', async () => {
    const contents = 'SPED test content';
    const storedName = '2d7cda20-7e90-4a8a-b831-bfdbef00ea1a.txt';
    const filePath = join(storagePath, storedName);
    await writeFile(filePath, contents);

    const metadata = await service.getMetadata({
      path: filePath,
      filename: storedName,
      originalname: '../relatorio-sped.txt',
      size: Buffer.byteLength(contents),
      mimetype: 'text/plain',
    } as Express.Multer.File);

    expect(metadata).toEqual({
      originalName: 'relatorio-sped.txt',
      storedName,
      relativePath: storedName,
      size: Buffer.byteLength(contents),
      mimeType: 'text/plain',
      hashSha256: createHash('sha256').update(contents).digest('hex'),
    });
  });

  it('rejects files outside the configured storage directory', async () => {
    const filePath = join(tmpdir(), 'outside-sped-storage.txt');
    await writeFile(filePath, 'outside');

    await expect(
      service.getMetadata({
        path: filePath,
        filename: 'outside-sped-storage.txt',
        originalname: 'outside-sped-storage.txt',
        size: 7,
        mimetype: 'text/plain',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);

    await rm(filePath, { force: true });
  });
});
