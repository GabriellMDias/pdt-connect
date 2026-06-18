import { createHash } from 'crypto';
import {
  Prisma,
  SpedRuleKind,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { prisma } from '../helpers';
import { ITEM_PREDICATE_SEED_RULES } from '../../../src/analysis/configurable-rules/item-predicate-seed-data';
import { validateItemPredicateRule } from '../../../src/analysis/configurable-rules/item-predicate-dsl';

export default async function seedSpedRules() {
  await prisma.$transaction(async (tx) => {
    for (const item of ITEM_PREDICATE_SEED_RULES) {
      validateItemPredicateRule(item.definition, item.resultDefinition);

      const analysisType = await tx.analysisType.findUnique({
        where: { code: item.code },
        select: { id: true },
      });
      const checksum = buildChecksum(item.definition, item.resultDefinition);

      const rule = await tx.spedRule.upsert({
        where: { code: item.code },
        update: {
          analysisTypeId: analysisType?.id ?? null,
          name: item.name,
          description: item.description,
          source: SpedRuleSource.CONFIGURABLE,
          kind: SpedRuleKind.ITEM_PREDICATE,
          severity: SpedRuleSeverity.ERROR,
          active: true,
          executionOrder: item.executionOrder,
        },
        create: {
          analysisTypeId: analysisType?.id ?? null,
          code: item.code,
          name: item.name,
          description: item.description,
          source: SpedRuleSource.CONFIGURABLE,
          kind: SpedRuleKind.ITEM_PREDICATE,
          severity: SpedRuleSeverity.ERROR,
          active: true,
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

function buildChecksum(definition: unknown, resultDefinition: unknown) {
  return createHash('sha256')
    .update(stableStringify({ definition, resultDefinition }))
    .digest('hex');
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map((item) => sortValue(item));

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      result[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return result;
  }

  return value;
}
