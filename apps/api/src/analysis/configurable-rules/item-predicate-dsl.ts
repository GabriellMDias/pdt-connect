import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDataType,
  type SpedAnalysisField,
} from '../contracts/sped-analysis.contract';
import {
  ITEM_PREDICATE_CONDITION_FIELD_KEYS,
  ITEM_PREDICATE_CONDITION_FIELD_TYPES,
  ITEM_PREDICATE_OUTPUT_FIELD_KEYS,
  SpedConfigurableOperator,
  type SpedConfigurableFieldValueType,
} from './sped-field-catalog';

export const ITEM_PREDICATE_DSL_VERSION = 1;

export const ItemPredicateOperator = SpedConfigurableOperator;

export type ItemPredicateOperator =
  (typeof ItemPredicateOperator)[keyof typeof ItemPredicateOperator];

export type ItemPredicateFieldPath =
  (typeof ITEM_PREDICATE_CONDITION_FIELD_KEYS)[number];

export type ItemPredicateOutputFieldPath =
  (typeof ITEM_PREDICATE_OUTPUT_FIELD_KEYS)[number];

export interface ItemPredicateCondition {
  field: ItemPredicateFieldPath;
  operator: ItemPredicateOperator;
  value?: string | number;
  values?: Array<string | number>;
}

export interface ItemPredicateConditionGroup {
  all?: ItemPredicateConditionNode[];
  any?: ItemPredicateConditionNode[];
}

export type ItemPredicateConditionNode =
  | ItemPredicateCondition
  | ItemPredicateConditionGroup;

export interface ItemPredicateRuleDefinition {
  dslVersion: typeof ITEM_PREDICATE_DSL_VERSION;
  kind: typeof SpedRuleKind.ITEM_PREDICATE;
  root: 'C170';
  fixedAnalysisCode: string;
  severity: typeof SpedAnalysisSeverity.ERROR;
  when: ItemPredicateConditionGroup;
  message: string;
}

export interface ItemPredicateIssueFieldDefinition {
  name: string;
  source?: ItemPredicateOutputFieldPath;
  template?: string;
}

export interface ItemPredicateResultDefinition {
  fields: SpedAnalysisField[];
  issueFields: ItemPredicateIssueFieldDefinition[];
}

export interface ValidatedItemPredicateRule {
  definition: ItemPredicateRuleDefinition;
  resultDefinition: ItemPredicateResultDefinition;
}

type FieldType = SpedConfigurableFieldValueType;

const MAX_GROUP_DEPTH = 3;
const MAX_CONDITION_COUNT = 20;
const MAX_GROUP_WIDTH = 10;

const CONDITION_FIELDS = ITEM_PREDICATE_CONDITION_FIELD_TYPES;

const OUTPUT_FIELDS = new Set<ItemPredicateOutputFieldPath>(
  ITEM_PREDICATE_OUTPUT_FIELD_KEYS,
);

const SPED_ANALYSIS_DATA_TYPES = new Set<SpedAnalysisDataType>([
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
]);

const ALLOWED_TEMPLATE_FIELDS = new Set<string>([
  ...Object.keys(CONDITION_FIELDS),
  ...OUTPUT_FIELDS,
]);

const STRING_OPERATORS = new Set<ItemPredicateOperator>([
  ItemPredicateOperator.EQ,
  ItemPredicateOperator.NEQ,
  ItemPredicateOperator.IN,
  ItemPredicateOperator.NOT_IN,
  ItemPredicateOperator.IS_EMPTY,
  ItemPredicateOperator.IS_NOT_EMPTY,
]);

const NUMBER_OPERATORS = new Set<ItemPredicateOperator>([
  ItemPredicateOperator.EQ,
  ItemPredicateOperator.NEQ,
  ItemPredicateOperator.GT,
  ItemPredicateOperator.GTE,
  ItemPredicateOperator.LT,
  ItemPredicateOperator.LTE,
  ItemPredicateOperator.IS_ZERO,
  ItemPredicateOperator.IS_NOT_ZERO,
]);

export class ItemPredicateValidationError extends Error {
  constructor(message: string) {
    super('Configuração ITEM_PREDICATE inválida: ' + message);
    this.name = 'ItemPredicateValidationError';
  }
}

export function validateItemPredicateRule(
  definitionInput: unknown,
  resultDefinitionInput: unknown,
): ValidatedItemPredicateRule {
  const definition = asRecord(definitionInput, 'definition');
  const resultDefinition = asRecord(resultDefinitionInput, 'resultDefinition');

  if (definition.dslVersion !== ITEM_PREDICATE_DSL_VERSION) {
    throw new ItemPredicateValidationError(
      'dslVersion deve ser ' + ITEM_PREDICATE_DSL_VERSION + '.',
    );
  }

  if (definition.kind !== SpedRuleKind.ITEM_PREDICATE) {
    throw new ItemPredicateValidationError('kind deve ser ITEM_PREDICATE.');
  }

  if (definition.root !== 'C170') {
    throw new ItemPredicateValidationError('root deve ser C170.');
  }

  if (
    typeof definition.fixedAnalysisCode !== 'string' ||
    !definition.fixedAnalysisCode.trim()
  ) {
    throw new ItemPredicateValidationError(
      'fixedAnalysisCode deve ser uma string preenchida.',
    );
  }

  if (definition.severity !== SpedAnalysisSeverity.ERROR) {
    throw new ItemPredicateValidationError('severity deve ser ERROR nesta fase.');
  }

  validateTemplate(definition.message, 'definition.message');
  const conditionCount = { value: 0 };
  validateGroup(definition.when, 1, conditionCount, 'definition.when');

  if (conditionCount.value > MAX_CONDITION_COUNT) {
    throw new ItemPredicateValidationError(
      'a regra excede o limite de ' + MAX_CONDITION_COUNT + ' condições.',
    );
  }

  const fields = validateFields(resultDefinition.fields);
  const issueFields = validateIssueFields(resultDefinition.issueFields);

  return {
    definition: {
      dslVersion: ITEM_PREDICATE_DSL_VERSION,
      kind: SpedRuleKind.ITEM_PREDICATE,
      root: 'C170',
      fixedAnalysisCode: definition.fixedAnalysisCode,
      severity: SpedAnalysisSeverity.ERROR,
      when: definition.when as ItemPredicateConditionGroup,
      message: definition.message as string,
    },
    resultDefinition: {
      fields,
      issueFields,
    },
  };
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ItemPredicateValidationError(label + ' deve ser um objeto.');
  }

  return value as Record<string, unknown>;
}

function validateGroup(
  nodeInput: unknown,
  depth: number,
  conditionCount: { value: number },
  path: string,
) {
  if (depth > MAX_GROUP_DEPTH) {
    throw new ItemPredicateValidationError(
      path + ' excede a profundidade máxima de ' + MAX_GROUP_DEPTH + '.',
    );
  }

  const node = asRecord(nodeInput, path);
  const hasAll = 'all' in node;
  const hasAny = 'any' in node;

  if (hasAll === hasAny) {
    throw new ItemPredicateValidationError(
      path + ' deve usar exatamente um agrupador: all ou any.',
    );
  }

  const key = hasAll ? 'all' : 'any';
  const children = node[key];
  if (!Array.isArray(children) || !children.length) {
    throw new ItemPredicateValidationError(
      path + '.' + key + ' deve ser uma lista preenchida.',
    );
  }

  if (children.length > MAX_GROUP_WIDTH) {
    throw new ItemPredicateValidationError(
      path + ' excede o limite de ' + MAX_GROUP_WIDTH + ' condições no mesmo grupo.',
    );
  }

  children.forEach((child, index) => {
    const childPath = path + '.' + key + '[' + index + ']';
    if (isConditionLike(child)) {
      validateCondition(child, conditionCount, childPath);
      return;
    }

    validateGroup(child, depth + 1, conditionCount, childPath);
  });
}
function isConditionLike(value: unknown): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    'field' in value
  );
}

function validateCondition(
  conditionInput: Record<string, unknown>,
  conditionCount: { value: number },
  path: string,
) {
  conditionCount.value += 1;

  const field = conditionInput.field;
  if (typeof field !== 'string' || !(field in CONDITION_FIELDS)) {
    throw new ItemPredicateValidationError(
      path + '.field não está na whitelist de campos permitidos.',
    );
  }

  const operator = conditionInput.operator;
  if (typeof operator !== 'string' || !(operator in ItemPredicateOperator)) {
    throw new ItemPredicateValidationError(path + '.operator não é permitido.');
  }

  const fieldType = CONDITION_FIELDS[field as ItemPredicateFieldPath];
  const typedOperator = operator as ItemPredicateOperator;
  const allowedOperators =
    fieldType === 'string' ? STRING_OPERATORS : NUMBER_OPERATORS;

  if (!allowedOperators.has(typedOperator)) {
    throw new ItemPredicateValidationError(
      path + '.operator ' + typedOperator + ' não é compatível com ' + field + '.',
    );
  }

  if (
    typedOperator === ItemPredicateOperator.IS_EMPTY ||
    typedOperator === ItemPredicateOperator.IS_NOT_EMPTY ||
    typedOperator === ItemPredicateOperator.IS_ZERO ||
    typedOperator === ItemPredicateOperator.IS_NOT_ZERO
  ) {
    if ('value' in conditionInput || 'values' in conditionInput) {
      throw new ItemPredicateValidationError(
        path + '.operator ' + typedOperator + ' não deve receber value nem values.',
      );
    }
    return;
  }

  if (
    typedOperator === ItemPredicateOperator.IN ||
    typedOperator === ItemPredicateOperator.NOT_IN
  ) {
    if (!Array.isArray(conditionInput.values) || !conditionInput.values.length) {
      throw new ItemPredicateValidationError(
        path + '.values deve ser uma lista preenchida.',
      );
    }

    conditionInput.values.forEach((value, index) =>
      validateValueType(value, fieldType, path + '.values[' + index + ']'),
    );

    if ('value' in conditionInput) {
      throw new ItemPredicateValidationError(
        path + ' deve usar values, sem value, para ' + typedOperator + '.',
      );
    }
    return;
  }

  validateValueType(conditionInput.value, fieldType, path + '.value');
  if ('values' in conditionInput) {
    throw new ItemPredicateValidationError(
      path + ' deve usar value, sem values, para ' + typedOperator + '.',
    );
  }
}

function validateValueType(value: unknown, fieldType: FieldType, path: string) {
  if (fieldType === 'string') {
    if (typeof value !== 'string' || !value.trim()) {
      throw new ItemPredicateValidationError(
        path + ' deve ser uma string preenchida.',
      );
    }
    return;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ItemPredicateValidationError(path + ' deve ser um número finito.');
  }
}

function validateTemplate(value: unknown, path: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ItemPredicateValidationError(path + ' deve ser uma string preenchida.');
  }

  const matches = value.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g);
  for (const match of matches) {
    const placeholder = match[1].trim();
    if (!ALLOWED_TEMPLATE_FIELDS.has(placeholder)) {
      throw new ItemPredicateValidationError(
        path + ' usa placeholder não permitido: ' + placeholder + '.',
      );
    }
  }
}

function validateFields(value: unknown): SpedAnalysisField[] {
  if (!Array.isArray(value) || !value.length) {
    throw new ItemPredicateValidationError(
      'resultDefinition.fields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.fields[' + index + ']');
    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new ItemPredicateValidationError(
        'resultDefinition.fields[' + index + '].name deve ser preenchido.',
      );
    }

    if (typeof field.description !== 'string' || !field.description.trim()) {
      throw new ItemPredicateValidationError(
        'resultDefinition.fields[' + index + '].description deve ser preenchido.',
      );
    }

    if (typeof field.order !== 'number' || !Number.isInteger(field.order)) {
      throw new ItemPredicateValidationError(
        'resultDefinition.fields[' + index + '].order deve ser inteiro.',
      );
    }

    if (
      typeof field.dataType !== 'string' ||
      !SPED_ANALYSIS_DATA_TYPES.has(field.dataType as SpedAnalysisDataType)
    ) {
      throw new ItemPredicateValidationError(
        'resultDefinition.fields[' + index + '].dataType não é permitido.',
      );
    }

    return {
      name: field.name,
      description: field.description,
      order: field.order,
      dataType: field.dataType as SpedAnalysisDataType,
    };
  });
}

function validateIssueFields(value: unknown): ItemPredicateIssueFieldDefinition[] {
  if (!Array.isArray(value) || !value.length) {
    throw new ItemPredicateValidationError(
      'resultDefinition.issueFields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.issueFields[' + index + ']');
    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new ItemPredicateValidationError(
        'resultDefinition.issueFields[' + index + '].name deve ser preenchido.',
      );
    }

    const hasSource = 'source' in field;
    const hasTemplate = 'template' in field;
    if (hasSource === hasTemplate) {
      throw new ItemPredicateValidationError(
        'resultDefinition.issueFields[' +
          index +
          '] deve usar exatamente source ou template.',
      );
    }

    if (hasSource) {
      if (
        typeof field.source !== 'string' ||
        !OUTPUT_FIELDS.has(field.source as ItemPredicateOutputFieldPath)
      ) {
        throw new ItemPredicateValidationError(
          'resultDefinition.issueFields[' + index + '].source não é permitido.',
        );
      }

      return {
        name: field.name,
        source: field.source as ItemPredicateOutputFieldPath,
      };
    }

    validateTemplate(field.template, 'resultDefinition.issueFields[' + index + '].template');
    return {
      name: field.name,
      template: field.template as string,
    };
  });
}
