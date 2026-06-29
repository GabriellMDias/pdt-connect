import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { SpedValidationException } from './exceptions/sped-validation.exception';
import { SpedOfficialItemPredicateService } from './sped-official-item-predicate.service';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';
import { SpedStorageService } from './sped-storage.service';
import { SpedService } from './sped.service';
import { AnalisesDisponiveis } from './analisesSped/analises-disponiveis';
import {
  SpedEffectiveAnalysisCatalogService,
  type EffectiveSpedAnalysisCatalog,
} from './sped-effective-analysis-catalog.service';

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
    findMany: jest.fn(),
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
  const defaultCatalog = (): EffectiveSpedAnalysisCatalog => ({
    fixedAnalyses: AnalisesDisponiveis.map((definition, index) => ({
      definition,
      rule: null,
      metadata: {
        ruleId: null,
        name: definition.description,
        description: definition.description,
        groupName: definition.groupName,
        severity: definition.severity as any,
        executionOrder: (index + 1) * 10,
        operationalMode: 'FIXED_ONLY' as any,
      },
    })),
    officialRulesByCode: new Map(),
    standaloneOfficialRules: [],
    shadowRules: [],
  });
  const effectiveCatalog = {
    load: jest.fn(),
    buildFixedFallbackCatalog: jest.fn(),
  } as unknown as SpedEffectiveAnalysisCatalogService;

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
    (effectiveCatalog.load as jest.Mock).mockResolvedValue(defaultCatalog());
    (effectiveCatalog.buildFixedFallbackCatalog as jest.Mock).mockImplementation(
      defaultCatalog,
    );
    service = new SpedService(
      prisma,
      storage,
      officialItemPredicate,
      shadowItemPredicate,
      effectiveCatalog,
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
    const catalog = defaultCatalog();
    const officialRule = {
      id: 1,
      code: 'CFOP1406_CSTx60',
      kind: 'ITEM_PREDICATE',
      currentVersion: {
        id: 10,
        checksum: 'checksum',
      },
    };
    catalog.officialRulesByCode.set(
      'CFOP1406_CSTx60',
      officialRule as any,
    );
    (effectiveCatalog.load as jest.Mock).mockResolvedValue(catalog);
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      catalog.officialRulesByCode,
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
    const catalog = defaultCatalog();
    const standaloneRule = {
      id: 2,
      code: 'NOVA_CONFIG',
      name: 'Nova configuravel',
      description: 'Regra criada pelo usuario',
      severity: 'ERROR',
      kind: 'ITEM_PREDICATE',
      executionOrder: 999,
      operationalMode: 'CONFIGURABLE_OFFICIAL',
      group: { name: 'C170' },
      currentVersion: {
        id: 20,
        checksum: 'checksum-standalone',
      },
    };
    catalog.officialRulesByCode.set('NOVA_CONFIG', standaloneRule as any);
    catalog.standaloneOfficialRules.push(standaloneRule as any);
    (effectiveCatalog.load as jest.Mock).mockResolvedValue(catalog);
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      catalog.officialRulesByCode,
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
    expect(analysisResult.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          data: expect.objectContaining({
            metadata: expect.objectContaining({
              name: 'Nova configuravel',
              source: 'CONFIGURABLE',
              ruleVersionId: 20,
            }),
          }),
        }),
      }),
    );
  });

  it('persists a standalone official rule even when it has zero issues', async () => {
    const filePath = join(temporaryDirectory, 'valid-standalone-zero.txt');
    const contents =
      '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|IE|3550308||||A|1|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));
    store.findUnique.mockResolvedValue({
      id: 55,
      storeName: 'Loja teste',
    });
    analysisResult.create.mockResolvedValue({ id: 889n });
    const catalog = defaultCatalog();
    const standaloneRule = {
      id: 3,
      code: 'REGRA_SEM_APONTAMENTOS',
      name: 'Regra sem apontamentos',
      description: null,
      severity: 'ERROR',
      kind: 'ITEM_PREDICATE',
      executionOrder: 1000,
      operationalMode: 'CONFIGURABLE_OFFICIAL',
      group: { name: 'Grupo teste' },
      currentVersion: {
        id: 21,
        checksum: 'checksum-zero',
      },
    };
    catalog.officialRulesByCode.set(
      standaloneRule.code,
      standaloneRule as any,
    );
    catalog.standaloneOfficialRules.push(standaloneRule as any);
    (effectiveCatalog.load as jest.Mock).mockResolvedValue(catalog);
    (officialItemPredicate.findOfficialRulesByCode as jest.Mock).mockResolvedValue(
      catalog.officialRulesByCode,
    );
    (officialItemPredicate.executeStandalone as jest.Mock).mockResolvedValue({
      issues: [],
      fields: [],
      source: 'CONFIGURABLE',
      fallbackUsed: false,
      execution: {
        ruleId: 3,
        ruleVersionId: 21,
        checksum: 'checksum-zero',
        durationMs: 1,
        issueCount: 0,
        startedAt: new Date('2026-06-29T10:00:00.000Z'),
        summary: {},
        sampleIssues: [],
      },
    });

    const response = await service.processarArquivo(file, 1);

    expect(response.resultados).toContainEqual(
      expect.objectContaining({
        tipo: 'REGRA_SEM_APONTAMENTOS',
        notasComErro: 0,
      }),
    );
    expect(analysisResult.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          data: expect.objectContaining({
            errors: [],
            summary: expect.objectContaining({ notasComErro: 0 }),
            metadata: expect.objectContaining({
              code: 'REGRA_SEM_APONTAMENTOS',
              source: 'CONFIGURABLE',
            }),
          }),
        }),
      }),
    );
  });

  it('persists edited fixed metadata as a new-result snapshot', async () => {
    const filePath = join(temporaryDirectory, 'valid-renamed.txt');
    const contents =
      '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|IE|3550308||||A|1|\n';
    await writeFile(filePath, contents);
    const file = configureFile(filePath, Buffer.byteLength(contents));
    store.findUnique.mockResolvedValue({
      id: 55,
      storeName: 'Loja teste',
    });
    const catalog = defaultCatalog();
    catalog.fixedAnalyses[0].metadata.name = 'Nome administrativo atualizado';
    catalog.fixedAnalyses[0].metadata.groupName = 'Grupo novo';
    (effectiveCatalog.load as jest.Mock).mockResolvedValue(catalog);

    await service.processarArquivo(file, 1);

    expect(analysisResult.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({
          data: expect.objectContaining({
            metadata: expect.objectContaining({
              name: 'Nome administrativo atualizado',
              groupName: 'Grupo novo',
              source: 'FIXED_CODE',
            }),
          }),
        }),
      }),
    );
  });

  it('uses metadata snapshots for new results and preserves legacy results', async () => {
    analysisResult.findMany.mockResolvedValue([
      {
        id: 1n,
        data: {
          fields: [],
          errors: [],
          summary: { totalNotas: 0, notasComErro: 0 },
          metadata: {
            code: 'NOVO',
            name: 'Nome no momento da execução',
            description: 'Snapshot',
            groupName: 'Grupo snapshot',
            severity: 'ERROR',
            source: 'CONFIGURABLE',
            kind: 'ITEM_PREDICATE',
            executionMode: 'CONFIGURABLE_OFFICIAL',
            executionOrder: 1,
            ruleId: 2,
            ruleVersionId: 3,
            checksum: 'abc',
            fallbackUsed: false,
          },
        },
        analysisType: {
          code: 'NOVO',
          description: 'Nome legado',
          groupName: 'Grupo legado',
        },
      },
      {
        id: 2n,
        data: {
          fields: [],
          errors: [],
          summary: { totalNotas: 0, notasComErro: 0 },
        },
        analysisType: {
          code: 'ANTIGO',
          description: 'Resultado antigo',
          groupName: 'Grupo antigo',
        },
      },
    ]);

    const results = await service.getSpedAnalise(123);

    expect(results[0].analysisType).toEqual({
      code: 'NOVO',
      description: 'Nome no momento da execução',
      groupName: 'Grupo snapshot',
    });
    expect(results[1].analysisType).toEqual({
      code: 'ANTIGO',
      description: 'Resultado antigo',
      groupName: 'Grupo antigo',
    });
  });
});
