import type {
  SpedAnalysisContext,
  SpedAnalysisIssue,
} from '../contracts/sped-analysis.contract';
import type {
  Registro0200,
  Registro0400,
  RegistroC100,
  RegistroC170,
  RegistroC190,
} from '../parsers/types';
import {
  SpedConfigurableOperator,
  type SpedConfigurableFieldPath,
} from './sped-field-catalog';

export type ConfigurableCondition<TField extends string = string> = {
  field: TField;
  operator: SpedConfigurableOperator;
  value?: string | number;
  values?: Array<string | number>;
};

export type ConfigurableConditionGroup<TField extends string = string> = {
  all?: ConfigurableConditionNode<TField>[];
  any?: ConfigurableConditionNode<TField>[];
};

export type ConfigurableConditionNode<TField extends string = string> =
  | ConfigurableCondition<TField>
  | ConfigurableConditionGroup<TField>;

export type SpedItemRowContext = {
  chave: string;
  c100: RegistroC100;
  c170: RegistroC170;
  item0200?: Registro0200;
  registro0400?: Registro0400;
};

export type SpedAggregateRowContext = {
  chave: string;
  c100: RegistroC100;
  children: RegistroC170[] | RegistroC190[];
  parentValue: number;
  childSum: number;
  difference: number;
};

export type IssueFieldDefinition<TSource extends string = string> = {
  name: string;
  source?: TSource;
  template?: string;
  fallback?: string | number;
};

export function buildItemRows(context: SpedAnalysisContext): SpedItemRowContext[] {
  const rows: SpedItemRowContext[] = [];

  for (const [chave, nota] of context.notas.entries()) {
    for (const item of nota.itens) {
      rows.push({
        chave,
        c100: nota.c100,
        c170: item,
        item0200: context.itens0200.get(item.COD_ITEM),
        registro0400: context.registros0400.get(item.COD_NAT),
      });
    }
  }

  return rows;
}

export function matchesConditionGroup<TField extends string>(
  group: ConfigurableConditionGroup<TField>,
  resolve: (field: TField) => string | number | undefined,
): boolean {
  if (group.all) {
    return group.all.every((node) => matchesConditionNode(node, resolve));
  }

  return (group.any ?? []).some((node) => matchesConditionNode(node, resolve));
}

export function matchesConditionNode<TField extends string>(
  node: ConfigurableConditionNode<TField>,
  resolve: (field: TField) => string | number | undefined,
): boolean {
  if ('field' in node) {
    return matchesCondition(node, resolve);
  }

  return matchesConditionGroup(node, resolve);
}

export function matchesCondition<TField extends string>(
  condition: ConfigurableCondition<TField>,
  resolve: (field: TField) => string | number | undefined,
): boolean {
  const actual = resolve(condition.field);

  switch (condition.operator) {
    case SpedConfigurableOperator.EQ:
      return actual === condition.value;
    case SpedConfigurableOperator.NEQ:
      return actual !== condition.value;
    case SpedConfigurableOperator.IN:
      return (condition.values ?? []).includes(actual as string | number);
    case SpedConfigurableOperator.NOT_IN:
      return !(condition.values ?? []).includes(actual as string | number);
    case SpedConfigurableOperator.GT:
      return Number(actual) > Number(condition.value);
    case SpedConfigurableOperator.GTE:
      return Number(actual) >= Number(condition.value);
    case SpedConfigurableOperator.LT:
      return Number(actual) < Number(condition.value);
    case SpedConfigurableOperator.LTE:
      return Number(actual) <= Number(condition.value);
    case SpedConfigurableOperator.IS_EMPTY:
      return actual === undefined || actual === null || String(actual) === '';
    case SpedConfigurableOperator.IS_NOT_EMPTY:
      return actual !== undefined && actual !== null && String(actual) !== '';
    case SpedConfigurableOperator.IS_ZERO:
      return Number(actual) === 0;
    case SpedConfigurableOperator.IS_NOT_ZERO:
      return Number(actual) !== 0;
    default:
      return false;
  }
}

export function renderTemplate(
  template: string,
  resolve: (field: string) => string | number | undefined,
): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, path) => {
    const value = resolve(String(path).trim());
    return value === null || value === undefined ? '' : String(value);
  });
}

export function buildIssue<TSource extends string>(
  fields: IssueFieldDefinition<TSource>[],
  resolve: (field: TSource | string) => string | number | undefined,
): SpedAnalysisIssue {
  const issue: SpedAnalysisIssue = {};

  for (const field of fields) {
    if (field.source) {
      const value = resolve(field.source);
      issue[field.name] = value === undefined || value === null ? field.fallback : value;
      continue;
    }

    issue[field.name] = renderTemplate(field.template ?? '', resolve);
  }

  return issue;
}

export function resolveItemField(
  field: SpedConfigurableFieldPath,
  row: SpedItemRowContext,
): string | number | undefined {
  switch (field) {
    case 'NOTE.CHAVE':
      return row.chave;
    case 'C100.NUM_DOC':
      return row.c100.NUM_DOC;
    case 'C100.COD_PART':
      return row.c100.COD_PART;
    case 'C100.VL_DOC':
      return row.c100.VL_DOC;
    case 'C100.VL_MERC':
      return row.c100.VL_MERC;
    case 'C100.VL_DESC':
      return row.c100.VL_DESC;
    case 'C100.VL_BC_ICMS':
      return row.c100.VL_BC_ICMS;
    case 'C100.VL_ICMS':
      return row.c100.VL_ICMS;
    case 'C100.VL_BC_ICMS_ST':
      return row.c100.VL_BC_ICMS_ST;
    case 'C100.VL_ICMS_ST':
      return row.c100.VL_ICMS_ST;
    case 'C100.VL_IPI':
      return row.c100.VL_IPI;
    case 'C100.VL_PIS':
      return row.c100.VL_PIS;
    case 'C100.VL_COFINS':
      return row.c100.VL_COFINS;
    case 'C170.COD_ITEM':
      return row.c170.COD_ITEM;
    case 'C170.COD_NAT':
      return row.c170.COD_NAT;
    case 'C170.CFOP':
      return row.c170.CFOP;
    case 'C170.CST_ICMS':
      return row.c170.CST_ICMS;
    case 'C170.VL_ICMS':
      return row.c170.VL_ICMS;
    case 'C170.VL_ITEM':
      return row.c170.VL_ITEM;
    case 'C170.VL_DESC':
      return row.c170.VL_DESC;
    case 'C170.VL_BC_ICMS':
      return row.c170.VL_BC_ICMS;
    case 'C170.VL_BC_ICMS_ST':
      return row.c170.VL_BC_ICMS_ST;
    case 'C170.VL_ICMS_ST':
      return row.c170.VL_ICMS_ST;
    case 'C170.VL_IPI':
      return row.c170.VL_IPI;
    case 'C170.VL_PIS':
      return row.c170.VL_PIS;
    case 'C170.VL_COFINS':
      return row.c170.VL_COFINS;
    case '0200.COD_ITEM':
      return row.item0200?.COD_ITEM;
    case '0200.TIPO_ITEM':
      return row.item0200?.TIPO_ITEM;
    case '0200.DESCR_ITEM':
      return row.item0200?.DESCR_ITEM;
    case '0400.DESCR_NAT':
      return row.registro0400?.DESCR_NAT;
    default:
      return undefined;
  }
}

export function resolveAggregateMetricField(
  field: string,
  row: SpedAggregateRowContext,
): string | number | undefined {
  switch (field) {
    case 'NOTE.CHAVE':
      return row.chave;
    case 'C100.NUM_DOC':
      return row.c100.NUM_DOC;
    case 'C100.COD_PART':
      return row.c100.COD_PART;
    case 'AGGREGATE.PARENT_VALUE':
      return row.parentValue;
    case 'AGGREGATE.CHILD_SUM':
      return row.childSum;
    case 'AGGREGATE.DIFFERENCE':
      return row.difference;
    default:
      return resolveC100Field(field, row.c100);
  }
}

export function resolveC100Field(
  field: string,
  c100: RegistroC100,
): string | number | undefined {
  switch (field) {
    case 'C100.NUM_DOC':
      return c100.NUM_DOC;
    case 'C100.COD_PART':
      return c100.COD_PART;
    case 'C100.VL_DOC':
      return c100.VL_DOC;
    case 'C100.VL_MERC':
      return c100.VL_MERC;
    case 'C100.VL_DESC':
      return c100.VL_DESC;
    case 'C100.VL_BC_ICMS':
      return c100.VL_BC_ICMS;
    case 'C100.VL_ICMS':
      return c100.VL_ICMS;
    case 'C100.VL_BC_ICMS_ST':
      return c100.VL_BC_ICMS_ST;
    case 'C100.VL_ICMS_ST':
      return c100.VL_ICMS_ST;
    case 'C100.VL_IPI':
      return c100.VL_IPI;
    case 'C100.VL_PIS':
      return c100.VL_PIS;
    case 'C100.VL_COFINS':
      return c100.VL_COFINS;
    default:
      return undefined;
  }
}
