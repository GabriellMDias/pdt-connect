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
import { AGGREGATE_RECONCILIATION_SEED_RULES } from '../../../src/analysis/configurable-rules/aggregate-reconciliation-seed-data';
import { validateAggregateReconciliationRule } from '../../../src/analysis/configurable-rules/aggregate-reconciliation-dsl';
import { LOOKUP_PREDICATE_SEED_RULES } from '../../../src/analysis/configurable-rules/lookup-predicate-seed-data';
import { validateLookupPredicateRule } from '../../../src/analysis/configurable-rules/lookup-predicate-dsl';
import { REPORT_PROJECTION_SEED_RULES } from '../../../src/analysis/configurable-rules/report-projection-seed-data';
import { validateReportProjectionRule } from '../../../src/analysis/configurable-rules/report-projection-dsl';
import { buildSpedRuleChecksum } from '../../../src/analysis/configurable-rules/sped-rule-checksum';
import {
  normalizeSpedAnalysisGroupCode,
  syncSpedAnalysisCatalog,
} from '../../../src/analysis/sped-analysis-catalog-sync';

export default async function seedSpedRules() {
  await prisma.$transaction(async (tx) => {
    await syncSpedAnalysisCatalog(tx);

    const rules = [
      ...AGGREGATE_RECONCILIATION_SEED_RULES,
      ...ITEM_PREDICATE_SEED_RULES,
      ...LOOKUP_PREDICATE_SEED_RULES,
      ...REPORT_PROJECTION_SEED_RULES,
    ];

    for (const item of rules) {
      validateSeedRule(item.definition, item.resultDefinition);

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

      const existingRule = await tx.spedRule.findUnique({
        where: { code: item.code },
        select: {
          id: true,
          source: true,
          currentVersionId: true,
          active: true,
          operationalMode: true,
        },
      });
      const isExistingConfigurable =
        existingRule?.source === SpedRuleSource.CONFIGURABLE;

      const rule = existingRule
        ? await tx.spedRule.update({
            where: { id: existingRule.id },
            data: {
              analysisTypeId: analysisType?.id ?? null,
              groupId: group.id,
              source: SpedRuleSource.CONFIGURABLE,
              kind: item.definition.kind as SpedRuleKind,
              severity: item.definition.severity as SpedRuleSeverity,
              ...(isExistingConfigurable
                ? {}
                : {
                    name: item.name,
                    description: item.description,
                    active: true,
                    operationalMode: SpedRuleOperationalMode.SHADOW,
                    executionOrder: item.executionOrder,
                  }),
            },
          })
        : await tx.spedRule.create({
            data: {
              analysisTypeId: analysisType?.id ?? null,
              groupId: group.id,
              code: item.code,
              name: item.name,
              description: item.description,
              source: SpedRuleSource.CONFIGURABLE,
              kind: item.definition.kind as SpedRuleKind,
              severity: item.definition.severity as SpedRuleSeverity,
              active: true,
              operationalMode: SpedRuleOperationalMode.SHADOW,
              executionOrder: item.executionOrder,
            },
          });

      const existingVersion = await tx.spedRuleVersion.findUnique({
        where: {
          ruleId_version: {
            ruleId: rule.id,
            version: 1,
          },
        },
        select: {
          id: true,
          checksum: true,
          status: true,
          publishedAt: true,
        },
      });
      const seedVersionCanBeUsed =
        existingVersion == null || existingVersion.checksum === checksum;

      const version =
        existingVersion == null
          ? await tx.spedRuleVersion.create({
              data: {
                ruleId: rule.id,
                version: 1,
                status: SpedRuleVersionStatus.PUBLISHED,
                definition: item.definition as unknown as Prisma.InputJsonValue,
                resultDefinition:
                  item.resultDefinition as unknown as Prisma.InputJsonValue,
                checksum,
                publishedAt: new Date(),
              },
            })
          : existingVersion.checksum === checksum
            ? await tx.spedRuleVersion.update({
                where: { id: existingVersion.id },
                data: {
                  status: SpedRuleVersionStatus.PUBLISHED,
                  publishedAt: existingVersion.publishedAt ?? new Date(),
                },
              })
            : existingVersion;

      if (existingVersion && existingVersion.checksum !== checksum) {
        console.warn(
          '- sped-rules: skipped seed update for ' +
            item.code +
            ' because version 1 already exists with a different checksum',
        );
      }

      if (
        seedVersionCanBeUsed &&
        (!rule.currentVersionId || !isExistingConfigurable)
      ) {
        await tx.spedRule.update({
          where: { id: rule.id },
          data: {
            currentVersionId: version.id,
            ...(isExistingConfigurable
              ? {}
              : {
                  active: true,
                  operationalMode: SpedRuleOperationalMode.SHADOW,
                }),
          },
        });
      }
    }
  });

  console.log(
    '- sped-rules: synced ' +
      [
        ITEM_PREDICATE_SEED_RULES.length + ' ITEM_PREDICATE',
        LOOKUP_PREDICATE_SEED_RULES.length + ' LOOKUP_PREDICATE',
        AGGREGATE_RECONCILIATION_SEED_RULES.length +
          ' AGGREGATE_RECONCILIATION',
        REPORT_PROJECTION_SEED_RULES.length + ' REPORT_PROJECTION',
      ].join(', ') +
      ' shadow rules',
  );
}

function toGroupCode(groupName: string) {
  return normalizeSpedAnalysisGroupCode(groupName);
}

function validateSeedRule(definition: any, resultDefinition: unknown) {
  switch (definition.kind) {
    case SpedRuleKind.ITEM_PREDICATE:
      validateItemPredicateRule(definition, resultDefinition);
      return;
    case SpedRuleKind.LOOKUP_PREDICATE:
      validateLookupPredicateRule(definition, resultDefinition);
      return;
    case SpedRuleKind.AGGREGATE_RECONCILIATION:
      validateAggregateReconciliationRule(definition, resultDefinition);
      return;
    case SpedRuleKind.REPORT_PROJECTION:
      validateReportProjectionRule(definition, resultDefinition);
      return;
    default:
      throw new Error('Tipo de regra SPED nao suportado no seed: ' + definition.kind);
  }
}
