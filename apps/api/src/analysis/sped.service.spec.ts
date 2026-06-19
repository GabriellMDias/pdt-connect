import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { SpedValidationException } from './exceptions/sped-validation.exception';
import { SpedOfficialItemPredicateService } from './sped-official-item-predicate.service';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';
import { SpedStorageService } from './sped-storage.service';
import { SpedService } from './sped.service';

describe('SpedService validation', () => {
  const arquivoAnalise = {
    create: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  };
  const store = {
    findUnique: jest.fn(),
  };
  const analysisType = {
    upsert: jest.fn(),
  };
  const analysisField = {
    upsert: jest.fn(),
  };
  const analysisResult = {
    create: jest.fn(),
  };
  const transaction = jest.fn();
  const prisma = {
    arquivoAnalise,
    store,
    analysisType,
    analysisField,
    analysisResult,
    $transaction: transaction,
  } as unknown as PrismaService;
  const storage = {
    getMetadata: jest.fn(),
  } as unknown as SpedStorageService;
  const officialItemPredicate = {
    executeOrFallback: jest.fn(),
    executeStandalone: jest.fn(),
    findOfficialRulesByCode: jest.fn(),
    persistOfficialSuccess: jest.fn(),
  } as unknown as SpedOfficialItemPredicateService;
  const shadowItemPredicate = {
    run: jest.fn(),
  } as unknown as SpedShadowItemPredicateService;

  let service: SpedService;
  let temporaryDirectory: string;

  beforeEach(async () => {
    jest.clearAllMocks();
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'pdt-sped-service-'));
    arquivoAnalise.create.mockResolvedValue({ id: 123 });
    arquivoAnalise.findUnique.mockResolvedValue({
      storeId: 55,
      mesRef: new Date('2026-01-31T00:00:00.000Z'),
    });
    arquivoAnalise.update.mockResolvedValue({ id: 123 });
    store.findUnique.mockResolvedValue(null);
    let analysisTypeId = 0;
    analysisType.upsert.mockImplementation(({ where, create }) =>
      Promise.resolve({
        id: ++analysisTypeId,
        code: where.code,
        description: create.description,
        groupName: create.groupName,
      }),
    );
    analysisField.upsert.mockResolvedValue({});
    analysisResult.create.mockResolvedValue({});
    transaction.mockImplementation(async (callback) => callback({}));
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      new Map(),
    );
    (officialItemPredicate.persistOfficialSuccess as jest.Mock).mockResolvedValue(
      undefined,
    );
    (officialItemPredicate.executeStandalone as jest.Mock).mockResolvedValue(null);
    (shadowItemPredicate.run as jest.Mock).mockResolvedValue(undefined);
    service = new SpedService(
      prisma,
      storage,
      officialItemPredicate,
      shadowItemPredicate,
    );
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

  it('keeps fixed analyses official and runs configurable rules in shadow mode for a valid file', async () => {
    const filePath = join(temporaryDirectory, 'valid.txt');
    const contents =
      '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|IE|3550308||||A|1|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));
    store.findUnique.mockResolvedValue({
      id: 55,
      storeName: 'Loja teste',
    });

    const response = await service.processarArquivo(file, 1);

    expect(response).toMatchObject({
      loja: 'Loja teste',
      totalAnalises: 27,
    });
    expect(analysisResult.create).toHaveBeenCalledTimes(27);
    expect(shadowItemPredicate.run).toHaveBeenCalledTimes(1);
    expect(shadowItemPredicate.run).toHaveBeenCalledWith(
      expect.objectContaining({
        arquivoAnaliseId: 123,
        fixedResultsByCode: expect.any(Map),
      }),
    );
  });

  it('uses an official configurable rule and links its execution to AnalysisResult', async () => {
    const filePath = join(temporaryDirectory, 'valid-official.txt');
    const contents =
      '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|IE|3550308||||A|1|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));
    store.findUnique.mockResolvedValue({
      id: 55,
      storeName: 'Loja teste',
    });
    analysisResult.create.mockResolvedValue({ id: 777n });
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      new Map([['CFOP1406_CSTx60', { id: 1, code: 'CFOP1406_CSTx60' }]]),
    );
    (officialItemPredicate.executeOrFallback as jest.Mock).mockResolvedValue({
      issues: [],
      fields: [],
      source: 'CONFIGURABLE',
      fallbackUsed: false,
      execution: {
        ruleId: 1,
        ruleVersionId: 10,
        checksum: 'checksum',
        durationMs: 1,
        issueCount: 0,
        startedAt: new Date('2026-06-18T10:00:00.000Z'),
        summary: {},
        sampleIssues: [],
      },
    });

    await service.processarArquivo(file, 1);

    expect(officialItemPredicate.executeOrFallback).toHaveBeenCalledTimes(1);
    expect(officialItemPredicate.persistOfficialSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        arquivoAnaliseId: 123,
        analysisResultId: 777n,
      }),
    );
    expect(analysisResult.create).toHaveBeenCalledTimes(27);
  });

  it('persists a standalone official configurable rule without fixed implementation', async () => {
    const filePath = join(temporaryDirectory, 'valid-standalone.txt');
    const contents =
      '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|IE|3550308||||A|1|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));
    store.findUnique.mockResolvedValue({
      id: 55,
      storeName: 'Loja teste',
    });
    analysisResult.create.mockResolvedValue({ id: 888n });
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      new Map([
        [
          'NOVA_CONFIG',
          {
            id: 2,
            code: 'NOVA_CONFIG',
            name: 'Nova configuravel',
            group: { name: 'C170' },
          },
        ],
      ]),
    );
    (officialItemPredicate.executeStandalone as jest.Mock).mockResolvedValue({
      issues: [{ chave: '1', erro: 'teste' }],
      fields: [
        {
          name: 'erro',
          description: 'Erro',
          order: 1,
          dataType: 'string',
        },
      ],
      source: 'CONFIGURABLE',
      fallbackUsed: false,
      execution: {
        ruleId: 2,
        ruleVersionId: 20,
        checksum: 'checksum-standalone',
        durationMs: 2,
        issueCount: 1,
        startedAt: new Date('2026-06-18T10:00:00.000Z'),
        summary: {},
        sampleIssues: [{ chave: '1', erro: 'teste' }],
      },
    });

    const response = await service.processarArquivo(file, 1);

    expect(response).toMatchObject({
      totalAnalises: 28,
    });
    expect(officialItemPredicate.executeStandalone).toHaveBeenCalledWith(
      expect.objectContaining({
        arquivoAnaliseId: 123,
      }),
    );
    expect(officialItemPredicate.persistOfficialSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        arquivoAnaliseId: 123,
        analysisResultId: 888n,
        execution: expect.objectContaining({
          ruleId: 2,
          ruleVersionId: 20,
        }),
      }),
    );
    expect(analysisResult.create).toHaveBeenCalledTimes(28);
  });
});
