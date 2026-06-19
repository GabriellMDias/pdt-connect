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
  IS_ZERO: 'IS_ZERO',
} as const;

export type SpedConfigurableOperator =
  (typeof SpedConfigurableOperator)[keyof typeof SpedConfigurableOperator];

export type SpedConfigurableFieldValueType = 'string' | 'number';

export type SpedConfigurableFieldOrigin =
  | 'NOTE'
  | 'C100'
  | 'C170'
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
};

const STRING_OPERATORS = [
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.IN,
  SpedConfigurableOperator.NOT_IN,
] as const;

const NUMBER_OPERATORS = [
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.GT,
  SpedConfigurableOperator.GTE,
  SpedConfigurableOperator.LT,
  SpedConfigurableOperator.LTE,
  SpedConfigurableOperator.IS_ZERO,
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
  },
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
  },
] as const satisfies readonly SpedConfigurableFieldCatalogItem[];

export type SpedConfigurableFieldPath =
  (typeof SPED_CONFIGURABLE_FIELD_CATALOG)[number]['key'];

export const ITEM_PREDICATE_CONDITION_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELD_CATALOG.filter(
    (field) => field.canUseInItemPredicateCondition,
  ).map((field) => field.key) as Array<
    Extract<SpedConfigurableFieldPath, `C170.${string}`>
  >;

export const ITEM_PREDICATE_OUTPUT_FIELD_KEYS =
  SPED_CONFIGURABLE_FIELD_CATALOG.filter((field) => field.canUseInResult).map(
    (field) => field.key,
  ) as SpedConfigurableFieldPath[];

export const ITEM_PREDICATE_CONDITION_FIELD_TYPES = Object.fromEntries(
  SPED_CONFIGURABLE_FIELD_CATALOG.filter(
    (field) => field.canUseInItemPredicateCondition,
  ).map((field) => [field.key, field.valueType]),
) as Record<
  (typeof ITEM_PREDICATE_CONDITION_FIELD_KEYS)[number],
  SpedConfigurableFieldValueType
>;

export function getSpedConfigurableFieldCatalog() {
  return SPED_CONFIGURABLE_FIELD_CATALOG.map((field) => ({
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
