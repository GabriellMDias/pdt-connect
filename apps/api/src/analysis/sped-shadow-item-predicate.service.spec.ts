import {
  SpedRuleExecutionMode,
  SpedRuleExecutionStatus,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { Cfop1406CSTx60 } from './analisesSped/c170/cfop1406-CSTx60';
import { ITEM_PREDICATE_SEED_RULES } from './configurable-rules/item-predicate-seed-data';
import type { SpedAnalysisContext } from './contracts/sped-analysis.contract';
import { SpedShadowItemPredicateService } from './sped-shadow-item-predicate.service';

describe('SpedShadowItemPredicateService', () => {
  const spedRule = {
    findMany: jest.fn(),
  };
  const spedRuleExecution = {
    create: jest.fn(),
  };
  const prisma = {
    spedRule,
    spedRuleExecution,
  } as unknown as PrismaService;

  let service: SpedShadowItemPredicateService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new SpedShadowItemPredicateService(prisma);
  });

  it('persists shadow comparison without creating official AnalysisResult', async () => {
    const rule = getSeedRule('CFOP1406_CSTx60');
    const context = buildContext();
    const fixedIssues = Cfop1406CSTx60.execute(
      context.notas as any,
      context.itens0200 as any,
    );
    spedRule.findMany.mockResolvedValue([
      {
        id: 1,
        code: rule.code,
        kind: rule.definition.kind,
        currentVersion: {
          id: 10,
          version: 1,
          status: SpedRuleVersionStatus.PUBLISHED,
          definition: rule.definition,
          resultDefinition: rule.resultDefinition,
        },
      },
    ]);

    await service.run({
      arquivoAnaliseId: 123,
      context,
      fixedResultsByCode: new Map([[rule.code, { issues: fixedIssues }]]),
    });

    expect(spedRuleExecution.create).toHaveBeenCalledTimes(1);
    expect(spedRuleExecution.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ruleId: 1,
        ruleVersionId: 10,
        arquivoAnaliseId: 123,
        mode: SpedRuleExecutionMode.SHADOW,
        status: SpedRuleExecutionStatus.SUCCESS,
        issueCount: 1,
      }),
    });
    expect(spedRuleExecution.create.mock.calls[0][0].data).not.toHaveProperty(
      'analysisResultId',
    );
    expect(spedRuleExecution.create.mock.calls[0][0].data.summary).toMatchObject({
      fixedIssueCount: 1,
      configurableIssueCount: 1,
      countMatches: true,
      contentMatches: true,
    });
  });

  it('isolates configurable rule failures and records FAILED execution', async () => {
    const rule = getSeedRule('CFOP1406_CSTx60');
    spedRule.findMany.mockResolvedValue([
      {
        id: 1,
        code: rule.code,
        kind: rule.definition.kind,
        currentVersion: {
          id: 10,
          version: 1,
          status: SpedRuleVersionStatus.PUBLISHED,
          definition: {
            ...rule.definition,
            when: {
              all: [
                {
                  field: '0200.TIPO_ITEM',
                  operator: 'EQ',
                  value: '00',
                },
              ],
            },
          },
          resultDefinition: rule.resultDefinition,
        },
      },
    ]);

    await expect(
      service.run({
        arquivoAnaliseId: 123,
        context: buildContext(),
        fixedResultsByCode: new Map([[rule.code, { issues: [] }]]),
      }),
    ).resolves.toBeUndefined();

    expect(spedRuleExecution.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: SpedRuleExecutionStatus.FAILED,
        errorMessage: expect.stringContaining('whitelist'),
      }),
    });
  });
});

function getSeedRule(code: string) {
  const rule = ITEM_PREDICATE_SEED_RULES.find((item) => item.code === code);
  if (!rule) {
    throw new Error('Seed rule not found: ' + code);
  }

  return rule;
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
