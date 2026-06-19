import {
  Prisma,
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { prisma } from '../helpers';
import { ITEM_PREDICATE_SEED_RULES } from '../../../src/analysis/configurable-rules/item-predicate-seed-data';
import { validateItemPredicateRule } from '../../../src/analysis/configurable-rules/item-predicate-dsl';
import { buildSpedRuleChecksum } from '../../../src/analysis/configurable-rules/sped-rule-checksum';

export default async function seedSpedRules() {
  await prisma.$transaction(async (tx) => {
    for (const item of ITEM_PREDICATE_SEED_RULES) {
      validateItemPredicateRule(item.definition, item.resultDefinition);

      const analysisType = await tx.analysisType.findUnique({
        where: { code: item.code },
        select: { id: true },
      });
      const group = await tx.spedAnalysisGroup.upsert({
        where: { code: toGroupCode(item.groupName) },
        update: {
          name: item.groupName,
          active: true,
        },
        create: {
          code: toGroupCode(item.groupName),
          name: item.groupName,
          description: `Grupo importado de AnalysisType.groupName: ${item.groupName}`,
          active: true,
          sortOrder: item.groupName === 'C170' ? 170 : 0,
        },
        select: { id: true },
      });
      const checksum = buildSpedRuleChecksum(item.definition, item.resultDefinition);

      const rule = await tx.spedRule.upsert({
        where: { code: item.code },
        update: {
          analysisTypeId: analysisType?.id ?? null,
          groupId: group.id,
          name: item.name,
          description: item.description,
          source: SpedRuleSource.CONFIGURABLE,
          kind: SpedRuleKind.ITEM_PREDICATE,
          severity: SpedRuleSeverity.ERROR,
          active: true,
          operationalMode: SpedRuleOperationalMode.SHADOW,
          executionOrder: item.executionOrder,
        },
        create: {
          analysisTypeId: analysisType?.id ?? null,
          groupId: group.id,
          code: item.code,
          name: item.name,
          description: item.description,
          source: SpedRuleSource.CONFIGURABLE,
          kind: SpedRuleKind.ITEM_PREDICATE,
          severity: SpedRuleSeverity.ERROR,
          active: true,
          operationalMode: SpedRuleOperationalMode.SHADOW,
          executionOrder: item.executionOrder,
        },
      });

      const version = await tx.spedRuleVersion.upsert({
        where: {
          ruleId_version: {
            ruleId: rule.id,
            version: 1,
          },
        },
        update: {
          status: SpedRuleVersionStatus.PUBLISHED,
          definition: item.definition as unknown as Prisma.InputJsonValue,
          resultDefinition:
            item.resultDefinition as unknown as Prisma.InputJsonValue,
          checksum,
          publishedAt: new Date(),
        },
        create: {
          ruleId: rule.id,
          version: 1,
          status: SpedRuleVersionStatus.PUBLISHED,
          definition: item.definition as unknown as Prisma.InputJsonValue,
          resultDefinition:
            item.resultDefinition as unknown as Prisma.InputJsonValue,
          checksum,
          publishedAt: new Date(),
        },
      });

      await tx.spedRule.update({
        where: { id: rule.id },
        data: {
          currentVersionId: version.id,
          active: true,
          operationalMode: SpedRuleOperationalMode.SHADOW,
        },
      });
    }
  });

  console.log(
    '- sped-rules: synced ' +
      ITEM_PREDICATE_SEED_RULES.length +
      ' ITEM_PREDICATE shadow rules',
  );
}

function toGroupCode(groupName: string) {
  return groupName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
