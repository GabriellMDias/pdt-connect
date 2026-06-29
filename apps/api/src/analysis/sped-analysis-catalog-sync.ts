import {
  AnalysisDataType,
  Prisma,
  SpedRuleKind as PrismaSpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity as PrismaSpedRuleSeverity,
  SpedRuleSource,
} from '@prisma/client';
import { AnalisesDisponiveis } from './analisesSped/analises-disponiveis';

type CatalogSyncClient = Pick<
  Prisma.TransactionClient,
  'analysisType' | 'analysisField' | 'spedAnalysisGroup' | 'spedRule'
>;

type CatalogGroup = {
  code: string;
  name: string;
  sortOrder: number;
  analysisCount: number;
};

export function getSpedCatalogGroups(): CatalogGroup[] {
  const groups = new Map<string, CatalogGroup>();

  for (const analysis of AnalisesDisponiveis) {
    const name = analysis.groupName.trim() || 'Sem grupo';
    const code = normalizeSpedAnalysisGroupCode(name);
    const current = groups.get(code);

    if (current) {
      current.analysisCount += 1;
      continue;
    }

    groups.set(code, {
      code,
      name,
      sortOrder: inferGroupSortOrder(name),
      analysisCount: 1,
    });
  }

  return Array.from(groups.values()).sort(
    (current, next) =>
      current.sortOrder - next.sortOrder ||
      current.name.localeCompare(next.name, 'pt-BR'),
  );
}

export async function syncSpedAnalysisCatalog(client: CatalogSyncClient) {
  const groupByCode = new Map<string, { id: number; code: string; name: string }>();
  const existingGroups = await client.spedAnalysisGroup.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      code: true,
      name: true,
    },
  });

  for (const group of existingGroups) {
    groupByCode.set(normalizeSpedAnalysisGroupCode(group.code), group);
    groupByCode.set(normalizeSpedAnalysisGroupCode(group.name), group);
  }

  for (const catalogGroup of getSpedCatalogGroups()) {
    let group = groupByCode.get(catalogGroup.code);

    if (!group) {
      group = await client.spedAnalysisGroup.create({
        data: {
          code: catalogGroup.code,
          name: catalogGroup.name,
          description: `Grupo sincronizado do catalogo de analises SPED (${catalogGroup.analysisCount} analise(s)).`,
          active: true,
          sortOrder: catalogGroup.sortOrder,
        },
        select: {
          id: true,
          code: true,
          name: true,
        },
      });

      groupByCode.set(catalogGroup.code, group);
      groupByCode.set(normalizeSpedAnalysisGroupCode(group.name), group);
    }
  }

  for (const [index, analysis] of AnalisesDisponiveis.entries()) {
    const groupCode = normalizeSpedAnalysisGroupCode(
      analysis.groupName.trim() || 'Sem grupo',
    );
    const group = groupByCode.get(groupCode);
    if (!group) continue;

    const analysisType = await client.analysisType.upsert({
      where: { code: analysis.code },
      update: {
        description: analysis.description,
        active: true,
        groupName: analysis.groupName,
      },
      create: {
        code: analysis.code,
        description: analysis.description,
        active: true,
        groupName: analysis.groupName,
      },
      select: { id: true },
    });

    for (const field of analysis.fields) {
      await client.analysisField.upsert({
        where: {
          analysisTypeId_key: {
            analysisTypeId: analysisType.id,
            key: field.name,
          },
        },
        update: {
          label: field.description,
          dataType: field.dataType as AnalysisDataType,
          isArray: false,
          nullable: false,
          order: field.order,
        },
        create: {
          analysisTypeId: analysisType.id,
          key: field.name,
          label: field.description,
          dataType: field.dataType as AnalysisDataType,
          isArray: false,
          nullable: false,
          order: field.order,
        },
      });
    }

    const existingRule = await client.spedRule.findUnique({
      where: { code: analysis.code },
      select: {
        id: true,
        analysisTypeId: true,
        groupId: true,
        source: true,
        deletedAt: true,
      },
    });

    if (!existingRule) {
      await client.spedRule.create({
        data: {
          analysisTypeId: analysisType.id,
          groupId: group.id,
          code: analysis.code,
          name: analysis.description,
          description: analysis.description,
          source: SpedRuleSource.FIXED_CODE,
          kind: analysis.kind as PrismaSpedRuleKind,
          severity: analysis.severity as PrismaSpedRuleSeverity,
          active: true,
          operationalMode: SpedRuleOperationalMode.FIXED_ONLY,
          executionOrder: (index + 1) * 10,
        },
      });
      continue;
    }

    if (existingRule.deletedAt) continue;

    const data: Prisma.SpedRuleUpdateInput = {};
    if (!existingRule.analysisTypeId) {
      data.analysisType = { connect: { id: analysisType.id } };
    }
    if (!existingRule.groupId) {
      data.group = { connect: { id: group.id } };
    }

    if (Object.keys(data).length) {
      await client.spedRule.update({
        where: { id: existingRule.id },
        data,
      });
    }
  }
}

export function normalizeSpedAnalysisGroupCode(value: string) {
  return (
    value
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sem-grupo'
  );
}

function inferGroupSortOrder(groupName: string) {
  const blockMatch = groupName.match(/^C(\d{3})$/i);
  if (blockMatch) return Number(blockMatch[1]);
  if (normalizeSpedAnalysisGroupCode(groupName).includes('relatorio')) {
    return 9000;
  }
  return 5000;
}
