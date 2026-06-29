import { BadRequestException, NotFoundException } from '@nestjs/common';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  SpedRuleExecutionStatus,
  SpedRuleKind,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { ITEM_PREDICATE_SEED_RULES } from './configurable-rules/item-predicate-seed-data';
import type { SpedAnalysisContext } from './contracts/sped-analysis.contract';
import { SpedFileContextService } from './sped-file-context.service';
import { SpedRuleTestRunService } from './sped-rule-test-run.service';
import { SpedRuleValidationService } from './sped-rule-validation.service';
import { SpedStorageService } from './sped-storage.service';

describe('SpedRuleTestRunService', () => {
  const spedRule = {
    findUnique: jest.fn(),
  };
  const spedRuleVersion = {
    findFirst: jest.fn(),
  };
  const arquivoAnalise = {
    findUnique: jest.fn(),
  };
  const userPermission = {
    findMany: jest.fn(),
  };
  const spedRuleTestRun = {
    create: jest.fn(),
  };
  const prisma = {
    spedRule,
    spedRuleVersion,
    arquivoAnalise,
    userPermission,
    spedRuleTestRun,
  } as unknown as PrismaService;
  const storage = {
    resolveStoredFilePath: jest.fn(),
  } as unknown as SpedStorageService;
  const contextService = {
    parseFile: jest.fn(),
  } as unknown as SpedFileContextService;

  let service: SpedRuleTestRunService;
  let temporaryDirectory: string;

  beforeEach(async () => {
    jest.clearAllMocks();
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'pdt-sped-dry-run-'));
    service = new SpedRuleTestRunService(
      prisma,
      storage,
      contextService,
      new SpedRuleValidationService(),
    );
    spedRule.findUnique.mockResolvedValue(buildRule());
    spedRuleVersion.findFirst.mockResolvedValue(buildVersion());
    arquivoAnalise.findUnique.mockResolvedValue(buildArquivo());
    userPermission.findMany.mockResolvedValue([{ storeId: null }]);
    spedRuleTestRun.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 900n, ...data }),
    );
    (contextService.parseFile as jest.Mock).mockResolvedValue(buildContext());
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('runs a rule version as dry-run and persists only SpedRuleTestRun', async () => {
    const filePath = join(temporaryDirectory, 'sped.txt');
    await writeFile(filePath, '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|\n');
    (storage.resolveStoredFilePath as jest.Mock).mockReturnValue(filePath);

    const response = await service.run(
      1,
      { arquivoAnaliseId: 123, versionId: 10 },
      7,
    );

    expect(response).toMatchObject({
      testRunId: '900',
      status: SpedRuleExecutionStatus.SUCCESS,
      fixedCount: 1,
      configurableCount: 1,
      divergenceCount: 0,
      countMatches: true,
      contentMatches: true,
    });
    expect(spedRuleTestRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ruleVersionId: 10,
        arquivoAnaliseId: 123,
        status: SpedRuleExecutionStatus.SUCCESS,
        createdByUserId: 7,
      }),
    });
    expect((prisma as any).analysisResult?.create).toBeUndefined();
  });

  it('records FAILED and returns a friendly error for invalid rule versions', async () => {
    const filePath = join(temporaryDirectory, 'sped.txt');
    await writeFile(filePath, '|0000|015|0|01012026|31012026|EMPRESA|12345678000199||SP|\n');
    (storage.resolveStoredFilePath as jest.Mock).mockReturnValue(filePath);
    spedRuleVersion.findFirst.mockResolvedValue({
      ...buildVersion(),
      definition: {
        ...getSeedRule().definition,
        when: {
          all: [{ field: '0200.TIPO_ITEM', operator: 'EQ', value: '00' }],
        },
      },
    });

    await expect(
      service.run(1, { arquivoAnaliseId: 123, versionId: 10 }, 7),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(spedRuleTestRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: SpedRuleExecutionStatus.FAILED,
        errorMessage: expect.stringContaining('whitelist'),
      }),
    });
  });

  it('records FAILED when the stored file is missing', async () => {
    (storage.resolveStoredFilePath as jest.Mock).mockReturnValue(
      join(temporaryDirectory, 'missing.txt'),
    );

    await expect(
      service.run(1, { arquivoAnaliseId: 123, versionId: 10 }, 7),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(spedRuleTestRun.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: SpedRuleExecutionStatus.FAILED,
        errorMessage: expect.stringContaining('fisico'),
      }),
    });
  });
});

function getSeedRule() {
  const rule = ITEM_PREDICATE_SEED_RULES.find(
    (item) => item.code === 'CFOP1406_CSTx60',
  );
  if (!rule) throw new Error('Seed rule not found');
  return rule;
}

function buildRule() {
  return {
    id: 1,
    code: getSeedRule().code,
    source: SpedRuleSource.CONFIGURABLE,
    kind: SpedRuleKind.ITEM_PREDICATE,
    severity: SpedRuleSeverity.ERROR,
    currentVersion: buildVersion(),
  };
}

function buildVersion() {
  const rule = getSeedRule();
  return {
    id: 10,
    ruleId: 1,
    version: 2,
    status: SpedRuleVersionStatus.DRAFT,
    definition: rule.definition,
    resultDefinition: rule.resultDefinition,
    checksum: 'checksum',
    createdByUserId: null,
    approvedByUserId: null,
    createdAt: new Date('2026-06-18T10:00:00.000Z'),
    publishedAt: null,
  };
}

function buildArquivo() {
  return {
    id: 123,
    arquivoNome: 'sped.txt',
    arquivoNomeArmazenado: 'stored.txt',
    caminhoRelativo: 'stored.txt',
    tamanhoBytes: 100,
    storeId: 55,
  };
}

function buildContext(): SpedAnalysisContext {
  return {
    notas: new Map([
      [
        'CHAVE-1',
        {
          c100: {
            NUM_DOC: '123',
          } as any,
          itens: [
            {
              COD_ITEM: 'ITEM-1',
              CFOP: '1406',
              CST_ICMS: '000',
              VL_ICMS: 0,
            } as any,
          ],
          resumosC190: [],
        },
      ],
    ]),
    itens0200: new Map([
      [
        'ITEM-1',
        {
          COD_ITEM: 'ITEM-1',
          DESCR_ITEM: 'Produto teste',
        } as any,
      ],
    ]),
    registros0400: new Map(),
  };
}
