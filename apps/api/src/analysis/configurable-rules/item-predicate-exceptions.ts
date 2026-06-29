import {
  ITEM_PREDICATE_CONDITION_FIELD_TYPES,
  LOOKUP_PREDICATE_CONDITION_FIELD_TYPES,
  type SpedConfigurableFieldValueType,
} from './sped-field-catalog';
import type { ItemPredicateFieldPath } from './item-predicate-dsl';
import type { LookupPredicateFieldPath } from './lookup-predicate-dsl';

export const ItemPredicateExceptionOperator = {
  EQ: 'EQ',
  NEQ: 'NEQ',
  IN: 'IN',
  NOT_IN: 'NOT_IN',
  IS_EMPTY: 'IS_EMPTY',
  IS_NOT_EMPTY: 'IS_NOT_EMPTY',
  STARTS_WITH: 'STARTS_WITH',
  CONTAINS: 'CONTAINS',
} as const;

export type ItemPredicateExceptionOperator =
  (typeof ItemPredicateExceptionOperator)[keyof typeof ItemPredicateExceptionOperator];

export type SpedRuleExceptionSupportedKind =
  | 'ITEM_PREDICATE'
  | 'LOOKUP_PREDICATE';

export type SpedRuleExceptionFieldPath =
  | ItemPredicateFieldPath
  | LookupPredicateFieldPath;

export type ItemPredicateExceptionCondition = {
  field: SpedRuleExceptionFieldPath;
  operator: ItemPredicateExceptionOperator;
  value?: string | number;
  values?: Array<string | number>;
};

export type SpedRuleExceptionInput = {
  id?: number;
  name?: string;
  condition: unknown;
  active?: boolean;
  order?: number;
};

const OPERATOR_ALIASES: Record<string, ItemPredicateExceptionOperator> = {
  EQ: ItemPredicateExceptionOperator.EQ,
  equals: ItemPredicateExceptionOperator.EQ,
  EQUALS: ItemPredicateExceptionOperator.EQ,
  NEQ: ItemPredicateExceptionOperator.NEQ,
  notEquals: ItemPredicateExceptionOperator.NEQ,
  NOT_EQUALS: ItemPredicateExceptionOperator.NEQ,
  IN: ItemPredicateExceptionOperator.IN,
  in: ItemPredicateExceptionOperator.IN,
  NOT_IN: ItemPredicateExceptionOperator.NOT_IN,
  notIn: ItemPredicateExceptionOperator.NOT_IN,
  IS_EMPTY: ItemPredicateExceptionOperator.IS_EMPTY,
  isEmpty: ItemPredicateExceptionOperator.IS_EMPTY,
  IS_NOT_EMPTY: ItemPredicateExceptionOperator.IS_NOT_EMPTY,
  isNotEmpty: ItemPredicateExceptionOperator.IS_NOT_EMPTY,
  STARTS_WITH: ItemPredicateExceptionOperator.STARTS_WITH,
  startsWith: ItemPredicateExceptionOperator.STARTS_WITH,
  CONTAINS: ItemPredicateExceptionOperator.CONTAINS,
  contains: ItemPredicateExceptionOperator.CONTAINS,
};

const STRING_OPERATORS = new Set<ItemPredicateExceptionOperator>([
  ItemPredicateExceptionOperator.EQ,
  ItemPredicateExceptionOperator.NEQ,
  ItemPredicateExceptionOperator.IN,
  ItemPredicateExceptionOperator.NOT_IN,
  ItemPredicateExceptionOperator.IS_EMPTY,
  ItemPredicateExceptionOperator.IS_NOT_EMPTY,
  ItemPredicateExceptionOperator.STARTS_WITH,
  ItemPredicateExceptionOperator.CONTAINS,
]);

const NUMBER_OPERATORS = new Set<ItemPredicateExceptionOperator>([
  ItemPredicateExceptionOperator.EQ,
  ItemPredicateExceptionOperator.NEQ,
  ItemPredicateExceptionOperator.IN,
  ItemPredicateExceptionOperator.NOT_IN,
  ItemPredicateExceptionOperator.IS_EMPTY,
  ItemPredicateExceptionOperator.IS_NOT_EMPTY,
]);

export class SpedRuleExceptionValidationError extends Error {
  constructor(message: string) {
    super('Excecao SPED invalida: ' + message);
    this.name = 'SpedRuleExceptionValidationError';
  }
}

export class ItemPredicateExceptionValidationError extends SpedRuleExceptionValidationError {
  constructor(message: string) {
    super('ITEM_PREDICATE: ' + message);
    this.name = 'ItemPredicateExceptionValidationError';
  }
}

export function normalizeItemPredicateExceptionCondition(
  input: unknown,
): ItemPredicateExceptionCondition {
  return normalizeSpedRuleExceptionCondition(input, 'ITEM_PREDICATE');
}

export function supportsSpedRuleExceptions(
  kind: string,
): kind is SpedRuleExceptionSupportedKind {
  return kind === 'ITEM_PREDICATE' || kind === 'LOOKUP_PREDICATE';
}

export function normalizeSpedRuleExceptionCondition(
  input: unknown,
  kind: SpedRuleExceptionSupportedKind,
): ItemPredicateExceptionCondition {
  const condition = asRecord(input, 'condition');
  const field = condition.field;
  const fieldTypes = getConditionFieldTypes(kind);

  if (typeof field !== 'string' || !(field in fieldTypes)) {
    throw new SpedRuleExceptionValidationError(
      kind +
        ': campo nao esta na whitelist de campos permitidos para este tipo de regra.',
    );
  }

  const operator = normalizeExceptionOperator(condition.operator);
  const fieldType = fieldTypes[field as SpedRuleExceptionFieldPath];
  const allowedOperators =
    fieldType === 'string' ? STRING_OPERATORS : NUMBER_OPERATORS;

  if (!allowedOperators.has(operator)) {
    throw new SpedRuleExceptionValidationError(
      kind +
        ': ' +
      'operador ' + operator + ' nao e compativel com o campo ' + field + '.',
    );
  }

  if (
    operator === ItemPredicateExceptionOperator.IS_EMPTY ||
    operator === ItemPredicateExceptionOperator.IS_NOT_EMPTY
  ) {
    if ('value' in condition || 'values' in condition) {
      throw new SpedRuleExceptionValidationError(
        kind + ': operador ' + operator + ' nao deve receber valor.',
      );
    }

    return {
      field: field as SpedRuleExceptionFieldPath,
      operator,
    };
  }

  if (
    operator === ItemPredicateExceptionOperator.IN ||
    operator === ItemPredicateExceptionOperator.NOT_IN
  ) {
    if (!Array.isArray(condition.values) || condition.values.length === 0) {
      throw new SpedRuleExceptionValidationError(
        kind + ': ' +
        'operadores IN e NOT_IN exigem uma lista de valores.',
      );
    }

    const values = condition.values.map((value, index) =>
      normalizeValue(value, fieldType, 'values[' + index + ']'),
    );

    return {
      field: field as SpedRuleExceptionFieldPath,
      operator,
      values,
    };
  }

  if ('values' in condition) {
    throw new SpedRuleExceptionValidationError(
      kind + ': ' +
      'use value para este operador, nao values.',
    );
  }

  return {
    field: field as SpedRuleExceptionFieldPath,
    operator,
    value: normalizeValue(condition.value, fieldType, 'value'),
  };
}

export function normalizeSpedRuleExceptions(
  exceptions: SpedRuleExceptionInput[],
  kind: SpedRuleExceptionSupportedKind,
) {
  return exceptions
    .filter((exception) => exception.active !== false)
    .sort((left, right) => {
      const orderDiff = (left.order ?? 0) - (right.order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return (left.id ?? 0) - (right.id ?? 0);
    })
    .map((exception) => ({
      id: exception.id,
      name: exception.name,
      condition: normalizeSpedRuleExceptionCondition(exception.condition, kind),
    }));
}

export function matchesSpedRuleExceptionCondition(
  condition: ItemPredicateExceptionCondition,
  resolve: (field: SpedRuleExceptionFieldPath) => string | number | undefined,
): boolean {
  const actual = resolve(condition.field);

  switch (condition.operator) {
    case ItemPredicateExceptionOperator.EQ:
      return actual === condition.value;
    case ItemPredicateExceptionOperator.NEQ:
      return actual !== condition.value;
    case ItemPredicateExceptionOperator.IN:
      return (condition.values ?? []).includes(actual as string | number);
    case ItemPredicateExceptionOperator.NOT_IN:
      return !(condition.values ?? []).includes(actual as string | number);
    case ItemPredicateExceptionOperator.IS_EMPTY:
      return actual === undefined || actual === null || String(actual) === '';
    case ItemPredicateExceptionOperator.IS_NOT_EMPTY:
      return actual !== undefined && actual !== null && String(actual) !== '';
    case ItemPredicateExceptionOperator.STARTS_WITH:
      return actual !== undefined && actual !== null
        ? String(actual).startsWith(String(condition.value))
        : false;
    case ItemPredicateExceptionOperator.CONTAINS:
      return actual !== undefined && actual !== null
        ? String(actual).includes(String(condition.value))
        : false;
    default:
      return false;
  }
}

export function normalizeExceptionOperator(
  input: unknown,
): ItemPredicateExceptionOperator {
  if (typeof input !== 'string') {
    throw new SpedRuleExceptionValidationError(
      'operador deve ser uma string.',
    );
  }

  const normalized = OPERATOR_ALIASES[input.trim()];
  if (!normalized) {
    throw new SpedRuleExceptionValidationError(
      'operador nao permitido: ' + input + '.',
    );
  }

  return normalized;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new SpedRuleExceptionValidationError(label + ' deve ser objeto.');
  }

  return value as Record<string, unknown>;
}

function getConditionFieldTypes(kind: SpedRuleExceptionSupportedKind) {
  return kind === 'LOOKUP_PREDICATE'
    ? LOOKUP_PREDICATE_CONDITION_FIELD_TYPES
    : ITEM_PREDICATE_CONDITION_FIELD_TYPES;
}

function normalizeValue(
  value: unknown,
  fieldType: SpedConfigurableFieldValueType,
  path: string,
): string | number {
  if (fieldType === 'string') {
    if (typeof value !== 'string' || !value.trim()) {
      throw new SpedRuleExceptionValidationError(
        path + ' deve ser uma string preenchida.',
      );
    }

    return value.trim();
  }

  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.replace(',', '.'))
        : NaN;

  if (!Number.isFinite(numeric)) {
    throw new SpedRuleExceptionValidationError(
      path + ' deve ser um numero finito.',
    );
  }

  return numeric;
}
