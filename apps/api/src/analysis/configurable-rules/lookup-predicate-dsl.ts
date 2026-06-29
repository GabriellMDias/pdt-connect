import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDataType,
  type SpedAnalysisField,
} from '../contracts/sped-analysis.contract';
import {
  LOOKUP_PREDICATE_CONDITION_FIELD_KEYS,
  LOOKUP_PREDICATE_CONDITION_FIELD_TYPES,
  LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS,
  SpedConfigurableOperator,
  type SpedConfigurableFieldValueType,
} from './sped-field-catalog';
import type {
  ConfigurableCondition,
  ConfigurableConditionGroup,
  ConfigurableConditionNode,
  IssueFieldDefinition,
} from './configurable-rule-runtime';

export const LOOKUP_PREDICATE_DSL_VERSION = 1;

export const LookupPredicateOperator = SpedConfigurableOperator;
export type LookupPredicateOperator =
  (typeof LookupPredicateOperator)[keyof typeof LookupPredicateOperator];

export type LookupPredicateFieldPath =
  (typeof LOOKUP_PREDICATE_CONDITION_FIELD_KEYS)[number];

export type LookupPredicateOutputFieldPath =
  (typeof LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS)[number];

export type LookupMissingBehavior = 'FAIL' | 'USE_NULL';

export type LookupPredicateCondition =
  ConfigurableCondition<LookupPredicateFieldPath>;
export type LookupPredicateConditionGroup =
  ConfigurableConditionGroup<LookupPredicateFieldPath>;
export type LookupPredicateConditionNode =
  ConfigurableConditionNode<LookupPredicateFieldPath>;

export interface LookupPredicateRuleDefinition {
  dslVersion: typeof LOOKUP_PREDICATE_DSL_VERSION;
  kind: typeof SpedRuleKind.LOOKUP_PREDICATE;
  root: 'C170';
  fixedAnalysisCode: string;
  severity: typeof SpedAnalysisSeverity.ERROR;
  missingLookupBehavior?: LookupMissingBehavior;
  when: LookupPredicateConditionGroup;
  message: string;
}

export type LookupPredicateIssueFieldDefinition =
  IssueFieldDefinition<LookupPredicateOutputFieldPath>;

export interface LookupPredicateResultDefinition {
  fields: SpedAnalysisField[];
  issueFields: LookupPredicateIssueFieldDefinition[];
}

export interface ValidatedLookupPredicateRule {
  definition: LookupPredicateRuleDefinition;
  resultDefinition: LookupPredicateResultDefinition;
}

type FieldType = SpedConfigurableFieldValueType;

const MAX_GROUP_DEPTH = 3;
const MAX_CONDITION_COUNT = 20;
const MAX_GROUP_WIDTH = 10;

const CONDITION_FIELDS = LOOKUP_PREDICATE_CONDITION_FIELD_TYPES;
const OUTPUT_FIELDS = new Set<LookupPredicateOutputFieldPath>(
  LOOKUP_PREDICATE_OUTPUT_FIELD_KEYS,
);
const ALLOWED_TEMPLATE_FIELDS = new Set<string>([
  ...Object.keys(CONDITION_FIELDS),
  ...OUTPUT_FIELDS,
]);
const SPED_ANALYSIS_DATA_TYPES = new Set<SpedAnalysisDataType>([
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
]);
const STRING_OPERATORS = new Set<LookupPredicateOperator>([
  LookupPredicateOperator.EQ,
  LookupPredicateOperator.NEQ,
  LookupPredicateOperator.IN,
  LookupPredicateOperator.NOT_IN,
  LookupPredicateOperator.IS_EMPTY,
  LookupPredicateOperator.IS_NOT_EMPTY,
]);
const NUMBER_OPERATORS = new Set<LookupPredicateOperator>([
  LookupPredicateOperator.EQ,
  LookupPredicateOperator.NEQ,
  LookupPredicateOperator.GT,
  LookupPredicateOperator.GTE,
  LookupPredicateOperator.LT,
  LookupPredicateOperator.LTE,
  LookupPredicateOperator.IS_ZERO,
  LookupPredicateOperator.IS_NOT_ZERO,
]);

export class LookupPredicateValidationError extends Error {
  constructor(message: string) {
    super('Configuracao LOOKUP_PREDICATE invalida: ' + message);
    this.name = 'LookupPredicateValidationError';
  }
}

export function validateLookupPredicateRule(
  definitionInput: unknown,
  resultDefinitionInput: unknown,
): ValidatedLookupPredicateRule {
  const definition = asRecord(definitionInput, 'definition');
  const resultDefinition = asRecord(resultDefinitionInput, 'resultDefinition');

  if (definition.dslVersion !== LOOKUP_PREDICATE_DSL_VERSION) {
    throw new LookupPredicateValidationError(
      'dslVersion deve ser ' + LOOKUP_PREDICATE_DSL_VERSION + '.',
    );
  }

  if (definition.kind !== SpedRuleKind.LOOKUP_PREDICATE) {
    throw new LookupPredicateValidationError('kind deve ser LOOKUP_PREDICATE.');
  }

  if (definition.root !== 'C170') {
    throw new LookupPredicateValidationError('root deve ser C170.');
  }

  if (
    typeof definition.fixedAnalysisCode !== 'string' ||
    !definition.fixedAnalysisCode.trim()
  ) {
    throw new LookupPredicateValidationError(
      'fixedAnalysisCode deve ser uma string preenchida.',
    );
  }

  if (definition.severity !== SpedAnalysisSeverity.ERROR) {
    throw new LookupPredicateValidationError('severity deve ser ERROR nesta fase.');
  }

  const missingLookupBehavior = normalizeMissingLookupBehavior(
    definition.missingLookupBehavior,
  );
  validateTemplate(definition.message, 'definition.message');
  const conditionCount = { value: 0 };
  validateGroup(definition.when, 1, conditionCount, 'definition.when');

  if (conditionCount.value > MAX_CONDITION_COUNT) {
    throw new LookupPredicateValidationError(
      'a regra excede o limite de ' + MAX_CONDITION_COUNT + ' condicoes.',
    );
  }

  return {
    definition: {
      dslVersion: LOOKUP_PREDICATE_DSL_VERSION,
      kind: SpedRuleKind.LOOKUP_PREDICATE,
      root: 'C170',
      fixedAnalysisCode: definition.fixedAnalysisCode as string,
      severity: SpedAnalysisSeverity.ERROR,
      missingLookupBehavior,
      when: definition.when as LookupPredicateConditionGroup,
      message: definition.message as string,
    },
    resultDefinition: {
      fields: validateFields(resultDefinition.fields),
      issueFields: validateIssueFields(resultDefinition.issueFields),
    },
  };
}

function normalizeMissingLookupBehavior(value: unknown): LookupMissingBehavior {
  if (value === undefined || value === null) return 'FAIL';
  if (value === 'FAIL' || value === 'USE_NULL') return value;

  throw new LookupPredicateValidationError(
    'missingLookupBehavior deve ser FAIL ou USE_NULL.',
  );
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new LookupPredicateValidationError(label + ' deve ser um objeto.');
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
    throw new LookupPredicateValidationError(
      path + ' excede a profundidade maxima de ' + MAX_GROUP_DEPTH + '.',
    );
  }

  const node = asRecord(nodeInput, path);
  const hasAll = 'all' in node;
  const hasAny = 'any' in node;

  if (hasAll === hasAny) {
    throw new LookupPredicateValidationError(
      path + ' deve usar exatamente um agrupador: all ou any.',
    );
  }

  const key = hasAll ? 'all' : 'any';
  const children = node[key];
  if (!Array.isArray(children) || !children.length) {
    throw new LookupPredicateValidationError(
      path + '.' + key + ' deve ser uma lista preenchida.',
    );
  }

  if (children.length > MAX_GROUP_WIDTH) {
    throw new LookupPredicateValidationError(
      path + ' excede o limite de ' + MAX_GROUP_WIDTH + ' condicoes no mesmo grupo.',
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
    throw new LookupPredicateValidationError(
      path + '.field nao esta na whitelist de campos permitidos.',
    );
  }

  const operator = conditionInput.operator;
  if (typeof operator !== 'string' || !(operator in LookupPredicateOperator)) {
    throw new LookupPredicateValidationError(path + '.operator nao e permitido.');
  }

  const fieldType = CONDITION_FIELDS[field as LookupPredicateFieldPath];
  const typedOperator = operator as LookupPredicateOperator;
  const allowedOperators =
    fieldType === 'string' ? STRING_OPERATORS : NUMBER_OPERATORS;

  if (!allowedOperators.has(typedOperator)) {
    throw new LookupPredicateValidationError(
      path + '.operator ' + typedOperator + ' nao e compativel com ' + field + '.',
    );
  }

  if (
    typedOperator === LookupPredicateOperator.IS_EMPTY ||
    typedOperator === LookupPredicateOperator.IS_NOT_EMPTY ||
    typedOperator === LookupPredicateOperator.IS_ZERO ||
    typedOperator === LookupPredicateOperator.IS_NOT_ZERO
  ) {
    if ('value' in conditionInput || 'values' in conditionInput) {
      throw new LookupPredicateValidationError(
        path + '.operator ' + typedOperator + ' nao deve receber value nem values.',
      );
    }
    return;
  }

  if (
    typedOperator === LookupPredicateOperator.IN ||
    typedOperator === LookupPredicateOperator.NOT_IN
  ) {
    if (!Array.isArray(conditionInput.values) || !conditionInput.values.length) {
      throw new LookupPredicateValidationError(
        path + '.values deve ser uma lista preenchida.',
      );
    }

    conditionInput.values.forEach((value, index) =>
      validateValueType(value, fieldType, path + '.values[' + index + ']'),
    );

    if ('value' in conditionInput) {
      throw new LookupPredicateValidationError(
        path + ' deve usar values, sem value, para ' + typedOperator + '.',
      );
    }
    return;
  }

  validateValueType(conditionInput.value, fieldType, path + '.value');
  if ('values' in conditionInput) {
    throw new LookupPredicateValidationError(
      path + ' deve usar value, sem values, para ' + typedOperator + '.',
    );
  }
}

function validateValueType(value: unknown, fieldType: FieldType, path: string) {
  if (fieldType === 'string') {
    if (typeof value !== 'string' || !value.trim()) {
      throw new LookupPredicateValidationError(
        path + ' deve ser uma string preenchida.',
      );
    }
    return;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new LookupPredicateValidationError(path + ' deve ser um numero finito.');
  }
}

function validateTemplate(value: unknown, path: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new LookupPredicateValidationError(path + ' deve ser uma string preenchida.');
  }

  const matches = value.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g);
  for (const match of matches) {
    const placeholder = match[1].trim();
    if (!ALLOWED_TEMPLATE_FIELDS.has(placeholder)) {
      throw new LookupPredicateValidationError(
        path + ' usa placeholder nao permitido: ' + placeholder + '.',
      );
    }
  }
}

function validateFields(value: unknown): SpedAnalysisField[] {
  if (!Array.isArray(value) || !value.length) {
    throw new LookupPredicateValidationError(
      'resultDefinition.fields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.fields[' + index + ']');

    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new LookupPredicateValidationError(
        'resultDefinition.fields[' + index + '].name deve ser preenchido.',
      );
    }

    if (typeof field.description !== 'string' || !field.description.trim()) {
      throw new LookupPredicateValidationError(
        'resultDefinition.fields[' + index + '].description deve ser preenchido.',
      );
    }

    if (typeof field.order !== 'number' || !Number.isInteger(field.order)) {
      throw new LookupPredicateValidationError(
        'resultDefinition.fields[' + index + '].order deve ser inteiro.',
      );
    }

    if (
      typeof field.dataType !== 'string' ||
      !SPED_ANALYSIS_DATA_TYPES.has(field.dataType as SpedAnalysisDataType)
    ) {
      throw new LookupPredicateValidationError(
        'resultDefinition.fields[' + index + '].dataType nao e permitido.',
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

function validateIssueFields(value: unknown): LookupPredicateIssueFieldDefinition[] {
  if (!Array.isArray(value) || !value.length) {
    throw new LookupPredicateValidationError(
      'resultDefinition.issueFields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.issueFields[' + index + ']');
    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new LookupPredicateValidationError(
        'resultDefinition.issueFields[' + index + '].name deve ser preenchido.',
      );
    }

    const hasSource = 'source' in field;
    const hasTemplate = 'template' in field;
    if (hasSource === hasTemplate) {
      throw new LookupPredicateValidationError(
        'resultDefinition.issueFields[' +
          index +
          '] deve usar exatamente source ou template.',
      );
    }

    if (hasSource) {
      if (
        typeof field.source !== 'string' ||
        !OUTPUT_FIELDS.has(field.source as LookupPredicateOutputFieldPath)
      ) {
        throw new LookupPredicateValidationError(
          'resultDefinition.issueFields[' + index + '].source nao e permitido.',
        );
      }

      return {
        name: field.name,
        source: field.source as LookupPredicateOutputFieldPath,
      };
    }

    validateTemplate(field.template, 'resultDefinition.issueFields[' + index + '].template');
    return {
      name: field.name,
      template: field.template as string,
    };
  });
}
