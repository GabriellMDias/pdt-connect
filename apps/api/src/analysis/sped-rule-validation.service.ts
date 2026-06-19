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
  type ItemPredicateResultDefinition,
  type ItemPredicateRuleDefinition,
} from './configurable-rules/item-predicate-dsl';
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
  definition: ItemPredicateRuleDefinition;
  resultDefinition: ItemPredicateResultDefinition;
  checksum: string;
};

@Injectable()
export class SpedRuleValidationService {
  assertManageableRule(rule: RuleIdentity) {
    if (
      rule.source !== SpedRuleSource.CONFIGURABLE ||
      rule.kind !== SpedRuleKind.ITEM_PREDICATE
    ) {
      throw new BadRequestException(
        'Nesta etapa, somente regras CONFIGURABLE do tipo ITEM_PREDICATE podem ser administradas.',
      );
    }

    if (rule.severity !== SpedRuleSeverity.ERROR) {
      throw new BadRequestException(
        'Nesta etapa, somente regras SPED com severidade ERROR sao suportadas.',
      );
    }
  }

  buildDraft(
    rule: RuleIdentity,
    currentVersion: VersionDefinition,
    dto: CreateSpedRuleDraftDto,
  ): ValidatedSpedRuleDraft {
    this.assertManageableRule(rule);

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
    this.assertManageableRule(rule);

    try {
      const validated = validateItemPredicateRule(
        definitionInput,
        resultDefinitionInput,
      );

      if (validated.definition.fixedAnalysisCode !== rule.code) {
        throw new BadRequestException(
          'fixedAnalysisCode nao pode ser alterado e deve continuar igual ao code da regra.',
        );
      }

      return {
        ...validated,
        checksum: buildSpedRuleChecksum(
          validated.definition,
          validated.resultDefinition,
        ),
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      if (error instanceof ItemPredicateValidationError) {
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
    this.assertManageableRule(rule);
    const clonedDefinition = cloneJson(definitionInput);
    const definitionInputRecord =
      clonedDefinition &&
      typeof clonedDefinition === 'object' &&
      !Array.isArray(clonedDefinition)
        ? (clonedDefinition as Record<string, unknown>)
        : {};

    const definition = {
      dslVersion: ITEM_PREDICATE_DSL_VERSION,
      kind: SpedRuleKind.ITEM_PREDICATE,
      root: 'C170',
      fixedAnalysisCode: rule.code,
      severity: SpedRuleSeverity.ERROR,
      ...definitionInputRecord,
    };

    return this.validateVersion(rule, definition, resultDefinitionInput);
  }
}

function syncErrorIssueTemplate(
  resultDefinition: Record<string, unknown>,
  message: string,
) {
  const issueFields = resultDefinition.issueFields;
  if (!Array.isArray(issueFields)) return;

  for (const field of issueFields) {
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
