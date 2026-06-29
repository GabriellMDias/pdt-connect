import {
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { AnalisesDisponiveis } from './analisesSped/analises-disponiveis';
import { SpedEffectiveAnalysisCatalogService } from './sped-effective-analysis-catalog.service';

describe('SpedEffectiveAnalysisCatalogService', () => {
  const prisma = {
    spedRule: {
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;
  const service = new SpedEffectiveAnalysisCatalogService(prisma);

  function rule(overrides: Record<string, unknown> = {}) {
    return {
      id: 10,
      analysisTypeId: 1,
      groupId: 2,
      currentVersionId: null,
      code: AnalisesDisponiveis[0].code,
      name: 'Nome configurado',
      description: 'Descricao configurada',
      source: SpedRuleSource.FIXED_CODE,
      kind: SpedRuleKind.FIXED_CODE,
      severity: SpedRuleSeverity.ERROR,
      active: true,
      operationalMode: SpedRuleOperationalMode.FIXED_ONLY,
      executionOrder: 5,
      createdByUserId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      group: {
        id: 2,
        code: 'grupo-editado',
        name: 'Grupo editado',
        description: null,
        active: true,
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
      currentVersion: null,
      ...overrides,
    } as any;
  }

  it('applies configured metadata to a fixed analysis', () => {
    const catalog = service.build([rule()]);
    const analysis = catalog.fixedAnalyses.find(
      (entry) => entry.definition.code === AnalisesDisponiveis[0].code,
    );

    expect(analysis?.metadata).toMatchObject({
      name: 'Nome configurado',
      description: 'Descricao configurada',
      groupName: 'Grupo editado',
      executionOrder: 5,
    });
  });

  it('keeps an equivalent fixed analysis once and selects its official rule', () => {
    const configurable = rule({
      source: SpedRuleSource.CONFIGURABLE,
      kind: SpedRuleKind.ITEM_PREDICATE,
      operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      currentVersionId: 99,
      currentVersion: {
        id: 99,
        ruleId: 10,
        version: 1,
        status: SpedRuleVersionStatus.PUBLISHED,
        definition: {},
        resultDefinition: {},
        checksum: 'checksum',
        createdByUserId: null,
        approvedByUserId: null,
        createdAt: new Date(),
        publishedAt: new Date(),
        exceptions: [],
      },
    });

    const catalog = service.build([configurable]);

    expect(
      catalog.fixedAnalyses.filter(
        (entry) => entry.definition.code === configurable.code,
      ),
    ).toHaveLength(1);
    expect(catalog.officialRulesByCode.get(configurable.code)).toBe(
      configurable,
    );
    expect(catalog.standaloneOfficialRules).toHaveLength(0);
  });

  it('exposes a published standalone official rule', () => {
    const standalone = rule({
      code: 'NOVA_REGRA',
      analysisTypeId: null,
      source: SpedRuleSource.CONFIGURABLE,
      kind: SpedRuleKind.ITEM_PREDICATE,
      operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
      currentVersionId: 100,
      currentVersion: {
        id: 100,
        ruleId: 10,
        version: 1,
        status: SpedRuleVersionStatus.PUBLISHED,
        definition: {},
        resultDefinition: {},
        checksum: 'standalone',
        createdByUserId: null,
        approvedByUserId: null,
        createdAt: new Date(),
        publishedAt: new Date(),
        exceptions: [],
      },
    });

    const catalog = service.build([standalone]);

    expect(catalog.standaloneOfficialRules).toEqual([standalone]);
  });

  it('does not execute rules from an inactive group', () => {
    const inactive = rule({
      group: {
        ...rule().group,
        active: false,
      },
    });

    const catalog = service.build([inactive]);

    expect(
      catalog.fixedAnalyses.some(
        (entry) => entry.definition.code === inactive.code,
      ),
    ).toBe(false);
  });
});
