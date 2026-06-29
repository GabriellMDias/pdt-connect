import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  SpedRuleExecutionMode,
  SpedRuleExecutionStatus,
  SpedRuleKind,
  SpedRuleOperationalMode,
  SpedRuleSource,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import {
  SpedAnalysisExecutionStatus,
  type SpedAnalysisContext,
  type SpedAnalysisIssue,
  type SpedAnalysisResultPayload,
} from './contracts/sped-analysis.contract';
import { AggregateReconciliationEvaluator } from './configurable-rules/aggregate-reconciliation-evaluator';
import { ItemPredicateEvaluator } from './configurable-rules/item-predicate-evaluator';
import { LookupPredicateEvaluator } from './configurable-rules/lookup-predicate-evaluator';
import { ReportProjectionEvaluator } from './configurable-rules/report-projection-evaluator';
import type { EffectiveSpedRule } from './sped-effective-analysis-catalog.service';

type FixedAnalysisSnapshot = {
  issues: SpedAnalysisIssue[];
};

type RunShadowItemPredicateArgs = {
  arquivoAnaliseId: number;
  context: SpedAnalysisContext;
  fixedResultsByCode: Map<string, FixedAnalysisSnapshot>;
  rules?: EffectiveSpedRule[];
};

type ShadowComparisonSummary = {
  mode: 'SHADOW';
  fixedAnalysisCode: string;
  fixedIssueCount: number | null;
  configurableIssueCount: number;
  configurableSummary?: Record<string, unknown> | null;
  countMatches: boolean | null;
  contentMatches: boolean | null;
  matchedContentCount: number | null;
  missingInConfigurableCount: number | null;
  extraInConfigurableCount: number | null;
  missingInConfigurableSample: SpedAnalysisIssue[];
  extraInConfigurableSample: SpedAnalysisIssue[];
};

@Injectable()
export class SpedShadowItemPredicateService {
  private readonly logger = new Logger(SpedShadowItemPredicateService.name);
  private readonly itemPredicateEvaluator = new ItemPredicateEvaluator();
  private readonly lookupPredicateEvaluator = new LookupPredicateEvaluator();
  private readonly aggregateReconciliationEvaluator =
    new AggregateReconciliationEvaluator();
  private readonly reportProjectionEvaluator = new ReportProjectionEvaluator();

  constructor(private readonly prisma: PrismaService) {}

  async run(args: RunShadowItemPredicateArgs): Promise<void> {
    let rules: Awaited<ReturnType<typeof this.findShadowRules>>;

    try {
      rules = args.rules ?? (await this.findShadowRules());
    } catch (error) {
      this.logger.error(
        'SPED shadow configurable load status=' +
          SpedAnalysisExecutionStatus.FAILED +
          ' error=' +
          this.getErrorMessage(error),
        error instanceof Error ? error.stack : undefined,
      );
      return;
    }

    for (const rule of rules) {
      const version = rule.currentVersion;
      if (!version || version.status !== SpedRuleVersionStatus.PUBLISHED) {
        this.logger.warn(
          'SPED shadow configurable code=' +
            rule.code +
            ' status=' +
            SpedAnalysisExecutionStatus.SKIPPED +
            ' reason=published_version_not_found',
        );
        continue;
      }

      const startedAt = new Date();
      const executionStartedAt = Date.now();

      try {
        const payload = this.evaluateRule(rule.kind, version, args.context);
        const durationMs = Date.now() - executionStartedAt;
        const fixedSnapshot = args.fixedResultsByCode.get(rule.code) ?? null;
        const summary = this.buildComparisonSummary(
          rule.code,
          fixedSnapshot?.issues ?? null,
          payload.errors,
          payload.summary,
        );

        await this.persistExecution({
          ruleId: rule.id,
          ruleVersionId: version.id,
          arquivoAnaliseId: args.arquivoAnaliseId,
          status: SpedRuleExecutionStatus.SUCCESS,
          issueCount: payload.errors.length,
          durationMs,
          startedAt,
          errorMessage: null,
          summary,
          sampleIssues: payload.errors.slice(0, 20),
        });

        this.logger.log(
          'SPED shadow configurable code=' +
          rule.code +
            ' kind=' +
            rule.kind +
            ' status=' +
            SpedAnalysisExecutionStatus.SUCCESS +
            ' durationMs=' +
            durationMs +
            ' fixedIssues=' +
            (summary.fixedIssueCount ?? 'unmatched') +
            ' configurableIssues=' +
            summary.configurableIssueCount +
            ' countMatches=' +
            summary.countMatches +
            ' contentMatches=' +
            summary.contentMatches +
            ' exceptionsApplied=' +
            (payload.summary.exceptionsApplied ?? 0),
        );
      } catch (error) {
        const durationMs = Date.now() - executionStartedAt;
        const errorMessage = this.getErrorMessage(error);

        this.logger.error(
          'SPED shadow configurable code=' +
            rule.code +
            ' kind=' +
            rule.kind +
            ' status=' +
            SpedAnalysisExecutionStatus.FAILED +
            ' durationMs=' +
            durationMs +
            ' error=' +
            errorMessage,
          error instanceof Error ? error.stack : undefined,
        );

        await this.persistExecution({
          ruleId: rule.id,
          ruleVersionId: version.id,
          arquivoAnaliseId: args.arquivoAnaliseId,
          status: SpedRuleExecutionStatus.FAILED,
          issueCount: null,
          durationMs,
          startedAt,
          errorMessage,
          summary: {
            mode: 'SHADOW',
            fixedAnalysisCode: rule.code,
            fixedIssueCount: args.fixedResultsByCode.get(rule.code)?.issues.length ?? null,
            configurableIssueCount: 0,
            configurableSummary: null,
            countMatches: null,
            contentMatches: null,
            matchedContentCount: null,
            missingInConfigurableCount: null,
            extraInConfigurableCount: null,
            missingInConfigurableSample: [],
            extraInConfigurableSample: [],
          },
          sampleIssues: [],
        });
      }
    }
  }

  private findShadowRules() {
    return this.prisma.spedRule.findMany({
      where: {
        source: SpedRuleSource.CONFIGURABLE,
        kind: {
          in: [
            SpedRuleKind.ITEM_PREDICATE,
            SpedRuleKind.LOOKUP_PREDICATE,
            SpedRuleKind.AGGREGATE_RECONCILIATION,
            SpedRuleKind.REPORT_PROJECTION,
          ],
        },
        operationalMode: SpedRuleOperationalMode.SHADOW,
        active: true,
        deletedAt: null,
        OR: [
          { groupId: null },
          {
            group: {
              is: {
                active: true,
                deletedAt: null,
              },
            },
          },
        ],
      },
      include: {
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
  }

  private evaluateRule(
    kind: SpedRuleKind,
    version: {
      definition: unknown;
      resultDefinition: unknown;
      exceptions?: Array<{
        id?: number;
        name?: string;
        condition: unknown;
        active?: boolean;
        order?: number;
      }>;
    },
    context: SpedAnalysisContext,
  ): SpedAnalysisResultPayload {
    switch (kind) {
      case SpedRuleKind.ITEM_PREDICATE:
        return this.itemPredicateEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
          { exceptions: version.exceptions ?? [] },
        );
      case SpedRuleKind.LOOKUP_PREDICATE:
        return this.lookupPredicateEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
          { exceptions: version.exceptions ?? [] },
        );
      case SpedRuleKind.AGGREGATE_RECONCILIATION:
        return this.aggregateReconciliationEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
        );
      case SpedRuleKind.REPORT_PROJECTION:
        return this.reportProjectionEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
        );
      default:
        throw new Error('Tipo de regra SPED nao suportado no shadow mode.');
    }
  }

  private async persistExecution(args: {
    ruleId: number;
    ruleVersionId: number;
    arquivoAnaliseId: number;
    status: SpedRuleExecutionStatus;
    issueCount: number | null;
    durationMs: number;
    startedAt: Date;
    errorMessage: string | null;
    summary: ShadowComparisonSummary;
    sampleIssues: SpedAnalysisIssue[];
  }) {
    try {
      await this.prisma.spedRuleExecution.create({
        data: {
          ruleId: args.ruleId,
          ruleVersionId: args.ruleVersionId,
          arquivoAnaliseId: args.arquivoAnaliseId,
          mode: SpedRuleExecutionMode.SHADOW,
          status: args.status,
          issueCount: args.issueCount,
          durationMs: args.durationMs,
          errorMessage: args.errorMessage,
          startedAt: args.startedAt,
          finishedAt: new Date(),
          summary: this.toJson(args.summary),
          sampleIssues: this.toJson(args.sampleIssues),
        },
      });
    } catch (error) {
      this.logger.error(
        'SPED shadow configurable persistence status=' +
          SpedAnalysisExecutionStatus.FAILED +
          ' ruleId=' +
          args.ruleId +
          ' error=' +
          this.getErrorMessage(error),
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private buildComparisonSummary(
    fixedAnalysisCode: string,
    fixedIssues: SpedAnalysisIssue[] | null,
    configurableIssues: SpedAnalysisIssue[],
    configurableSummary: Record<string, unknown>,
  ): ShadowComparisonSummary {
    if (!fixedIssues) {
      return {
        mode: 'SHADOW',
        fixedAnalysisCode,
        fixedIssueCount: null,
        configurableIssueCount: configurableIssues.length,
        configurableSummary,
        countMatches: null,
        contentMatches: null,
        matchedContentCount: null,
        missingInConfigurableCount: null,
        extraInConfigurableCount: null,
        missingInConfigurableSample: [],
        extraInConfigurableSample: configurableIssues.slice(0, 5),
      };
    }

    const fixedSet = new Set(fixedIssues.map((issue) => stableStringify(issue)));
    const configurableSet = new Set(
      configurableIssues.map((issue) => stableStringify(issue)),
    );
    const missingInConfigurable = fixedIssues.filter(
      (issue) => !configurableSet.has(stableStringify(issue)),
    );
    const extraInConfigurable = configurableIssues.filter(
      (issue) => !fixedSet.has(stableStringify(issue)),
    );
    const matchedContentCount =
      fixedIssues.length - missingInConfigurable.length;

    return {
      mode: 'SHADOW',
      fixedAnalysisCode,
      fixedIssueCount: fixedIssues.length,
      configurableIssueCount: configurableIssues.length,
      configurableSummary,
      countMatches: fixedIssues.length === configurableIssues.length,
      contentMatches:
        missingInConfigurable.length === 0 && extraInConfigurable.length === 0,
      matchedContentCount,
      missingInConfigurableCount: missingInConfigurable.length,
      extraInConfigurableCount: extraInConfigurable.length,
      missingInConfigurableSample: missingInConfigurable.slice(0, 5),
      extraInConfigurableSample: extraInConfigurable.slice(0, 5),
    };
  }

  private toJson(value: unknown): Prisma.InputJsonValue {
    return normalizeJsonValue(value) as Prisma.InputJsonValue;
  }

  private getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}

function stableStringify(value: unknown): string {
  return JSON.stringify(normalizeJsonValue(value));
}

function normalizeJsonValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (Array.isArray(value)) return value.map((item) => normalizeJsonValue(item));

  if (typeof value === 'object') {
    const objectValue = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};

    for (const key of Object.keys(objectValue).sort()) {
      normalized[key] = normalizeJsonValue(objectValue[key]);
    }

    return normalized;
  }

  return value;
}
