import type { SpedAnalysisDataType } from '../contracts/sped-analysis.contract';

export const SpedConfigurableOperator = {
  EQ: 'EQ',
  NEQ: 'NEQ',
  IN: 'IN',
  NOT_IN: 'NOT_IN',
  GT: 'GT',
  GTE: 'GTE',
  LT: 'LT',
  LTE: 'LTE',
  IS_EMPTY: 'IS_EMPTY',
  IS_NOT_EMPTY: 'IS_NOT_EMPTY',
  IS_ZERO: 'IS_ZERO',
  IS_NOT_ZERO: 'IS_NOT_ZERO',
} as const;

export type SpedConfigurableOperator =
  (typeof SpedConfigurableOperator)[keyof typeof SpedConfigurableOperator];

export type SpedConfigurableFieldValueType = 'string' | 'number';

export type SpedConfigurableFieldOrigin =
  | 'NOTE'
  | 'C100'
  | 'C170'
  | 'C190'
  | '0200'
  | '0400';

export type SpedConfigurableFieldCatalogItem = {
  key: string;
  label: string;
  origin: SpedConfigurableFieldOrigin;
  valueType: SpedConfigurableFieldValueType;
  dataType: SpedAnalysisDataType;
  operators: readonly SpedConfigurableOperator[];
  canUseInItemPredicateCondition: boolean;
  canUseInLookupPredicateCondition: boolean;
  canUseInResult: boolean;
  canUseInAggregateParent?: boolean;
  canUseInAggregateChild?: boolean;
  canUseInAggregateResult?: boolean;
  canUseInReportProjectionCondition?: boolean;
  canUseInReportProjectionResult?: boolean;
  canUseInGrouping?: boolean;
  canUseInAggregation?: boolean;
};

const STRING_OPERATORS = [
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.IN,
  SpedConfigurableOperator.NOT_IN,
  SpedConfigurableOperator.IS_EMPTY,
  SpedConfigurableOperator.IS_NOT_EMPTY,
] as const;

const NUMBER_OPERATORS = [
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.GT,
  SpedConfigurableOperator.GTE,
  SpedConfigurableOperator.LT,
  SpedConfigurableOperator.LTE,
  SpedConfigurableOperator.IS_ZERO,
  SpedConfigurableOperator.IS_NOT_ZERO,
] as const;

const RESULT_ONLY_OPERATORS = [] as const;

export const SPED_CONFIGURABLE_FIELD_CATALOG = [
  {
    key: 'NOTE.CHAVE',
    label: 'Chave da nota',
    origin: 'NOTE',
    valueType: 'string',
    dataType: 'string',
    operators: RESULT_ONLY_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: true,
    canUseInAggregateResult: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: 'C100.NUM_DOC',
    label: 'Numero do documento',
    origin: 'C100',
    valueType: 'string',
    dataType: 'string',
    operators: RESULT_ONLY_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: true,
    canUseInAggregateResult: true,
    canUseInReportProjectionResult: true,
  },
  {
    key: 'C100.COD_PART',
    label: 'Codigo do participante',
    origin: 'C100',
    valueType: 'string',
    dataType: 'string',
    operators: RESULT_ONLY_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: false,
    canUseInAggregateResult: true,
  },
  c100NumberField('C100.VL_DOC', 'Valor do documento'),
  c100NumberField('C100.VL_MERC', 'Valor da mercadoria'),
  c100NumberField('C100.VL_DESC', 'Valor do desconto'),
  c100NumberField('C100.VL_BC_ICMS', 'Base ICMS C100'),
  c100NumberField('C100.VL_ICMS', 'Valor ICMS C100'),
  c100NumberField('C100.VL_BC_ICMS_ST', 'Base ICMS ST C100'),
  c100NumberField('C100.VL_ICMS_ST', 'Valor ICMS ST C100'),
  c100NumberField('C100.VL_IPI', 'Valor IPI C100'),
  c100NumberField('C100.VL_PIS', 'Valor PIS C100'),
  c100NumberField('C100.VL_COFINS', 'Valor COFINS C100'),
  {
    key: 'C170.COD_ITEM',
    label: 'Codigo do item',
    origin: 'C170',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: true,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: 'C170.COD_NAT',
    label: 'Codigo da natureza',
    origin: 'C170',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: true,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: 'C170.CFOP',
    label: 'CFOP do item',
    origin: 'C170',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: true,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: 'C170.CST_ICMS',
    label: 'CST ICMS do item',
    origin: 'C170',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: true,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
  },
  {
    key: 'C170.VL_ICMS',
    label: 'Valor ICMS do item',
    origin: 'C170',
    valueType: 'number',
    dataType: 'decimal',
    operators: NUMBER_OPERATORS,
    canUseInItemPredicateCondition: true,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInAggregateChild: true,
    canUseInReportProjectionResult: true,
    canUseInAggregation: true,
  },
  c170NumberField('C170.VL_ITEM', 'Valor do item'),
  c170NumberField('C170.VL_DESC', 'Valor desconto do item'),
  c170NumberField('C170.VL_BC_ICMS', 'Base ICMS do item'),
  c170NumberField('C170.VL_BC_ICMS_ST', 'Base ICMS ST do item'),
  c170NumberField('C170.VL_ICMS_ST', 'Valor ICMS ST do item'),
  c170NumberField('C170.VL_IPI', 'Valor IPI do item'),
  c170NumberField('C170.VL_PIS', 'Valor PIS do item'),
  c170NumberField('C170.VL_COFINS', 'Valor COFINS do item'),
  c190NumberField('C190.VL_OPR', 'Valor da operacao C190'),
  c190NumberField('C190.VL_BC_ICMS', 'Base ICMS C190'),
  c190NumberField('C190.VL_ICMS', 'Valor ICMS C190'),
  {
    key: '0200.COD_ITEM',
    label: 'Codigo do item no 0200',
    origin: '0200',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: '0200.TIPO_ITEM',
    label: 'Tipo do item',
    origin: '0200',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
    canUseInGrouping: true,
  },
  {
    key: '0200.DESCR_ITEM',
    label: 'Descricao do item',
    origin: '0200',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
  },
  {
    key: '0400.DESCR_NAT',
    label: 'Descricao da natureza',
    origin: '0400',
    valueType: 'string',
    dataType: 'string',
    operators: STRING_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: true,
    canUseInResult: true,
    canUseInReportProjectionCondition: true,
    canUseInReportProjectionResult: true,
  },
] as const satisfies readonly SpedConfigurableFieldCatalogItem[];

export type SpedConfigurableFieldPath =
  (typeof SPED_CONFIGURABLE_FIELD_CATALOG)[number]['key'];

const SPED_CONFIGURABLE_FIELDS =
  SPED_CONFIGURABLE_FIELD_CATALOG as readonly SpedConfigurableFieldCatalogItem[];

export const ITEM_PREDICATE_CONDITION_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInItemPredicateCondition,
  ).map((field) => field.key) as Array<
    Extract<SpedConfigurableFieldPath, `C170.${string}`>
  >;

export const ITEM_PREDICATE_OUTPUT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter((field) => field.canUseInResult).map(
    (field) => field.key,
  ) as SpedConfigurableFieldPath[];

export const ITEM_PREDICATE_CONDITION_FIELD_TYPES = Object.fromEntries(
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInItemPredicateCondition,
  ).map((field) => [field.key, field.valueType]),
) as Record<
  (typeof ITEM_PREDICATE_CONDITION_FIELD_KEYS)[number],
  SpedConfigurableFieldValueType
>;

export const LOOKUP_PREDICATE_CONDITION_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInLookupPredicateCondition,
  ).map((field) => field.key) as SpedConfigurableFieldPath[];

export const LOOKUP_PREDICATE_CONDITION_FIELD_TYPES = Object.fromEntries(
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInLookupPredicateCondition,
  ).map((field) => [field.key, field.valueType]),
) as Record<
  (typeof LOOKUP_PREDICATE_CONDITION_FIELD_KEYS)[number],
  SpedConfigurableFieldValueType
>;

export const LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter((field) => field.canUseInResult).map(
    (field) => field.key,
  ) as SpedConfigurableFieldPath[];

export const AGGREGATE_PARENT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInAggregateParent,
  ).map((field) => field.key) as Extract<SpedConfigurableFieldPath, `C100.${string}`>[];

export const AGGREGATE_CHILD_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInAggregateChild,
  ).map((field) => field.key) as Array<
    Extract<SpedConfigurableFieldPath, `C170.${string}` | `C190.${string}`>
  >;

export const AGGREGATE_OUTPUT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInAggregateResult,
  ).map((field) => field.key) as SpedConfigurableFieldPath[];

export const REPORT_PROJECTION_CONDITION_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInReportProjectionCondition,
  ).map((field) => field.key) as SpedConfigurableFieldPath[];

export const REPORT_PROJECTION_CONDITION_FIELD_TYPES = Object.fromEntries(
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInReportProjectionCondition,
  ).map((field) => [field.key, field.valueType]),
) as Record<
  (typeof REPORT_PROJECTION_CONDITION_FIELD_KEYS)[number],
  SpedConfigurableFieldValueType
>;

export const REPORT_PROJECTION_OUTPUT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELDS.filter(
    (field) => field.canUseInReportProjectionResult,
  ).map((field) => field.key) as SpedConfigurableFieldPath[];

export function getSpedConfigurableFieldCatalog() {
  return SPED_CONFIGURABLE_FIELDS.map((field) => ({
    ...field,
    operators: [...field.operators],
  }));
}

export function isItemPredicateConditionField(
  field: string,
): field is (typeof ITEM_PREDICATE_CONDITION_FIELD_KEYS)[number] {
  return ITEM_PREDICATE_CONDITION_FIELD_KEYS.includes(field as never);
}

export function isItemPredicateOutputField(
  field: string,
): field is (typeof ITEM_PREDICATE_OUTPUT_FIELD_KEYS)[number] {
  return ITEM_PREDICATE_OUTPUT_FIELD_KEYS.includes(field as never);
}

export function isLookupPredicateConditionField(
  field: string,
): field is (typeof LOOKUP_PREDICATE_CONDITION_FIELD_KEYS)[number] {
  return LOOKUP_PREDICATE_CONDITION_FIELD_KEYS.includes(field as never);
}

export function isLookupPredicateOutputField(
  field: string,
): field is (typeof LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS)[number] {
  return LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS.includes(field as never);
}

function c100NumberField<const TKey extends `C100.${string}`>(
  key: TKey,
  label: string,
): SpedConfigurableFieldCatalogItem & { key: TKey; origin: 'C100' } {
  return {
    key,
    label,
    origin: 'C100',
    valueType: 'number',
    dataType: 'decimal',
    operators: NUMBER_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: false,
    canUseInAggregateParent: true,
    canUseInAggregateResult: true,
    canUseInAggregation: true,
  };
}

function c170NumberField<const TKey extends `C170.${string}`>(
  key: TKey,
  label: string,
): SpedConfigurableFieldCatalogItem & { key: TKey; origin: 'C170' } {
  return {
    key,
    label,
    origin: 'C170',
    valueType: 'number',
    dataType: 'decimal',
    operators: NUMBER_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: false,
    canUseInAggregateChild: true,
    canUseInReportProjectionResult: true,
    canUseInAggregation: true,
  };
}

function c190NumberField<const TKey extends `C190.${string}`>(
  key: TKey,
  label: string,
): SpedConfigurableFieldCatalogItem & { key: TKey; origin: 'C190' } {
  return {
    key,
    label,
    origin: 'C190',
    valueType: 'number',
    dataType: 'decimal',
    operators: NUMBER_OPERATORS,
    canUseInItemPredicateCondition: false,
    canUseInLookupPredicateCondition: false,
    canUseInResult: false,
    canUseInAggregateChild: true,
    canUseInAggregateResult: true,
    canUseInAggregation: true,
  };
}
