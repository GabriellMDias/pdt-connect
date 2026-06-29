import type {
  SpedAnalysisContext,
  SpedAnalysisIssue,
  SpedAnalysisResultPayload,
} from '../contracts/sped-analysis.contract';
import type { RegistroC170, RegistroC190 } from '../parsers/types';
import {
  buildIssue,
  resolveAggregateMetricField,
  resolveC100Field,
  type SpedAggregateRowContext,
} from './configurable-rule-runtime';
import {
  validateAggregateReconciliationRule,
  type AggregateChildFieldPath,
  type AggregateOutputFieldPath,
  type AggregateParentFieldPath,
  type ValidatedAggregateReconciliationRule,
} from './aggregate-reconciliation-dsl';

export class AggregateReconciliationEvaluator {
  evaluate(
    definitionInput: unknown,
    resultDefinitionInput: unknown,
    context: SpedAnalysisContext,
  ): SpedAnalysisResultPayload {
    const rule = validateAggregateReconciliationRule(
      definitionInput,
      resultDefinitionInput,
    );
    const errors: SpedAnalysisIssue[] = [];

    for (const [chave, nota] of context.notas.entries()) {
      const children =
        rule.definition.child === 'C170' ? nota.itens : nota.resumosC190;

      if (
        !children.length &&
        rule.definition.missingChildrenBehavior === 'IGNORE'
      ) {
        continue;
      }

      const parentValue = round(
        Number(resolveParentField(rule.definition.parentField, nota.c100) ?? 0),
        rule.definition.precision,
      );
      const childSum = round(
        children.reduce(
          (sum, child) =>
            sum + Number(resolveChildField(rule.definition.childField, child) ?? 0),
          0,
        ),
        rule.definition.precision,
      );
      const difference = round(
        Math.abs(childSum - parentValue),
        rule.definition.precision,
      );

      if (difference >= rule.definition.tolerance) {
        errors.push(
          buildAggregateIssue(rule, {
            chave,
            c100: nota.c100,
            children,
            parentValue,
            childSum,
            difference,
          }),
        );
      }
    }

    return {
      fields: rule.resultDefinition.fields,
      errors,
      summary: {
        totalNotas: context.notas.size,
        notasComErro: errors.length,
        tolerance: rule.definition.tolerance,
        precision: rule.definition.precision,
        child: rule.definition.child,
        parentField: rule.definition.parentField,
        childField: rule.definition.childField,
      },
    };
  }
}

function buildAggregateIssue(
  rule: ValidatedAggregateReconciliationRule,
  row: SpedAggregateRowContext,
): SpedAnalysisIssue {
  return buildIssue<AggregateOutputFieldPath>(
    rule.resultDefinition.issueFields,
    (field) => resolveAggregateMetricField(field, row),
  );
}

function resolveParentField(
  field: AggregateParentFieldPath,
  c100: SpedAggregateRowContext['c100'],
) {
  return resolveC100Field(field, c100);
}

function resolveChildField(
  field: AggregateChildFieldPath,
  child: RegistroC170 | RegistroC190,
) {
  switch (field) {
    case 'C170.VL_ITEM':
      return (child as RegistroC170).VL_ITEM;
    case 'C170.VL_DESC':
      return (child as RegistroC170).VL_DESC;
    case 'C170.VL_BC_ICMS':
      return (child as RegistroC170).VL_BC_ICMS;
    case 'C170.VL_ICMS':
      return (child as RegistroC170).VL_ICMS;
    case 'C170.VL_BC_ICMS_ST':
      return (child as RegistroC170).VL_BC_ICMS_ST;
    case 'C170.VL_ICMS_ST':
      return (child as RegistroC170).VL_ICMS_ST;
    case 'C170.VL_IPI':
      return (child as RegistroC170).VL_IPI;
    case 'C170.VL_PIS':
      return (child as RegistroC170).VL_PIS;
    case 'C170.VL_COFINS':
      return (child as RegistroC170).VL_COFINS;
    case 'C190.VL_OPR':
      return (child as RegistroC190).VL_OPR;
    case 'C190.VL_BC_ICMS':
      return (child as RegistroC190).VL_BC_ICMS;
    case 'C190.VL_ICMS':
      return (child as RegistroC190).VL_ICMS;
  }
}

function round(value: number, precision: number) {
  return Number(value.toFixed(precision));
}
