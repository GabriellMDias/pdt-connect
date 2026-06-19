import type {
  SpedAnalysisIssue,
  SpedAnalysisResultPayload,
  SpedAnalysisContext,
} from '../contracts/sped-analysis.contract';
import type {
  Registro0200,
  Registro0400,
  RegistroC100,
  RegistroC170,
} from '../parsers/types';
import {
  ItemPredicateOperator,
  validateItemPredicateRule,
  type ItemPredicateCondition,
  type ItemPredicateConditionGroup,
  type ItemPredicateConditionNode,
  type ItemPredicateOutputFieldPath,
  type ValidatedItemPredicateRule,
} from './item-predicate-dsl';
import { isItemPredicateConditionField } from './sped-field-catalog';

type ItemPredicateRowContext = {
  chave: string;
  c100: RegistroC100;
  c170: RegistroC170;
  item0200?: Registro0200;
  registro0400?: Registro0400;
};

export class ItemPredicateEvaluator {
  evaluate(
    definitionInput: unknown,
    resultDefinitionInput: unknown,
    context: SpedAnalysisContext,
  ): SpedAnalysisResultPayload {
    const rule = validateItemPredicateRule(
      definitionInput,
      resultDefinitionInput,
    );
    const errors: SpedAnalysisIssue[] = [];

    for (const [chave, nota] of context.notas.entries()) {
      for (const item of nota.itens) {
        const rowContext: ItemPredicateRowContext = {
          chave,
          c100: nota.c100,
          c170: item,
          item0200: context.itens0200.get(item.COD_ITEM),
          registro0400: context.registros0400.get(item.COD_NAT),
        };

        if (matchesGroup(rule.definition.when, rowContext)) {
          errors.push(buildIssue(rule, rowContext));
        }
      }
    }

    return {
      fields: rule.resultDefinition.fields,
      errors,
      summary: {
        totalNotas: context.notas.size,
        notasComErro: errors.length,
      },
    };
  }
}
function matchesGroup(
  group: ItemPredicateConditionGroup,
  row: ItemPredicateRowContext,
): boolean {
  if (group.all) {
    return group.all.every((node) => matchesNode(node, row));
  }

  return (group.any ?? []).some((node) => matchesNode(node, row));
}

function matchesNode(
  node: ItemPredicateConditionNode,
  row: ItemPredicateRowContext,
): boolean {
  if ('field' in node) {
    return matchesCondition(node, row);
  }

  return matchesGroup(node, row);
}

function matchesCondition(
  condition: ItemPredicateCondition,
  row: ItemPredicateRowContext,
): boolean {
  const actual = resolveConditionField(condition.field, row);

  switch (condition.operator) {
    case ItemPredicateOperator.EQ:
      return actual === condition.value;
    case ItemPredicateOperator.NEQ:
      return actual !== condition.value;
    case ItemPredicateOperator.IN:
      return (condition.values ?? []).includes(actual);
    case ItemPredicateOperator.NOT_IN:
      return !(condition.values ?? []).includes(actual);
    case ItemPredicateOperator.GT:
      return Number(actual) > Number(condition.value);
    case ItemPredicateOperator.GTE:
      return Number(actual) >= Number(condition.value);
    case ItemPredicateOperator.LT:
      return Number(actual) < Number(condition.value);
    case ItemPredicateOperator.LTE:
      return Number(actual) <= Number(condition.value);
    case ItemPredicateOperator.IS_ZERO:
      return Number(actual) === 0;
    default:
      return false;
  }
}

function buildIssue(
  rule: ValidatedItemPredicateRule,
  row: ItemPredicateRowContext,
): SpedAnalysisIssue {
  const issue: SpedAnalysisIssue = {};

  for (const field of rule.resultDefinition.issueFields) {
    if (field.source) {
      issue[field.name] = resolveOutputField(field.source, row);
      continue;
    }

    issue[field.name] = renderTemplate(field.template ?? '', row);
  }

  return issue;
}

function renderTemplate(template: string, row: ItemPredicateRowContext): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, path) => {
    const value = resolveTemplateField(String(path).trim(), row);
    return value === null || value === undefined ? '' : String(value);
  });
}

function resolveTemplateField(
  field: string,
  row: ItemPredicateRowContext,
): string | number | undefined {
  if (isItemPredicateConditionField(field)) {
    return resolveConditionField(field, row);
  }

  return resolveOutputField(field as ItemPredicateOutputFieldPath, row);
}

function resolveConditionField(
  field: ItemPredicateCondition['field'],
  row: ItemPredicateRowContext,
): string | number {
  switch (field) {
    case 'C170.CFOP':
      return row.c170.CFOP;
    case 'C170.CST_ICMS':
      return row.c170.CST_ICMS;
    case 'C170.VL_ICMS':
      return row.c170.VL_ICMS;
    case 'C170.COD_ITEM':
      return row.c170.COD_ITEM;
    case 'C170.COD_NAT':
      return row.c170.COD_NAT;
  }
}

function resolveOutputField(
  field: ItemPredicateOutputFieldPath,
  row: ItemPredicateRowContext,
): string | number | undefined {
  switch (field) {
    case 'NOTE.CHAVE':
      return row.chave;
    case 'C100.NUM_DOC':
      return row.c100.NUM_DOC;
    case 'C170.COD_ITEM':
      return row.c170.COD_ITEM;
    case 'C170.COD_NAT':
      return row.c170.COD_NAT;
    case '0200.DESCR_ITEM':
      return row.item0200?.DESCR_ITEM;
    case '0200.TIPO_ITEM':
      return row.item0200?.TIPO_ITEM;
    case '0400.DESCR_NAT':
      return row.registro0400?.DESCR_NAT;
    case 'C170.CFOP':
      return row.c170.CFOP;
    case 'C170.CST_ICMS':
      return row.c170.CST_ICMS;
    case 'C170.VL_ICMS':
      return row.c170.VL_ICMS;
  }
}
