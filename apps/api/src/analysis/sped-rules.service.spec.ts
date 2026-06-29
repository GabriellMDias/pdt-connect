import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  SpedRuleAuditAction,
  SpedRuleExecutionMode,
  SpedRuleExecutionStatus,
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { ITEM_PREDICATE_SEED_RULES } from './configurable-rules/item-predicate-seed-data';
import { SpedRuleAuditService } from './sped-rule-audit.service';
import { SpedRuleValidationService } from './sped-rule-validation.service';
import { SpedRulesService } from './sped-rules.service';

describe('SpedRulesService', () => {
  const analysisType = {
    upsert: jest.fn(),
  };
  const analysisField = {
    upsert: jest.fn(),
  };
  const spedRule = {
    create: jest.fn(),
    delete: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  };
  const spedRuleVersion = {
    aggregate: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  };
  const spedRuleAuditLog = {
    count: jest.fn(),
    create: jest.fn(),
    findMany: jest.fn(),
  };
  const spedRuleExecution = {
    count: jest.fn(),
    findMany: jest.fn(),
  };
  const spedRuleTestRun = {
    findMany: jest.fn(),
  };
  const spedAnalysisGroup = {
    create: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
  };
  const prisma = {
    analysisField,
    analysisType,
    spedAnalysisGroup,
    spedRule,
    spedRuleVersion,
    spedRuleAuditLog,
    spedRuleExecution,
    spedRuleTestRun,
    $transaction: jest.fn(async (arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      return (arg as (tx: unknown) => Promise<unknown>)(prisma);
    }),
  } as unknown as PrismaService;

  let service: SpedRulesService;

  beforeEach(() => {
    jest.clearAllMocks();
    analysisType.upsert.mockResolvedValue({ id: 1 });
    analysisField.upsert.mockResolvedValue({});
    spedRuleTestRun.findMany.mockResolvedValue([]);
    spedAnalysisGroup.findFirst.mockResolvedValue(null);
    spedAnalysisGroup.findMany.mockResolvedValue([]);
    spedAnalysisGroup.create.mockImplementation(async ({ data }: any) => ({
      id: 100,
      code: data.code,
      name: data.name,
    }));
    service = new SpedRulesService(
      prisma,
      new SpedRuleValidationService(),
      new SpedRuleAuditService(),
    );
  });

  it('exposes the central SPED field catalog for guided configuration UIs', () => {
    expect(service.getFieldCatalog()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'C170.CFOP',
          canUseInItemPredicateCondition: true,
          canUseInResult: true,
        }),
        expect.objectContaining({
          key: '0200.TIPO_ITEM',
          canUseInItemPredicateCondition: false,
          canUseInLookupPredicateCondition: true,
          canUseInResult: true,
        }),
      ]),
    );
  });

  it('creates a configurable rule cadastro disabled until it has a published version', async () => {
    const created = buildRule({
      id: 22,
      code: 'NOVA_REGRA',
      name: 'Nova regra',
      currentVersionId: null,
      currentVersion: null,
      active: false,
      operationalMode: SpedRuleOperationalMode.DISABLED,
      groupId: 3,
      group: {
        id: 3,
        code: 'c170',
        name: 'C170',
        active: true,
        sortOrder: 170,
      },
    });
    const detail = {
      ...created,
      versions: [],
      executions: [],
    };

    spedAnalysisGroup.findFirst.mockResolvedValue({
      id: 3,
      code: 'c170',
      name: 'C170',
    });
    spedRule.create.mockResolvedValue(created);
    spedRule.findUnique.mockResolvedValue(detail);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await expect(
      service.create(
        {
          code: 'NOVA_REGRA',
          name: 'Nova regra',
          groupId: 3,
        },
        5,
      ),
    ).resolves.toMatchObject({
      code: 'NOVA_REGRA',
      active: false,
      operationalMode: SpedRuleOperationalMode.DISABLED,
      groupId: 3,
      group: 'C170',
    });

    expect(spedRule.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        code: 'NOVA_REGRA',
        source: SpedRuleSource.CONFIGURABLE,
        kind: SpedRuleKind.ITEM_PREDICATE,
        active: false,
        operationalMode: SpedRuleOperationalMode.DISABLED,
        groupId: 3,
      }),
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.CREATED,
        userId: 5,
      }),
    });
  });

  it('creates an ITEM_PREDICATE rule with an initial draft version', async () => {
    const seed = getSeedRule();
    const { fixedAnalysisCode: _fixedAnalysisCode, ...definition } =
      seed.definition;
    const created = buildRule({
      id: 23,
      code: 'NOVA_ITEM_PREDICATE',
      name: 'Nova item predicate',
      currentVersionId: null,
      currentVersion: null,
      active: false,
      operationalMode: SpedRuleOperationalMode.DISABLED,
      analysisTypeId: null,
      analysisType: null,
    });
    const initialVersion = {
      ...buildVersion(1, SpedRuleVersionStatus.DRAFT),
      id: 501,
      ruleId: created.id,
      definition: {
        ...definition,
        fixedAnalysisCode: created.code,
      },
    };
    const detail = {
      ...created,
      versions: [initialVersion],
      executions: [],
    };

    spedRule.create.mockResolvedValue(created);
    spedRuleVersion.create.mockResolvedValue(initialVersion);
    spedRule.findUnique.mockResolvedValue(detail);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await expect(
      service.create(
        {
          code: created.code,
          name: created.name,
          definition,
          resultDefinition: seed.resultDefinition as unknown as Record<
            string,
            unknown
          >,
        },
        6,
      ),
    ).resolves.toMatchObject({
      code: created.code,
      versions: [
        expect.objectContaining({
          status: SpedRuleVersionStatus.DRAFT,
        }),
      ],
    });

    expect(spedRuleVersion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ruleId: created.id,
        version: 1,
        status: SpedRuleVersionStatus.DRAFT,
        createdByUserId: 6,
      }),
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.VERSION_CREATED,
        userId: 6,
      }),
    });
  });

  it('lists configurable rules with recent shadow divergence information', async () => {
    const rule = buildRule();
    spedRule.findMany.mockResolvedValue([rule]);
    spedRuleExecution.findMany.mockResolvedValue([
      {
        ruleId: rule.id,
        status: SpedRuleExecutionStatus.SUCCESS,
        summary: {
          countMatches: false,
          contentMatches: true,
        },
      },
    ]);

    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({
        id: rule.id,
        code: rule.code,
        currentVersion: 1,
        currentVersionStatus: SpedRuleVersionStatus.PUBLISHED,
        operationalMode: SpedRuleOperationalMode.SHADOW,
        shadowMode: true,
        shadowModeActive: true,
        hasRecentDivergence: true,
      }),
    ]);

    expect(spedRuleExecution.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          mode: SpedRuleExecutionMode.SHADOW,
        }),
      }),
    );
  });

  it('creates a draft with validated ITEM_PREDICATE changes', async () => {
    const rule = buildRule();
    const createdVersion = {
      ...buildVersion(2, SpedRuleVersionStatus.DRAFT),
      definition: {
        ...getSeedRule().definition,
        message: 'Mensagem nova {{C170.CST_ICMS}}',
      },
    };
    spedRule.findUnique.mockResolvedValue(rule);
    spedRuleVersion.findFirst.mockResolvedValue(null);
    spedRuleVersion.aggregate.mockResolvedValue({ _max: { version: 1 } });
    spedRuleVersion.create.mockResolvedValue(createdVersion);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });

    await expect(
      service.createDraft(
        rule.id,
        {
          message: 'Mensagem nova {{C170.CST_ICMS}}',
          reason: 'teste',
        },
        7,
      ),
    ).resolves.toMatchObject({
      id: createdVersion.id,
      version: 2,
      status: SpedRuleVersionStatus.DRAFT,
    });

    expect(spedRuleVersion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ruleId: rule.id,
        version: 2,
        status: SpedRuleVersionStatus.DRAFT,
        createdByUserId: 7,
        definition: expect.objectContaining({
          message: 'Mensagem nova {{C170.CST_ICMS}}',
        }),
      }),
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.VERSION_CREATED,
        userId: 7,
      }),
    });
  });

  it('rejects an invalid draft before persisting it', async () => {
    const rule = buildRule();
    spedRule.findUnique.mockResolvedValue(rule);

    await expect(
      service.createDraft(rule.id, {
        when: {
          all: [
            {
              field: '0200.TIPO_ITEM',
              operator: 'EQ',
              value: '00',
            },
          ],
        },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(spedRuleVersion.create).not.toHaveBeenCalled();
    expect(spedRuleAuditLog.create).not.toHaveBeenCalled();
  });

  it('publishes a draft and points currentVersionId to it', async () => {
    const rule = buildRule();
    const draft = buildVersion(2, SpedRuleVersionStatus.DRAFT);
    const published = {
      ...draft,
      status: SpedRuleVersionStatus.PUBLISHED,
      publishedAt: new Date('2026-06-18T12:00:00.000Z'),
    };
    const detailRule = {
      ...rule,
      currentVersionId: draft.id,
      currentVersion: published,
      versions: [published],
      executions: [],
    };
    spedRule.findUnique
      .mockResolvedValueOnce(rule)
      .mockResolvedValueOnce(detailRule);
    spedRuleVersion.findFirst.mockResolvedValueOnce(draft).mockResolvedValueOnce(null);
    spedRuleVersion.update.mockResolvedValue(published);
    spedRule.update.mockResolvedValue({ ...rule, currentVersionId: draft.id });
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await service.publish(rule.id, { versionId: draft.id, reason: 'ok' }, 9);

    expect(spedRuleVersion.update).toHaveBeenCalledWith({
      where: { id: draft.id },
      data: expect.objectContaining({
        status: SpedRuleVersionStatus.PUBLISHED,
        approvedByUserId: 9,
      }),
    });
    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: { currentVersionId: draft.id },
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.PUBLISHED,
        userId: 9,
      }),
    });
  });

  it('rolls back to a previous published version', async () => {
    const rule = {
      ...buildRule(),
      currentVersion: buildVersion(2, SpedRuleVersionStatus.PUBLISHED),
      currentVersionId: 102,
    };
    const previous = buildVersion(1, SpedRuleVersionStatus.PUBLISHED);
    const detailRule = {
      ...rule,
      currentVersionId: previous.id,
      currentVersion: previous,
      versions: [previous],
      executions: [],
    };
    spedRule.findUnique
      .mockResolvedValueOnce(rule)
      .mockResolvedValueOnce(detailRule);
    spedRuleVersion.findFirst.mockResolvedValue(previous);
    spedRule.update.mockResolvedValue({ ...rule, currentVersionId: previous.id });
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await service.rollback(rule.id, { reason: 'voltar' }, 11);

    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: { currentVersionId: previous.id },
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.ROLLED_BACK,
        userId: 11,
      }),
    });
  });

  it('activates and deactivates only the configurable shadow rule', async () => {
    const rule = {
      ...buildRule(),
      active: true,
      versions: [],
      executions: [],
    };
    const inactiveRule = { ...rule, active: false };
    spedRule.findUnique
      .mockResolvedValueOnce(rule)
      .mockResolvedValueOnce(inactiveRule);
    spedRule.update.mockResolvedValue(inactiveRule);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await service.updateActive(rule.id, { active: false, reason: 'pausa' }, 12);

    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: {
        active: false,
        operationalMode: SpedRuleOperationalMode.DISABLED,
      },
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.DEACTIVATED,
        userId: 12,
      }),
    });
  });

  it('moves a rule to another configurable group', async () => {
    const rule = buildRule();
    const detail = {
      ...rule,
      groupId: 5,
      group: {
        id: 5,
        code: 'relatorios',
        name: 'Relatorios',
        active: true,
        sortOrder: 200,
      },
      versions: [],
      executions: [],
    };

    spedRule.findUnique.mockResolvedValueOnce(rule).mockResolvedValueOnce(detail);
    spedAnalysisGroup.findFirst.mockResolvedValue({
      id: 5,
      code: 'relatorios',
      name: 'Relatorios',
    });
    spedRule.update.mockResolvedValue({ ...rule, groupId: 5 });
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });
    spedRuleExecution.findMany.mockResolvedValue([]);

    await service.updateGroup(
      rule.id,
      {
        groupId: 5,
        reason: 'organizar',
      },
      10,
    );

    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: { groupId: 5 },
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.GROUP_CHANGED,
        userId: 10,
      }),
    });
  });

  it('archives a rule with published history instead of deleting it', async () => {
    const rule = buildRule();
    spedRule.findUnique.mockResolvedValue(rule);
    spedRuleVersion.count.mockResolvedValue(1);
    spedRuleExecution.count.mockResolvedValue(0);
    spedRule.update.mockResolvedValue({
      ...rule,
      active: false,
      operationalMode: SpedRuleOperationalMode.DISABLED,
      deletedAt: new Date('2026-06-19T11:00:00.000Z'),
    });
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });

    await expect(
      service.remove(rule.id, { reason: 'substituida' }, 14),
    ).resolves.toMatchObject({
      deleted: false,
      archived: true,
    });

    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: expect.objectContaining({
        active: false,
        operationalMode: SpedRuleOperationalMode.DISABLED,
        deletedAt: expect.any(Date),
      }),
    });
    expect(spedRule.delete).not.toHaveBeenCalled();
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.ARCHIVED,
        userId: 14,
      }),
    });
  });

  it('promotes a published rule to official mode only after clean parity', async () => {
    const rule = buildRule();
    const officialRule = {
      ...rule,
      operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      active: true,
      versions: [],
      executions: [],
    };

    spedRule.findUnique
      .mockResolvedValueOnce(rule)
      .mockResolvedValueOnce(officialRule);
    spedRuleExecution.findMany
      .mockResolvedValueOnce([
        {
          summary: {
            countMatches: true,
            contentMatches: true,
          },
        },
      ])
      .mockResolvedValueOnce([]);
    spedRuleTestRun.findMany.mockResolvedValue([]);
    spedRule.update.mockResolvedValue(officialRule);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });

    await service.updateMode(
      rule.id,
      {
        mode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
        reason: 'paridade ok',
      },
      13,
    );

    expect(spedRule.update).toHaveBeenCalledWith({
      where: { id: rule.id },
      data: {
        operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
        active: true,
      },
    });
    expect(spedRuleAuditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: SpedRuleAuditAction.MODE_CHANGED,
        userId: 13,
      }),
    });
  });

  it('rejects official mode when no clean parity evidence exists', async () => {
    const rule = buildRule();
    spedRule.findUnique.mockResolvedValue(rule);
    spedRuleExecution.findMany.mockResolvedValue([]);
    spedRuleTestRun.findMany.mockResolvedValue([]);

    await expect(
      service.updateMode(rule.id, {
        mode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(spedRule.update).not.toHaveBeenCalled();
  });

  it('allows a standalone published rule after a successful shadow execution', async () => {
    const standaloneVersion = buildVersion(
      1,
      SpedRuleVersionStatus.PUBLISHED,
    );
    (standaloneVersion as any).definition = {
      ...standaloneVersion.definition,
      fixedAnalysisCode: 'REGRA_NOVA_SEM_FIXA',
    };
    const rule = buildRule({
      code: 'REGRA_NOVA_SEM_FIXA',
      analysisTypeId: null,
      currentVersion: standaloneVersion,
      currentVersionId: standaloneVersion.id,
    });
    const officialRule = {
      ...rule,
      operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      active: true,
      versions: [],
      executions: [],
    };
    spedRule.findUnique
      .mockResolvedValueOnce(rule)
      .mockResolvedValueOnce(officialRule);
    spedRuleExecution.findMany
      .mockResolvedValueOnce([{ summary: { fixedIssueCount: null } }])
      .mockResolvedValueOnce([]);
    spedRuleTestRun.findMany.mockResolvedValue([]);
    spedRule.update.mockResolvedValue(officialRule);
    spedRuleAuditLog.create.mockResolvedValue({ id: 1n });

    await expect(
      service.updateMode(rule.id, {
        mode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      }),
    ).resolves.toMatchObject({
      operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
    });
  });

  it('returns not found for unknown rules', async () => {
    spedRule.findUnique.mockResolvedValue(null);

    await expect(service.get(999)).rejects.toBeInstanceOf(NotFoundException);
  });
});

function getSeedRule() {
  const rule = ITEM_PREDICATE_SEED_RULES.find(
    (item) => item.code === 'CFOP1406_CSTx60',
  );
  if (!rule) throw new Error('Seed rule not found');
  return rule;
}

function buildRule(overrides: Record<string, unknown> = {}) {
  const seed = getSeedRule();
  const currentVersion = buildVersion(1, SpedRuleVersionStatus.PUBLISHED);

  return {
    id: 1,
    analysisTypeId: 10,
    groupId: null,
    currentVersionId: currentVersion.id,
    code: seed.code,
    name: seed.name,
    description: seed.description,
    source: SpedRuleSource.CONFIGURABLE,
    kind: SpedRuleKind.ITEM_PREDICATE,
    severity: SpedRuleSeverity.ERROR,
    active: true,
    operationalMode: SpedRuleOperationalMode.SHADOW,
    executionOrder: seed.executionOrder,
    createdByUserId: null,
    createdAt: new Date('2026-06-18T10:00:00.000Z'),
    updatedAt: new Date('2026-06-18T10:00:00.000Z'),
    analysisType: {
      groupName: seed.groupName,
    },
    group: null,
    currentVersion,
    deletedAt: null,
    ...overrides,
  };
}

function buildVersion(version: number, status: SpedRuleVersionStatus) {
  const seed = getSeedRule();
  return {
    id: 100 + version,
    ruleId: 1,
    version,
    status,
    definition: seed.definition,
    resultDefinition: seed.resultDefinition,
    checksum: 'checksum-' + version,
    createdByUserId: null,
    approvedByUserId: null,
    createdAt: new Date('2026-06-18T10:00:00.000Z'),
    publishedAt:
      status === SpedRuleVersionStatus.PUBLISHED
        ? new Date('2026-06-18T10:00:00.000Z')
        : null,
    exceptions: [],
  };
}
