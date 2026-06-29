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
import { ItemPredicateEvaluator } from './configurable-rules/item-predicate-evaluator';
import { toPrismaJson } from './configurable-rules/sped-rule-checksum';
import {
  SpedAnalysisExecutionStatus,
  type SpedAnalysisContext,
  type SpedAnalysisDefinition,
  type SpedAnalysisField,
  type SpedAnalysisIssue,
} from './contracts/sped-analysis.contract';

export type OfficialRuleWithVersion = Prisma.SpedRuleGetPayload<{
  include: {
    currentVersion: {
      include: {
        exceptions: true;
      };
    };
    group: true;
  };
}>;

type OfficialExecutionDraft = {
  ruleId: number;
  ruleVersionId: number;
  checksum: string;
  durationMs: number;
  issueCount: number;
  startedAt: Date;
  summary: Record<string, unknown>;
  sampleIssues: SpedAnalysisIssue[];
};

export type OfficialItemPredicateOutcome = {
  issues: SpedAnalysisIssue[];
  fields: SpedAnalysisField[];
  source: 'FIXED_CODE' | 'CONFIGURABLE';
  fallbackUsed: boolean;
  execution?: OfficialExecutionDraft;
};

@Injectable()
export class SpedOfficialItemPredicateService {
  private readonly logger = new Logger(SpedOfficialItemPredicateService.name);
  private readonly evaluator = new ItemPredicateEvaluator();

  constructor(private readonly prisma: PrismaService) {}

  async findOfficialRulesByCode(preloadedRules?: OfficialRuleWithVersion[]) {
    const rules = preloadedRules ?? (await this.findOfficialRules());
    const byCode = new Map<string, OfficialRuleWithVersion>();

    for (const rule of rules) {
      const version = rule.currentVersion;
      if (!version || version.status !== SpedRuleVersionStatus.PUBLISHED) {
        this.logger.warn(
          'SPED official ITEM_PREDICATE code=' +
            rule.code +
            ' status=' +
            SpedAnalysisExecutionStatus.SKIPPED +
            ' reason=published_version_not_found',
        );
        continue;
      }

      byCode.set(rule.code, rule);
    }

    return byCode;
  }

  async executeOrFallback(args: {
    rule: OfficialRuleWithVersion;
    fixedAnalysis: SpedAnalysisDefinition;
    context: SpedAnalysisContext;
    arquivoAnaliseId: number;
  }): Promise<OfficialItemPredicateOutcome> {
    const version = args.rule.currentVersion;
    if (!version) {
      return this.executeFixedFallback(args.fixedAnalysis, args.context);
    }

    const startedAt = new Date();
    const startedMs = Date.now();

    try {
      const payload = this.evaluator.evaluate(
        version.definition,
        version.resultDefinition,
        args.context,
        { exceptions: version.exceptions },
      );
      const durationMs = Date.now() - startedMs;

      this.logger.log(
        'SPED official ITEM_PREDICATE code=' +
          args.rule.code +
          ' status=' +
          SpedAnalysisExecutionStatus.SUCCESS +
          ' durationMs=' +
          durationMs +
          ' issues=' +
          payload.errors.length,
      );

      return {
        issues: payload.errors,
        fields: payload.fields.length
          ? [...payload.fields]
          : [...args.fixedAnalysis.fields],
        source: 'CONFIGURABLE',
        fallbackUsed: false,
        execution: {
          ruleId: args.rule.id,
          ruleVersionId: version.id,
          checksum: version.checksum,
          durationMs,
          issueCount: payload.errors.length,
          startedAt,
          summary: {
            mode: 'CONFIGURABLE_OFFICIAL',
            fixedAnalysisCode: args.fixedAnalysis.code,
            checksum: version.checksum,
            fallbackUsed: false,
            source: 'CONFIGURABLE',
            ruleName: args.rule.name,
            groupName: args.rule.group?.name ?? null,
            severity: args.rule.severity,
            kind: args.rule.kind,
            configurableSummary: payload.summary,
          },
          sampleIssues: payload.errors.slice(0, 20),
        },
      };
    } catch (error) {
      const durationMs = Date.now() - startedMs;
      const errorMessage = this.getErrorMessage(error);

      this.logger.error(
        'SPED official ITEM_PREDICATE code=' +
          args.rule.code +
          ' status=' +
          SpedAnalysisExecutionStatus.FAILED +
          ' durationMs=' +
          durationMs +
          ' fallback=fixed_code' +
          ' error=' +
          errorMessage,
        error instanceof Error ? error.stack : undefined,
      );

      await this.persistExecution({
        ruleId: args.rule.id,
        ruleVersionId: version.id,
        arquivoAnaliseId: args.arquivoAnaliseId,
        analysisResultId: null,
        mode: SpedRuleExecutionMode.OFFICIAL,
        status: SpedRuleExecutionStatus.FAILED,
        issueCount: null,
        durationMs,
        errorMessage,
        startedAt,
        summary: {
          mode: 'CONFIGURABLE_OFFICIAL',
          fixedAnalysisCode: args.fixedAnalysis.code,
          checksum: version.checksum,
          fallbackUsed: true,
          fallbackSource: 'FIXED_CODE',
          source: 'CONFIGURABLE',
          ruleName: args.rule.name,
          groupName: args.rule.group?.name ?? null,
          severity: args.rule.severity,
          kind: args.rule.kind,
        },
        sampleIssues: [],
      });

      const fallback = this.executeFixedFallback(args.fixedAnalysis, args.context);
      return {
        ...fallback,
        fallbackUsed: true,
      };
    }
  }

  async executeStandalone(args: {
    rule: OfficialRuleWithVersion;
    context: SpedAnalysisContext;
    arquivoAnaliseId: number;
  }): Promise<OfficialItemPredicateOutcome | null> {
    const version = args.rule.currentVersion;
    if (!version) {
      this.logger.warn(
        'SPED official ITEM_PREDICATE code=' +
          args.rule.code +
          ' status=' +
          SpedAnalysisExecutionStatus.SKIPPED +
          ' reason=published_version_not_found',
      );
      return null;
    }

    const startedAt = new Date();
    const startedMs = Date.now();

    try {
      const payload = this.evaluator.evaluate(
        version.definition,
        version.resultDefinition,
        args.context,
        { exceptions: version.exceptions },
      );
      const durationMs = Date.now() - startedMs;

      this.logger.log(
        'SPED official standalone ITEM_PREDICATE code=' +
          args.rule.code +
          ' status=' +
          SpedAnalysisExecutionStatus.SUCCESS +
          ' durationMs=' +
          durationMs +
          ' issues=' +
          payload.errors.length,
      );

      return {
        issues: payload.errors,
        fields: [...payload.fields],
        source: 'CONFIGURABLE',
        fallbackUsed: false,
        execution: {
          ruleId: args.rule.id,
          ruleVersionId: version.id,
          checksum: version.checksum,
          durationMs,
          issueCount: payload.errors.length,
          startedAt,
          summary: {
            mode: 'CONFIGURABLE_OFFICIAL',
            fixedAnalysisCode: null,
            checksum: version.checksum,
            fallbackUsed: false,
            source: 'CONFIGURABLE',
            ruleName: args.rule.name,
            groupName: args.rule.group?.name ?? null,
            severity: args.rule.severity,
            kind: args.rule.kind,
            configurableSummary: payload.summary,
          },
          sampleIssues: payload.errors.slice(0, 20),
        },
      };
    } catch (error) {
      const durationMs = Date.now() - startedMs;
      const errorMessage = this.getErrorMessage(error);

      this.logger.error(
        'SPED official standalone ITEM_PREDICATE code=' +
          args.rule.code +
          ' status=' +
          SpedAnalysisExecutionStatus.FAILED +
          ' durationMs=' +
          durationMs +
          ' fallback=none' +
          ' error=' +
          errorMessage,
        error instanceof Error ? error.stack : undefined,
      );

      await this.persistExecution({
        ruleId: args.rule.id,
        ruleVersionId: version.id,
        arquivoAnaliseId: args.arquivoAnaliseId,
        analysisResultId: null,
        mode: SpedRuleExecutionMode.OFFICIAL,
        status: SpedRuleExecutionStatus.FAILED,
        issueCount: null,
        durationMs,
        errorMessage,
        startedAt,
        summary: {
          mode: 'CONFIGURABLE_OFFICIAL',
          fixedAnalysisCode: null,
          checksum: version.checksum,
          fallbackUsed: false,
          fallbackSource: null,
          source: 'CONFIGURABLE',
          ruleName: args.rule.name,
          groupName: args.rule.group?.name ?? null,
          severity: args.rule.severity,
          kind: args.rule.kind,
        },
        sampleIssues: [],
      });

      return null;
    }
  }

  async persistOfficialSuccess(args: {
    arquivoAnaliseId: number;
    analysisResultId?: bigint | number | null;
    execution: OfficialExecutionDraft;
  }) {
    await this.persistExecution({
      ruleId: args.execution.ruleId,
      ruleVersionId: args.execution.ruleVersionId,
      arquivoAnaliseId: args.arquivoAnaliseId,
      analysisResultId: args.analysisResultId ?? null,
      mode: SpedRuleExecutionMode.OFFICIAL,
      status: SpedRuleExecutionStatus.SUCCESS,
      issueCount: args.execution.issueCount,
      durationMs: args.execution.durationMs,
      errorMessage: null,
      startedAt: args.execution.startedAt,
      summary: args.execution.summary,
      sampleIssues: args.execution.sampleIssues,
    });
  }

  private findOfficialRules() {
    return this.prisma.spedRule.findMany({
      where: {
        source: SpedRuleSource.CONFIGURABLE,
        kind: SpedRuleKind.ITEM_PREDICATE,
        operationalMode: SpedRuleOperationalMode.CONFIGURABLE_OFFICIAL,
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
        group: true,
      },
      orderBy: [{ executionOrder: 'asc' }, { code: 'asc' }],
    });
  }

  private executeFixedFallback(
    fixedAnalysis: SpedAnalysisDefinition,
    context: SpedAnalysisContext,
  ): OfficialItemPredicateOutcome {
    return {
      issues: fixedAnalysis.execute(
        context.notas,
        context.itens0200,
        context.registros0400,
      ),
      fields: [...fixedAnalysis.fields],
      source: 'FIXED_CODE',
      fallbackUsed: false,
    };
  }

  private async persistExecution(args: {
    ruleId: number;
    ruleVersionId: number;
    arquivoAnaliseId: number;
    analysisResultId: bigint | number | null;
    mode: SpedRuleExecutionMode;
    status: SpedRuleExecutionStatus;
    issueCount: number | null;
    durationMs: number;
    errorMessage: string | null;
    startedAt: Date;
    summary: Record<string, unknown>;
    sampleIssues: SpedAnalysisIssue[];
  }) {
    try {
      await this.prisma.spedRuleExecution.create({
        data: {
          ruleId: args.ruleId,
          ruleVersionId: args.ruleVersionId,
          arquivoAnaliseId: args.arquivoAnaliseId,
          analysisResultId: args.analysisResultId,
          mode: args.mode,
          status: args.status,
          issueCount: args.issueCount,
          durationMs: args.durationMs,
          errorMessage: args.errorMessage,
          startedAt: args.startedAt,
          finishedAt: new Date(),
          summary: toPrismaJson(args.summary),
          sampleIssues: toPrismaJson(args.sampleIssues),
        },
      });
    } catch (error) {
      this.logger.error(
        'SPED official ITEM_PREDICATE persistence status=' +
          SpedAnalysisExecutionStatus.FAILED +
          ' ruleId=' +
          args.ruleId +
          ' error=' +
          this.getErrorMessage(error),
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}
