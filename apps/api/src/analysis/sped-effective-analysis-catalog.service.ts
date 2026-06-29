import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSeverity,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { AnalisesDisponiveis } from './analisesSped/analises-disponiveis';
import type { SpedAnalysisDefinition } from './contracts/sped-analysis.contract';

export type EffectiveSpedRule = Prisma.SpedRuleGetPayload<{
  include: {
    group: true;
    currentVersion: {
      include: {
        exceptions: true;
      };
    };
  };
}>;

export type EffectiveSpedAnalysisMetadata = {
  ruleId: number | null;
  name: string;
  description: string | null;
  groupName: string;
  severity: SpedRuleSeverity;
  executionOrder: number;
  operationalMode: SpedRuleOperationalMode;
};

export type EffectiveFixedSpedAnalysis = {
  definition: SpedAnalysisDefinition;
  rule: EffectiveSpedRule | null;
  metadata: EffectiveSpedAnalysisMetadata;
};

export type EffectiveSpedAnalysisCatalog = {
  fixedAnalyses: EffectiveFixedSpedAnalysis[];
  officialRulesByCode: Map<string, EffectiveSpedRule>;
  standaloneOfficialRules: EffectiveSpedRule[];
  shadowRules: EffectiveSpedRule[];
};

const SHADOW_KINDS = new Set<SpedRuleKind>([
  SpedRuleKind.ITEM_PREDICATE,
  SpedRuleKind.LOOKUP_PREDICATE,
  SpedRuleKind.AGGREGATE_RECONCILIATION,
  SpedRuleKind.REPORT_PROJECTION,
]);

@Injectable()
export class SpedEffectiveAnalysisCatalogService {
  private readonly logger = new Logger(
    SpedEffectiveAnalysisCatalogService.name,
  );

  constructor(private readonly prisma: PrismaService) {}

  async load(): Promise<EffectiveSpedAnalysisCatalog> {
    const rules = await this.prisma.spedRule.findMany({
      where: { deletedAt: null },
      include: {
        group: true,
        currentVersion: {
          include: {
            exceptions: {
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
      orderBy: [{ executionOrder: 'asc' }, { code: 'asc' }],
    });

    const catalog = this.build(rules);
    this.logger.debug(
      `SPED effective catalog fixed=${catalog.fixedAnalyses.length} configurableOfficial=${catalog.officialRulesByCode.size} standaloneOfficial=${catalog.standaloneOfficialRules.length} shadow=${catalog.shadowRules.length}`,
    );

    for (const rule of rules) {
      if (rule.source !== SpedRuleSource.CONFIGURABLE) continue;
      if (
        catalog.officialRulesByCode.has(rule.code) ||
        catalog.shadowRules.some((shadowRule) => shadowRule.id === rule.id)
      ) {
        continue;
      }

      this.logger.debug(
        `SPED configurable rule skipped code=${rule.code} reason=${this.getSkipReason(rule)}`,
      );
    }

    return catalog;
  }

  build(rules: EffectiveSpedRule[]): EffectiveSpedAnalysisCatalog {
    const rulesByCode = new Map(rules.map((rule) => [rule.code, rule]));
    const fixedCodes = new Set(
      AnalisesDisponiveis.map((analysis) => analysis.code),
    );
    const officialRules = rules.filter((rule) => this.isOfficialRule(rule));
    const officialRulesByCode = new Map(
      officialRules.map((rule) => [rule.code, rule]),
    );
    const fixedAnalyses = AnalisesDisponiveis.flatMap((definition, index) => {
      const rule = rulesByCode.get(definition.code) ?? null;
      if (!this.shouldExecuteFixedDefinition(rule)) return [];

      return [
        {
          definition,
          rule,
          metadata: this.resolveMetadata(definition, rule, index),
        },
      ];
    }).sort(
      (current, next) =>
        current.metadata.executionOrder - next.metadata.executionOrder ||
        current.definition.code.localeCompare(next.definition.code),
    );

    return {
      fixedAnalyses,
      officialRulesByCode,
      standaloneOfficialRules: officialRules.filter(
        (rule) => !fixedCodes.has(rule.code),
      ),
      shadowRules: rules.filter((rule) => this.isShadowRule(rule)),
    };
  }

  buildFixedFallbackCatalog(): EffectiveSpedAnalysisCatalog {
    return this.build([]);
  }

  private shouldExecuteFixedDefinition(rule: EffectiveSpedRule | null) {
    if (!rule) return true;
    if (!this.isGroupEnabled(rule)) return false;

    if (rule.source === SpedRuleSource.FIXED_CODE) {
      return (
        rule.active &&
        rule.operationalMode === SpedRuleOperationalMode.FIXED_ONLY
      );
    }

    // A configuravel substitui a fixa somente quando estiver oficial e valida.
    // Nos demais modos a fixa continua sendo o resultado oficial/fallback.
    return true;
  }

  private isOfficialRule(rule: EffectiveSpedRule) {
    return (
      rule.source === SpedRuleSource.CONFIGURABLE &&
      rule.kind === SpedRuleKind.ITEM_PREDICATE &&
      rule.active &&
      rule.operationalMode ===
        SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL &&
      rule.currentVersion?.status === SpedRuleVersionStatus.PUBLISHED &&
      this.isGroupEnabled(rule)
    );
  }

  private isShadowRule(rule: EffectiveSpedRule) {
    return (
      rule.source === SpedRuleSource.CONFIGURABLE &&
      SHADOW_KINDS.has(rule.kind) &&
      rule.active &&
      rule.operationalMode === SpedRuleOperationalMode.SHADOW &&
      rule.currentVersion?.status === SpedRuleVersionStatus.PUBLISHED &&
      this.isGroupEnabled(rule)
    );
  }

  private isGroupEnabled(rule: EffectiveSpedRule) {
    return (
      !rule.group ||
      (rule.group.active && rule.group.deletedAt === null)
    );
  }

  private getSkipReason(rule: EffectiveSpedRule) {
    if (!this.isGroupEnabled(rule)) return 'group_inactive';
    if (!rule.active) return 'rule_inactive';
    if (!rule.currentVersion) return 'current_version_missing';
    if (rule.currentVersion.status !== SpedRuleVersionStatus.PUBLISHED) {
      return 'current_version_not_published';
    }
    if (
      rule.operationalMode === SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL &&
      rule.kind !== SpedRuleKind.ITEM_PREDICATE
    ) {
      return 'official_engine_not_supported';
    }
    return `operational_mode_${rule.operationalMode.toLowerCase()}`;
  }

  private resolveMetadata(
    definition: SpedAnalysisDefinition,
    rule: EffectiveSpedRule | null,
    index: number,
  ): EffectiveSpedAnalysisMetadata {
    return {
      ruleId: rule?.id ?? null,
      name: rule?.name ?? definition.description,
      description: rule?.description ?? definition.description,
      groupName: rule?.group?.name ?? definition.groupName,
      severity:
        rule?.severity ?? (definition.severity as SpedRuleSeverity),
      executionOrder: rule?.executionOrder ?? (index + 1) * 10,
      operationalMode:
        rule?.operationalMode ?? SpedRuleOperationalMode.FIXED_ONLY,
    };
  }
}
