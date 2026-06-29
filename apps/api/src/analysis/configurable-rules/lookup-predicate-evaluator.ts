import type {
  SpedAnalysisContext,
  SpedAnalysisIssue,
  SpedAnalysisResultPayload,
} from '../contracts/sped-analysis.contract';
import {
  buildIssue,
  buildItemRows,
  matchesConditionGroup,
  resolveItemField,
} from './configurable-rule-runtime';
import {
  matchesSpedRuleExceptionCondition,
  normalizeSpedRuleExceptions,
  type SpedRuleExceptionInput,
} from './item-predicate-exceptions';
import {
  validateLookupPredicateRule,
  type LookupPredicateFieldPath,
  type LookupPredicateOutputFieldPath,
  type ValidatedLookupPredicateRule,
} from './lookup-predicate-dsl';

type LookupPredicateEvaluatorOptions = {
  exceptions?: SpedRuleExceptionInput[];
};

export class LookupPredicateEvaluator {
  evaluate(
    definitionInput: unknown,
    resultDefinitionInput: unknown,
    context: SpedAnalysisContext,
    options: LookupPredicateEvaluatorOptions = {},
  ): SpedAnalysisResultPayload {
    const rule = validateLookupPredicateRule(
      definitionInput,
      resultDefinitionInput,
    );
    const exceptions = normalizeSpedRuleExceptions(
      options.exceptions ?? [],
      'LOOKUP_PREDICATE',
    );
    const errors: SpedAnalysisIssue[] = [];
    const rows = buildItemRows(context);
    let issuesBeforeExceptions = 0;
    let exceptionsApplied = 0;
    const exceptionHits = new Map<string, number>();

    for (const row of rows) {
      const resolve = (field: LookupPredicateFieldPath) => {
        if (
          rule.definition.missingLookupBehavior === 'FAIL' &&
          field.startsWith('0200.') &&
          !row.item0200
        ) {
          throw new Error(
            'Registro 0200 nao encontrado para o item ' + row.c170.COD_ITEM + '.',
          );
        }

        if (
          rule.definition.missingLookupBehavior === 'FAIL' &&
          field.startsWith('0400.') &&
          !row.registro0400
        ) {
          throw new Error(
            'Registro 0400 nao encontrado para a natureza ' + row.c170.COD_NAT + '.',
          );
        }

        return resolveItemField(field, row);
      };

      if (matchesConditionGroup(rule.definition.when, resolve)) {
        issuesBeforeExceptions += 1;
        const matchedException = exceptions.find((exception) =>
          matchesSpedRuleExceptionCondition(exception.condition, (field) =>
            resolveItemField(field, row),
          ),
        );

        if (matchedException) {
          exceptionsApplied += 1;
          const key =
            matchedException.id !== undefined
              ? String(matchedException.id)
              : matchedException.name || 'sem_identificador';
          exceptionHits.set(key, (exceptionHits.get(key) ?? 0) + 1);
          continue;
        }

        errors.push(buildLookupIssue(rule, row));
      }
    }

    return {
      fields: rule.resultDefinition.fields,
      errors,
      summary: {
        totalNotas: context.notas.size,
        notasComErro: errors.length,
        issuesBeforeExceptions,
        exceptionsConfigured: options.exceptions?.length ?? 0,
        exceptionsActive: exceptions.length,
        exceptionsApplied,
        exceptionHits: Object.fromEntries(exceptionHits.entries()),
      },
    };
  }
}

function buildLookupIssue(
  rule: ValidatedLookupPredicateRule,
  row: Parameters<typeof resolveItemField>[1],
): SpedAnalysisIssue {
  return buildIssue<LookupPredicateOutputFieldPath>(
    rule.resultDefinition.issueFields,
    (field) => resolveItemField(field as LookupPredicateOutputFieldPath, row),
  );
}
