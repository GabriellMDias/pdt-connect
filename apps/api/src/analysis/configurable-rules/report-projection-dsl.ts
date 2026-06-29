import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDataType,
  type SpedAnalysisField,
} from '../contracts/sped-analysis.contract';
import {
  REPORT_PROJECTION_CONDITION_FIELD_KEYS,
  REPORT_PROJECTION_CONDITION_FIELD_TYPES,
  REPORT_PROJECTION_OUTPUT_FIELD_KEYS,
  SpedConfigurableOperator,
  type SpedConfigurableFieldValueType,
} from './sped-field-catalog';
import type {
  ConfigurableCondition,
  ConfigurableConditionGroup,
  ConfigurableConditionNode,
  IssueFieldDefinition,
} from './configurable-rule-runtime';

export const REPORT_PROJECTION_DSL_VERSION = 1;

export type ReportProjectionFieldPath =
  (typeof REPORT_PROJECTION_CONDITION_FIELD_KEYS)[number];
export type ReportProjectionOutputFieldPath =
  (typeof REPORT_PROJECTION_OUTPUT_FIELD_KEYS)[number];
export type ReportProjectionCondition =
  ConfigurableCondition<ReportProjectionFieldPath>;
export type ReportProjectionConditionGroup =
  ConfigurableConditionGroup<ReportProjectionFieldPath>;
export type ReportProjectionConditionNode =
  ConfigurableConditionNode<ReportProjectionFieldPath>;

export interface ReportProjectionRuleDefinition {
  dslVersion: typeof REPORT_PROJECTION_DSL_VERSION;
  kind: typeof SpedRuleKind.REPORT_PROJECTION;
  root: 'C170';
  fixedAnalysisCode: string;
  severity: typeof SpedAnalysisSeverity.INFO;
  when?: ReportProjectionConditionGroup;
}

export type ReportProjectionRowFieldDefinition =
  IssueFieldDefinition<ReportProjectionOutputFieldPath>;

export interface ReportProjectionResultDefinition {
  fields: SpedAnalysisField[];
  rowFields: ReportProjectionRowFieldDefinition[];
}

export interface ValidatedReportProjectionRule {
  definition: ReportProjectionRuleDefinition;
  resultDefinition: ReportProjectionResultDefinition;
}

type FieldType = SpedConfigurableFieldValueType;

const MAX_GROUP_DEPTH = 3;
const MAX_CONDITION_COUNT = 20;
const MAX_GROUP_WIDTH = 10;
const CONDITION_FIELDS = REPORT_PROJECTION_CONDITION_FIELD_TYPES;
const OUTPUT_FIELDS = new Set<ReportProjectionOutputFieldPath>(
  REPORT_PROJECTION_OUTPUT_FIELD_KEYS,
);
const SPED_ANALYSIS_DATA_TYPES = new Set<SpedAnalysisDataType>([
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
]);
const STRING_OPERATORS = new Set<SpedConfigurableOperator>([
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.IN,
  SpedConfigurableOperator.NOT_IN,
  SpedConfigurableOperator.IS_EMPTY,
  SpedConfigurableOperator.IS_NOT_EMPTY,
]);
const NUMBER_OPERATORS = new Set<SpedConfigurableOperator>([
  SpedConfigurableOperator.EQ,
  SpedConfigurableOperator.NEQ,
  SpedConfigurableOperator.GT,
  SpedConfigurableOperator.GTE,
  SpedConfigurableOperator.LT,
  SpedConfigurableOperator.LTE,
  SpedConfigurableOperator.IS_ZERO,
  SpedConfigurableOperator.IS_NOT_ZERO,
]);

export class ReportProjectionValidationError extends Error {
  constructor(message: string) {
    super('Configuracao REPORT_PROJECTION invalida: ' + message);
    this.name = 'ReportProjectionValidationError';
  }
}

export function validateReportProjectionRule(
  definitionInput: unknown,
  resultDefinitionInput: unknown,
): ValidatedReportProjectionRule {
  const definition = asRecord(definitionInput, 'definition');
  const resultDefinition = asRecord(resultDefinitionInput, 'resultDefinition');

  if (definition.dslVersion !== REPORT_PROJECTION_DSL_VERSION) {
    throw new ReportProjectionValidationError(
      'dslVersion deve ser ' + REPORT_PROJECTION_DSL_VERSION + '.',
    );
  }

  if (definition.kind !== SpedRuleKind.REPORT_PROJECTION) {
    throw new ReportProjectionValidationError('kind deve ser REPORT_PROJECTION.');
  }

  if (definition.root !== 'C170') {
    throw new ReportProjectionValidationError('root deve ser C170.');
  }

  if (
    typeof definition.fixedAnalysisCode !== 'string' ||
    !definition.fixedAnalysisCode.trim()
  ) {
    throw new ReportProjectionValidationError(
      'fixedAnalysisCode deve ser uma string preenchida.',
    );
  }

  if (definition.severity !== SpedAnalysisSeverity.INFO) {
    throw new ReportProjectionValidationError('severity deve ser INFO.');
  }

  let when: ReportProjectionConditionGroup | undefined;
  if (definition.when !== undefined) {
    const conditionCount = { value: 0 };
    validateGroup(definition.when, 1, conditionCount, 'definition.when');
    if (conditionCount.value > MAX_CONDITION_COUNT) {
      throw new ReportProjectionValidationError(
        'a regra excede o limite de ' + MAX_CONDITION_COUNT + ' condicoes.',
      );
    }
    when = definition.when as ReportProjectionConditionGroup;
  }

  return {
    definition: {
      dslVersion: REPORT_PROJECTION_DSL_VERSION,
      kind: SpedRuleKind.REPORT_PROJECTION,
      root: 'C170',
      fixedAnalysisCode: definition.fixedAnalysisCode as string,
      severity: SpedAnalysisSeverity.INFO,
      when,
    },
    resultDefinition: {
      fields: validateFields(resultDefinition.fields),
      rowFields: validateRowFields(resultDefinition.rowFields),
    },
  };
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ReportProjectionValidationError(label + ' deve ser objeto.');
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
    throw new ReportProjectionValidationError(
      path + ' excede a profundidade maxima de ' + MAX_GROUP_DEPTH + '.',
    );
  }

  const node = asRecord(nodeInput, path);
  const hasAll = 'all' in node;
  const hasAny = 'any' in node;

  if (hasAll === hasAny) {
    throw new ReportProjectionValidationError(
      path + ' deve usar exatamente um agrupador: all ou any.',
    );
  }

  const key = hasAll ? 'all' : 'any';
  const children = node[key];
  if (!Array.isArray(children) || !children.length) {
    throw new ReportProjectionValidationError(
      path + '.' + key + ' deve ser uma lista preenchida.',
    );
  }

  if (children.length > MAX_GROUP_WIDTH) {
    throw new ReportProjectionValidationError(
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
    throw new ReportProjectionValidationError(
      path + '.field nao esta na whitelist de campos permitidos.',
    );
  }

  const operator = conditionInput.operator;
  if (typeof operator !== 'string' || !(operator in SpedConfigurableOperator)) {
    throw new ReportProjectionValidationError(path + '.operator nao e permitido.');
  }

  const fieldType = CONDITION_FIELDS[field as ReportProjectionFieldPath];
  const typedOperator = operator as SpedConfigurableOperator;
  const allowedOperators =
    fieldType === 'string' ? STRING_OPERATORS : NUMBER_OPERATORS;

  if (!allowedOperators.has(typedOperator)) {
    throw new ReportProjectionValidationError(
      path + '.operator ' + typedOperator + ' nao e compativel com ' + field + '.',
    );
  }

  if (
    typedOperator === SpedConfigurableOperator.IS_EMPTY ||
    typedOperator === SpedConfigurableOperator.IS_NOT_EMPTY ||
    typedOperator === SpedConfigurableOperator.IS_ZERO ||
    typedOperator === SpedConfigurableOperator.IS_NOT_ZERO
  ) {
    if ('value' in conditionInput || 'values' in conditionInput) {
      throw new ReportProjectionValidationError(
        path + '.operator ' + typedOperator + ' nao deve receber value nem values.',
      );
    }
    return;
  }

  if (
    typedOperator === SpedConfigurableOperator.IN ||
    typedOperator === SpedConfigurableOperator.NOT_IN
  ) {
    if (!Array.isArray(conditionInput.values) || !conditionInput.values.length) {
      throw new ReportProjectionValidationError(
        path + '.values deve ser uma lista preenchida.',
      );
    }

    conditionInput.values.forEach((value, index) =>
      validateValueType(value, fieldType, path + '.values[' + index + ']'),
    );

    if ('value' in conditionInput) {
      throw new ReportProjectionValidationError(
        path + ' deve usar values, sem value, para ' + typedOperator + '.',
      );
    }
    return;
  }

  validateValueType(conditionInput.value, fieldType, path + '.value');
  if ('values' in conditionInput) {
    throw new ReportProjectionValidationError(
      path + ' deve usar value, sem values, para ' + typedOperator + '.',
    );
  }
}

function validateValueType(value: unknown, fieldType: FieldType, path: string) {
  if (fieldType === 'string') {
    if (typeof value !== 'string' || !value.trim()) {
      throw new ReportProjectionValidationError(
        path + ' deve ser uma string preenchida.',
      );
    }
    return;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ReportProjectionValidationError(path + ' deve ser um numero finito.');
  }
}

function validateFields(value: unknown): SpedAnalysisField[] {
  if (!Array.isArray(value) || !value.length) {
    throw new ReportProjectionValidationError(
      'resultDefinition.fields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.fields[' + index + ']');

    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new ReportProjectionValidationError(
        'resultDefinition.fields[' + index + '].name deve ser preenchido.',
      );
    }

    if (typeof field.description !== 'string' || !field.description.trim()) {
      throw new ReportProjectionValidationError(
        'resultDefinition.fields[' + index + '].description deve ser preenchido.',
      );
    }

    if (typeof field.order !== 'number' || !Number.isInteger(field.order)) {
      throw new ReportProjectionValidationError(
        'resultDefinition.fields[' + index + '].order deve ser inteiro.',
      );
    }

    if (
      typeof field.dataType !== 'string' ||
      !SPED_ANALYSIS_DATA_TYPES.has(field.dataType as SpedAnalysisDataType)
    ) {
      throw new ReportProjectionValidationError(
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

function validateRowFields(value: unknown): ReportProjectionRowFieldDefinition[] {
  if (!Array.isArray(value) || !value.length) {
    throw new ReportProjectionValidationError(
      'resultDefinition.rowFields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.rowFields[' + index + ']');

    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new ReportProjectionValidationError(
        'resultDefinition.rowFields[' + index + '].name deve ser preenchido.',
      );
    }

    const hasSource = 'source' in field;
    const hasTemplate = 'template' in field;
    if (hasSource === hasTemplate) {
      throw new ReportProjectionValidationError(
        'resultDefinition.rowFields[' +
          index +
          '] deve usar exatamente source ou template.',
      );
    }

    if (hasSource) {
      if (
        typeof field.source !== 'string' ||
        !OUTPUT_FIELDS.has(field.source as ReportProjectionOutputFieldPath)
      ) {
        throw new ReportProjectionValidationError(
          'resultDefinition.rowFields[' + index + '].source nao e permitido.',
        );
      }

      return {
        name: field.name,
        source: field.source as ReportProjectionOutputFieldPath,
        fallback:
          typeof field.fallback === 'string' ||
          typeof field.fallback === 'number'
            ? field.fallback
            : undefined,
      };
    }

    if (typeof field.template !== 'string' || !field.template.trim()) {
      throw new ReportProjectionValidationError(
        'resultDefinition.rowFields[' + index + '].template deve ser preenchido.',
      );
    }

    return {
      name: field.name,
      template: field.template,
    };
  });
}
