import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { SpedValidationException } from './exceptions/sped-validation.exception';
import { SpedStorageService } from './sped-storage.service';
import { SpedService } from './sped.service';

describe('SpedService validation', () => {
  const arquivoAnalise = {
    create: jest.fn(),
    update: jest.fn(),
  };
  const prisma = { arquivoAnalise } as unknown as PrismaService;
  const storage = {
    getMetadata: jest.fn(),
  } as unknown as SpedStorageService;

  let service: SpedService;
  let temporaryDirectory: string;

  beforeEach(async () => {
    jest.clearAllMocks();
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'pdt-sped-service-'));
    arquivoAnalise.create.mockResolvedValue({ id: 123 });
    arquivoAnalise.update.mockResolvedValue({ id: 123 });
    service = new SpedService(prisma, storage);
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  function configureFile(filePath: string, size: number) {
    (storage.getMetadata as jest.Mock).mockResolvedValue({
      originalName: 'sped.txt',
      storedName: 'stored.txt',
      relativePath: 'stored.txt',
      size,
      mimeType: 'text/plain',
      hashSha256: 'hash',
    });

    return {
      path: filePath,
      filename: 'stored.txt',
      originalname: 'sped.txt',
      size,
      mimetype: 'text/plain',
    } as Express.Multer.File;
  }

  async function captureError(promise: Promise<unknown>) {
    try {
      await promise;
      throw new Error('Expected the promise to reject.');
    } catch (error) {
      return error;
    }
  }

  async function expectValidationError(
    file: Express.Multer.File,
    expectedMessage: string,
  ) {
    const error = await captureError(service.processarArquivo(file, 1));

    expect(error).toBeInstanceOf(SpedValidationException);
    const validationError = error as SpedValidationException;
    expect(validationError.getStatus()).toBe(400);
    expect(validationError.getResponse()).toMatchObject({
      statusCode: 400,
      message: expectedMessage,
    });
    expect(arquivoAnalise.update).toHaveBeenCalledWith({
      where: { id: 123 },
      data: { statusAnaliseId: 0 },
    });
  }

  it('returns 400 for an empty SPED file', async () => {
    const file = configureFile(join(temporaryDirectory, 'empty.txt'), 0);

    await expectValidationError(
      file,
      'Arquivo SPED inválido: o arquivo está vazio.',
    );
  });

  it('returns 400 when registro 0000 is absent', async () => {
    const filePath = join(temporaryDirectory, 'without-0000.txt');
    const contents = '|9999|0|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));

    await expectValidationError(
      file,
      'Arquivo SPED inválido: registro 0000 não encontrado.',
    );
  });

  it('returns 400 when registro 0000 has no CNPJ', async () => {
    const filePath = join(temporaryDirectory, 'without-cnpj.txt');
    const contents = '|0000|015|0|01012026|31012026|EMPRESA|||SP|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));

    await expectValidationError(
      file,
      'Arquivo SPED inválido: CNPJ não encontrado no registro 0000.',
    );
  });

  it('does not convert an unexpected I/O failure into a validation error', async () => {
    const file = configureFile(join(temporaryDirectory, 'missing.txt'), 10);
    const error = await captureError(service.processarArquivo(file, 1));

    expect(error).toBeTruthy();
    expect(error).not.toBeInstanceOf(SpedValidationException);
  });
});
