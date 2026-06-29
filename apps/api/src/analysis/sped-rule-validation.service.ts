import { BadRequestException, Injectable } from '@nestjs/common';
import {
  SpedRuleKind,
  SpedRuleSeverity,
  SpedRuleSource,
  type SpedRule,
  type SpedRuleVersion,
} from '@prisma/client';
import { CreateSpedRuleDraftDto } from './dto/sped-rule-admin.dto';
import {
  ITEM_PREDICATE_DSL_VERSION,
  ItemPredicateValidationError,
  validateItemPredicateRule,
} from './configurable-rules/item-predicate-dsl';
import {
  AggregateReconciliationValidationError,
  validateAggregateReconciliationRule,
} from './configurable-rules/aggregate-reconciliation-dsl';
import {
  LookupPredicateValidationError,
  validateLookupPredicateRule,
} from './configurable-rules/lookup-predicate-dsl';
import {
  ReportProjectionValidationError,
  validateReportProjectionRule,
} from './configurable-rules/report-projection-dsl';
import { supportsSpedRuleExceptions } from './configurable-rules/item-predicate-exceptions';
import {
  buildSpedRuleChecksum,
  normalizeJsonValue,
} from './configurable-rules/sped-rule-checksum';

type RuleIdentity = Pick<SpedRule, 'code' | 'source' | 'kind' | 'severity'>;

type VersionDefinition = Pick<
  SpedRuleVersion,
  'definition' | 'resultDefinition'
>;

export type ValidatedSpedRuleDraft = {
  definition: Record<string, unknown>;
  resultDefinition: Record<string, unknown>;
  checksum: string;
};

@Injectable()
export class SpedRuleValidationService {
  assertConfigurableRule(rule: RuleIdentity) {
    if (rule.source !== SpedRuleSource.CONFIGURABLE) {
      throw new BadRequestException(
        'Somente regras CONFIGURABLE podem possuir definicao versionada.',
      );
    }

    if (!isSupportedConfigurableKind(rule.kind)) {
      throw new BadRequestException(
        'Tipo de regra SPED configuravel nao suportado nesta etapa.',
      );
    }

    if (
      rule.kind === SpedRuleKind.REPORT_PROJECTION &&
      rule.severity !== SpedRuleSeverity.INFO
    ) {
      throw new BadRequestException(
        'Regras REPORT_PROJECTION devem usar severidade INFO.',
      );
    }

    if (
      rule.kind !== SpedRuleKind.REPORT_PROJECTION &&
      rule.severity !== SpedRuleSeverity.ERROR
    ) {
      throw new BadRequestException(
        'Regras de validacao SPED configuraveis devem usar severidade ERROR.',
      );
    }
  }

  assertManageableRule(rule: RuleIdentity) {
    this.assertConfigurableRule(rule);
  }

  assertExceptionManageableRule(rule: RuleIdentity) {
    if (
      rule.source !== SpedRuleSource.CONFIGURABLE ||
      !supportsSpedRuleExceptions(rule.kind)
    ) {
      throw new BadRequestException(
        'Nesta etapa, excecoes simples sao suportadas somente para regras CONFIGURABLE dos tipos ITEM_PREDICATE e LOOKUP_PREDICATE.',
      );
    }
  }

  buildDraft(
    rule: RuleIdentity,
    currentVersion: VersionDefinition,
    dto: CreateSpedRuleDraftDto,
  ): ValidatedSpedRuleDraft {
    this.assertConfigurableRule(rule);

    if (!dto.definition && !dto.when && dto.message === undefined) {
      throw new BadRequestException(
        'Informe definition, when ou message para criar uma versao draft.',
      );
    }

    const definition = cloneJson(
      dto.definition ?? currentVersion.definition,
    ) as Record<string, unknown>;
    const resultDefinition = cloneJson(
      currentVersion.resultDefinition,
    ) as Record<string, unknown>;

    if (dto.when) {
      definition.when = cloneJson(dto.when);
    }

    if (dto.message !== undefined) {
      definition.message = dto.message;
    }

    const message = definition.message;
    if (typeof message === 'string') {
      syncErrorIssueTemplate(resultDefinition, message);
    }

    return this.validateVersion(rule, definition, resultDefinition);
  }

  validateVersion(
    rule: RuleIdentity,
    definitionInput: unknown,
    resultDefinitionInput: unknown,
  ): ValidatedSpedRuleDraft {
    this.assertConfigurableRule(rule);

    try {
      const validated = validateConfigurableRule(
        rule,
        definitionInput,
        resultDefinitionInput,
      );

      if (validated.definition.fixedAnalysisCode !== rule.code) {
        throw new BadRequestException(
          'fixedAnalysisCode nao pode ser alterado e deve continuar igual ao code da regra.',
        );
      }

      return {
        definition: validated.definition as unknown as Record<string, unknown>,
        resultDefinition: validated.resultDefinition as unknown as Record<
          string,
          unknown
        >,
        checksum: buildSpedRuleChecksum(
          validated.definition,
          validated.resultDefinition,
        ),
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      if (
        error instanceof ItemPredicateValidationError ||
        error instanceof LookupPredicateValidationError ||
        error instanceof AggregateReconciliationValidationError ||
        error instanceof ReportProjectionValidationError
      ) {
        throw new BadRequestException(error.message);
      }

      throw error;
    }
  }

  buildInitialVersion(
    rule: RuleIdentity,
    definitionInput: unknown,
    resultDefinitionInput: unknown,
  ): ValidatedSpedRuleDraft {
    this.assertConfigurableRule(rule);
    const clonedDefinition = cloneJson(definitionInput);
    const definitionInputRecord =
      clonedDefinition &&
      typeof clonedDefinition === 'object' &&
      !Array.isArray(clonedDefinition)
        ? (clonedDefinition as Record<string, unknown>)
        : {};

    const definition = {
      ...(rule.kind === SpedRuleKind.ITEM_PREDICATE
        ? {
            dslVersion: ITEM_PREDICATE_DSL_VERSION,
            kind: SpedRuleKind.ITEM_PREDICATE,
            root: 'C170',
            severity: SpedRuleSeverity.ERROR,
          }
        : {}),
      fixedAnalysisCode: rule.code,
      ...definitionInputRecord,
    };

    return this.validateVersion(rule, definition, resultDefinitionInput);
  }
}

function validateConfigurableRule(
  rule: RuleIdentity,
  definitionInput: unknown,
  resultDefinitionInput: unknown,
) {
  switch (rule.kind) {
    case SpedRuleKind.ITEM_PREDICATE:
      return validateItemPredicateRule(definitionInput, resultDefinitionInput);
    case SpedRuleKind.LOOKUP_PREDICATE:
      return validateLookupPredicateRule(definitionInput, resultDefinitionInput);
    case SpedRuleKind.AGGREGATE_RECONCILIATION:
      return validateAggregateReconciliationRule(
        definitionInput,
        resultDefinitionInput,
      );
    case SpedRuleKind.REPORT_PROJECTION:
      return validateReportProjectionRule(definitionInput, resultDefinitionInput);
    default:
      throw new BadRequestException(
        'Tipo de regra SPED configuravel nao suportado nesta etapa.',
      );
  }
}

function isSupportedConfigurableKind(kind: SpedRuleKind) {
  return (
    kind === SpedRuleKind.ITEM_PREDICATE ||
    kind === SpedRuleKind.LOOKUP_PREDICATE ||
    kind === SpedRuleKind.AGGREGATE_RECONCILIATION ||
    kind === SpedRuleKind.REPORT_PROJECTION
  );
}

function syncErrorIssueTemplate(
  resultDefinition: Record<string, unknown>,
  message: string,
) {
  const issueFields = resultDefinition.issueFields;
  if (Array.isArray(issueFields)) {
    syncTemplateField(issueFields, message);
  }

  const rowFields = resultDefinition.rowFields;
  if (Array.isArray(rowFields)) {
    syncTemplateField(rowFields, message);
  }
}

function syncTemplateField(fields: unknown[], message: string) {
  for (const field of fields) {
    if (!field || typeof field !== 'object' || Array.isArray(field)) continue;

    const fieldRecord = field as Record<string, unknown>;
    if (fieldRecord.name === 'erro' && 'template' in fieldRecord) {
      fieldRecord.template = message;
    }
  }
}

function cloneJson(value: unknown): unknown {
  return normalizeJsonValue(value);
}
