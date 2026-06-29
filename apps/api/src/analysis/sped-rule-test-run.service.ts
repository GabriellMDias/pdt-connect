import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { stat } from 'fs/promises';
import {
  SpedRuleKind,
  SpedRuleExecutionStatus,
  SpedRuleVersionStatus,
} from '@prisma/client';
import { PrismaService } from 'src/db/prisma/prisma.service';
import { AnalisesDisponiveis } from './analisesSped/analises-disponiveis';
import { AggregateReconciliationEvaluator } from './configurable-rules/aggregate-reconciliation-evaluator';
import { ItemPredicateEvaluator } from './configurable-rules/item-predicate-evaluator';
import { LookupPredicateEvaluator } from './configurable-rules/lookup-predicate-evaluator';
import { ReportProjectionEvaluator } from './configurable-rules/report-projection-evaluator';
import {
  normalizeJsonValue,
  stableStringify,
  toPrismaJson,
} from './configurable-rules/sped-rule-checksum';
import { RunSpedRuleTestDto } from './dto/sped-rule-admin.dto';
import {
  SpedAnalysisContext,
  SpedAnalysisIssue,
} from './contracts/sped-analysis.contract';
import { SpedFileContextService } from './sped-file-context.service';
import { SpedStorageService } from './sped-storage.service';
import { SpedRuleValidationService } from './sped-rule-validation.service';

const MAX_RETURNED_ISSUES = 100;
const MAX_DIVERGENCE_SAMPLE = 25;
const DRY_RUN_TIMEOUT_MS = 30_000;

type DryRunSummary = {
  fixedAnalysisCode: string;
  fixedCount: number | null;
  configurableCount: number;
  difference: number | null;
  countMatches: boolean | null;
  contentMatches: boolean | null;
  divergenceCount: number | null;
  missingInConfigurableCount: number | null;
  extraInConfigurableCount: number | null;
  fixedErrorMessage: string | null;
};

@Injectable()
export class SpedRuleTestRunService {
  private readonly itemPredicateEvaluator = new ItemPredicateEvaluator();
  private readonly lookupPredicateEvaluator = new LookupPredicateEvaluator();
  private readonly aggregateReconciliationEvaluator =
    new AggregateReconciliationEvaluator();
  private readonly reportProjectionEvaluator = new ReportProjectionEvaluator();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SpedStorageService,
    private readonly contextService: SpedFileContextService,
    private readonly validator: SpedRuleValidationService,
  ) {}

  async run(ruleId: number, dto: RunSpedRuleTestDto, userId?: number | null) {
    const rule = await this.prisma.spedRule.findUnique({
      where: { id: ruleId },
      include: { currentVersion: true },
    });

    if (!rule) {
      throw new NotFoundException('Regra SPED nao encontrada.');
    }

    this.validator.assertManageableRule(rule);

    const version = await this.findVersion(rule.id, dto.versionId);
    const arquivo = await this.prisma.arquivoAnalise.findUnique({
      where: { id: dto.arquivoAnaliseId },
      select: {
        id: true,
        arquivoNome: true,
        arquivoNomeArmazenado: true,
        caminhoRelativo: true,
        tamanhoBytes: true,
        storeId: true,
      },
    });

    if (!arquivo) {
      throw new NotFoundException('Arquivo SPED nao encontrado.');
    }

    await this.assertCanUseArquivo(userId, arquivo.storeId);

    const startedAt = new Date();
    const startedMs = Date.now();

    try {
      const filePath = this.storage.resolveStoredFilePath({
        relativePath: arquivo.caminhoRelativo,
        storedName: arquivo.arquivoNomeArmazenado,
      });
      const fileStats = await stat(filePath).catch(() => null);

      if (!fileStats?.isFile()) {
        throw new NotFoundException(
          'Arquivo SPED fisico nao encontrado no storage configurado.',
        );
      }

      const context = await withTimeout(
        this.contextService.parseFile(filePath),
        DRY_RUN_TIMEOUT_MS,
      );
      const payload = this.evaluateRule(rule.kind, version, context);
      const comparison = this.compareWithFixedRule(
        getFixedAnalysisCode(version.definition),
        payload.errors,
        context,
      );
      const durationMs = Date.now() - startedMs;
      const sample = payload.errors.slice(0, MAX_RETURNED_ISSUES);

      const testRun = await this.prisma.spedRuleTestRun.create({
        data: {
          ruleVersionId: version.id,
          arquivoAnaliseId: arquivo.id,
          status: SpedRuleExecutionStatus.SUCCESS,
          summary: toPrismaJson({
            ...comparison.summary,
            configurableSummary: payload.summary,
          }),
          issues: toPrismaJson({
            sample,
            missingInConfigurableSample: comparison.missingInConfigurableSample,
            extraInConfigurableSample: comparison.extraInConfigurableSample,
          }),
          durationMs,
          createdByUserId: normalizeUserId(userId),
          startedAt,
          finishedAt: new Date(),
        },
      });

      return {
        testRunId: testRun.id.toString(),
        status: SpedRuleExecutionStatus.SUCCESS,
        durationMs,
        ruleId: rule.id,
        ruleVersionId: version.id,
        version: version.version,
        versionStatus: version.status,
        arquivoAnaliseId: arquivo.id,
        arquivoNome: arquivo.arquivoNome,
        fixedAnalysisCode: comparison.summary.fixedAnalysisCode,
        fixedCount: comparison.summary.fixedCount,
        configurableCount: comparison.summary.configurableCount,
        configurableSummary: payload.summary,
        difference: comparison.summary.difference,
        divergenceCount: comparison.summary.divergenceCount,
        countMatches: comparison.summary.countMatches,
        contentMatches: comparison.summary.contentMatches,
        fixedErrorMessage: comparison.summary.fixedErrorMessage,
        sample,
        missingInConfigurableSample: comparison.missingInConfigurableSample,
        extraInConfigurableSample: comparison.extraInConfigurableSample,
      };
    } catch (error) {
      const durationMs = Date.now() - startedMs;
      const errorMessage = getErrorMessage(error);

      await this.prisma.spedRuleTestRun.create({
        data: {
          ruleVersionId: version.id,
          arquivoAnaliseId: arquivo.id,
          status: SpedRuleExecutionStatus.FAILED,
          summary: toPrismaJson({
            fixedAnalysisCode: getFixedAnalysisCode(version.definition),
            errorMessage,
          }),
          issues: toPrismaJson([]),
          durationMs,
          errorMessage,
          createdByUserId: normalizeUserId(userId),
          startedAt,
          finishedAt: new Date(),
        },
      });

      if (error instanceof NotFoundException) throw error;
      if (error instanceof BadRequestException) throw error;

      throw new BadRequestException(
        'Nao foi possivel executar o teste da regra SPED: ' + errorMessage,
      );
    }
  }

  private async findVersion(ruleId: number, versionId?: number) {
    if (versionId) {
      const version = await this.prisma.spedRuleVersion.findFirst({
        where: { id: versionId, ruleId },
        include: {
          exceptions: {
            orderBy: [{ order: 'asc' }, { id: 'asc' }],
          },
        },
      });

      if (!version) {
        throw new NotFoundException('Versao da regra SPED nao encontrada.');
      }

      if (
        version.status !== SpedRuleVersionStatus.DRAFT &&
        version.status !== SpedRuleVersionStatus.PUBLISHED
      ) {
        throw new BadRequestException(
          'Somente versoes DRAFT ou PUBLISHED podem ser testadas.',
        );
      }

      return version;
    }

    const draft = await this.prisma.spedRuleVersion.findFirst({
      where: {
        ruleId,
        status: SpedRuleVersionStatus.DRAFT,
      },
      include: {
        exceptions: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ version: 'desc' }],
    });

    if (draft) return draft;

    const rule = await this.prisma.spedRule.findUnique({
      where: { id: ruleId },
      include: {
        currentVersion: {
          include: {
            exceptions: {
              orderBy: [{ order: 'asc' }, { id: 'asc' }],
            },
          },
        },
      },
    });

    if (!rule?.currentVersion) {
      throw new NotFoundException('Regra SPED sem versao para teste.');
    }

    return rule.currentVersion;
  }

  private async assertCanUseArquivo(userId: number | null | undefined, storeId: number) {
    if (!userId || userId === 0) return;

    const grants = await this.prisma.userPermission.findMany({
      where: {
        userId,
        permission: { code: 'sped:consultarRelatorioSPED' },
      },
      select: { storeId: true },
    });

    const hasGlobalGrant = grants.some((grant) => grant.storeId === null);
    const hasStoreGrant =
      storeId === 0
        ? grants.length > 0
        : grants.some((grant) => grant.storeId === storeId);

    if (!hasGlobalGrant && !hasStoreGrant) {
      throw new ForbiddenException(
        'Voce nao tem permissao para testar regras neste arquivo SPED.',
      );
    }
  }

  private compareWithFixedRule(
    fixedAnalysisCode: string,
    configurableIssues: SpedAnalysisIssue[],
    context: SpedAnalysisContext,
  ) {
    const fixedAnalysis = AnalisesDisponiveis.find(
      (analysis) => analysis.code === fixedAnalysisCode,
    );

    if (!fixedAnalysis) {
      return {
        summary: {
          fixedAnalysisCode,
          fixedCount: null,
          configurableCount: configurableIssues.length,
          difference: null,
          countMatches: null,
          contentMatches: null,
          divergenceCount: null,
          missingInConfigurableCount: null,
          extraInConfigurableCount: null,
          fixedErrorMessage: 'Analise fixa equivalente nao encontrada.',
        } satisfies DryRunSummary,
        missingInConfigurableSample: [],
        extraInConfigurableSample: configurableIssues.slice(0, MAX_DIVERGENCE_SAMPLE),
      };
    }

    let fixedIssues: SpedAnalysisIssue[];
    try {
      fixedIssues = fixedAnalysis.execute(
        context.notas,
        context.itens0200,
        context.registros0400,
      );
    } catch (error) {
      return {
        summary: {
          fixedAnalysisCode,
          fixedCount: null,
          configurableCount: configurableIssues.length,
          difference: null,
          countMatches: null,
          contentMatches: null,
          divergenceCount: null,
          missingInConfigurableCount: null,
          extraInConfigurableCount: null,
          fixedErrorMessage: getErrorMessage(error),
        } satisfies DryRunSummary,
        missingInConfigurableSample: [],
        extraInConfigurableSample: configurableIssues.slice(0, MAX_DIVERGENCE_SAMPLE),
      };
    }

    const fixedKeys = new Set(fixedIssues.map((issue) => issueComparisonKey(issue)));
    const configurableKeys = new Set(
      configurableIssues.map((issue) => issueComparisonKey(issue)),
    );
    const missingInConfigurable = fixedIssues.filter(
      (issue) => !configurableKeys.has(issueComparisonKey(issue)),
    );
    const extraInConfigurable = configurableIssues.filter(
      (issue) => !fixedKeys.has(issueComparisonKey(issue)),
    );
    const divergenceCount =
      missingInConfigurable.length + extraInConfigurable.length;

    return {
      summary: {
        fixedAnalysisCode,
        fixedCount: fixedIssues.length,
        configurableCount: configurableIssues.length,
        difference: configurableIssues.length - fixedIssues.length,
        countMatches: fixedIssues.length === configurableIssues.length,
        contentMatches: divergenceCount === 0,
        divergenceCount,
        missingInConfigurableCount: missingInConfigurable.length,
        extraInConfigurableCount: extraInConfigurable.length,
        fixedErrorMessage: null,
      } satisfies DryRunSummary,
      missingInConfigurableSample: missingInConfigurable.slice(
        0,
        MAX_DIVERGENCE_SAMPLE,
      ),
      extraInConfigurableSample: extraInConfigurable.slice(
        0,
        MAX_DIVERGENCE_SAMPLE,
      ),
    };
  }

  private evaluateRule(
    kind: SpedRuleKind,
    version: Awaited<ReturnType<typeof this.findVersion>>,
    context: SpedAnalysisContext,
  ) {
    switch (kind) {
      case SpedRuleKind.ITEM_PREDICATE:
        return this.itemPredicateEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
          { exceptions: version.exceptions },
        );
      case SpedRuleKind.LOOKUP_PREDICATE:
        return this.lookupPredicateEvaluator.evaluate(
          version.definition,
          version.resultDefinition,
          context,
          { exceptions: version.exceptions },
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
        throw new BadRequestException(
          'Tipo de regra SPED nao suportado no dry-run.',
        );
    }
  }
}

function getFixedAnalysisCode(definition: unknown) {
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
    return '';
  }

  const value = (definition as Record<string, unknown>).fixedAnalysisCode;
  return typeof value === 'string' ? value : '';
}

function issueComparisonKey(issue: SpedAnalysisIssue) {
  const key = {
    chave: issue.chave ?? null,
    numDoc: issue.numDoc ?? null,
    codItem: issue.codItem ?? null,
    cfop: issue.cfop ?? null,
    cstICMS: issue.cstICMS ?? issue.cstIcms ?? null,
    valorICMS: issue.valorICMS ?? null,
  };

  if (Object.values(key).some((value) => value !== null && value !== undefined)) {
    return stableStringify(key);
  }

  return stableStringify(normalizeJsonValue(issue));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  let timeout: NodeJS.Timeout | undefined;

  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      timeout = setTimeout(
        () =>
          reject(
            new BadRequestException(
              `Tempo limite de ${timeoutMs / 1000}s excedido no teste da regra SPED.`,
            ),
          ),
        timeoutMs,
      );
    }),
  ]).finally(() => {
    if (timeout) clearTimeout(timeout);
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function normalizeUserId(userId?: number | null) {
  return userId && userId > 0 ? userId : null;
}
