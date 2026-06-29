import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDataType,
  type SpedAnalysisField,
} from '../contracts/sped-analysis.contract';
import {
  AGGREGATE_CHILD_FIELD_KEYS,
  AGGREGATE_OUTPUT_FIELD_KEYS,
  AGGREGATE_PARENT_FIELD_KEYS,
} from './sped-field-catalog';
import type { IssueFieldDefinition } from './configurable-rule-runtime';

export const AGGREGATE_RECONCILIATION_DSL_VERSION = 1;

export type AggregateChildRecord = 'C170' | 'C190';
export type AggregateFunction = 'SUM';
export type MissingChildrenBehavior = 'IGNORE' | 'COMPARE_ZERO';

export type AggregateParentFieldPath =
  (typeof AGGREGATE_PARENT_FIELD_KEYS)[number];
export type AggregateChildFieldPath =
  (typeof AGGREGATE_CHILD_FIELD_KEYS)[number];
export type AggregateOutputFieldPath =
  | (typeof AGGREGATE_OUTPUT_FIELD_KEYS)[number]
  | 'AGGREGATE.PARENT_VALUE'
  | 'AGGREGATE.CHILD_SUM'
  | 'AGGREGATE.DIFFERENCE';

export interface AggregateReconciliationRuleDefinition {
  dslVersion: typeof AGGREGATE_RECONCILIATION_DSL_VERSION;
  kind: typeof SpedRuleKind.AGGREGATE_RECONCILIATION;
  root: 'C100';
  fixedAnalysisCode: string;
  severity: typeof SpedAnalysisSeverity.ERROR;
  child: AggregateChildRecord;
  parentField: AggregateParentFieldPath;
  childField: AggregateChildFieldPath;
  aggregate: AggregateFunction;
  tolerance: number;
  precision: number;
  missingChildrenBehavior: MissingChildrenBehavior;
  label: string;
  message?: string;
}

export type AggregateIssueFieldDefinition =
  IssueFieldDefinition<AggregateOutputFieldPath>;

export interface AggregateReconciliationResultDefinition {
  fields: SpedAnalysisField[];
  issueFields: AggregateIssueFieldDefinition[];
}

export interface ValidatedAggregateReconciliationRule {
  definition: AggregateReconciliationRuleDefinition;
  resultDefinition: AggregateReconciliationResultDefinition;
}

const SPED_ANALYSIS_DATA_TYPES = new Set<SpedAnalysisDataType>([
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
]);
const PARENT_FIELDS = new Set<string>(AGGREGATE_PARENT_FIELD_KEYS);
const CHILD_FIELDS = new Set<string>(AGGREGATE_CHILD_FIELD_KEYS);
const OUTPUT_FIELDS = new Set<string>([
  ...AGGREGATE_OUTPUT_FIELD_KEYS,
  'AGGREGATE.PARENT_VALUE',
  'AGGREGATE.CHILD_SUM',
  'AGGREGATE.DIFFERENCE',
]);
const ALLOWED_TEMPLATE_FIELDS = OUTPUT_FIELDS;

export class AggregateReconciliationValidationError extends Error {
  constructor(message: string) {
    super('Configuracao AGGREGATE_RECONCILIATION invalida: ' + message);
    this.name = 'AggregateReconciliationValidationError';
  }
}

export function validateAggregateReconciliationRule(
  definitionInput: unknown,
  resultDefinitionInput: unknown,
): ValidatedAggregateReconciliationRule {
  const definition = asRecord(definitionInput, 'definition');
  const resultDefinition = asRecord(resultDefinitionInput, 'resultDefinition');

  if (definition.dslVersion !== AGGREGATE_RECONCILIATION_DSL_VERSION) {
    throw new AggregateReconciliationValidationError(
      'dslVersion deve ser ' + AGGREGATE_RECONCILIATION_DSL_VERSION + '.',
    );
  }

  if (definition.kind !== SpedRuleKind.AGGREGATE_RECONCILIATION) {
    throw new AggregateReconciliationValidationError(
      'kind deve ser AGGREGATE_RECONCILIATION.',
    );
  }

  if (definition.root !== 'C100') {
    throw new AggregateReconciliationValidationError('root deve ser C100.');
  }

  if (
    typeof definition.fixedAnalysisCode !== 'string' ||
    !definition.fixedAnalysisCode.trim()
  ) {
    throw new AggregateReconciliationValidationError(
      'fixedAnalysisCode deve ser uma string preenchida.',
    );
  }

  if (definition.severity !== SpedAnalysisSeverity.ERROR) {
    throw new AggregateReconciliationValidationError(
      'severity deve ser ERROR nesta fase.',
    );
  }

  if (definition.child !== 'C170' && definition.child !== 'C190') {
    throw new AggregateReconciliationValidationError('child deve ser C170 ou C190.');
  }

  if (
    typeof definition.parentField !== 'string' ||
    !PARENT_FIELDS.has(definition.parentField)
  ) {
    throw new AggregateReconciliationValidationError(
      'parentField nao esta na whitelist de campos C100 permitidos.',
    );
  }

  if (
    typeof definition.childField !== 'string' ||
    !CHILD_FIELDS.has(definition.childField)
  ) {
    throw new AggregateReconciliationValidationError(
      'childField nao esta na whitelist de campos filhos permitidos.',
    );
  }

  if (!String(definition.childField).startsWith(definition.child + '.')) {
    throw new AggregateReconciliationValidationError(
      'childField deve pertencer ao registro filho informado.',
    );
  }

  if (definition.aggregate !== 'SUM') {
    throw new AggregateReconciliationValidationError(
      'aggregate deve ser SUM nesta fase.',
    );
  }

  const tolerance = normalizeFiniteNumber(definition.tolerance, 'tolerance');
  if (tolerance < 0) {
    throw new AggregateReconciliationValidationError(
      'tolerance deve ser maior ou igual a zero.',
    );
  }

  const precision = normalizeInteger(definition.precision, 'precision');
  if (precision < 0 || precision > 6) {
    throw new AggregateReconciliationValidationError(
      'precision deve estar entre 0 e 6.',
    );
  }

  const missingChildrenBehavior =
    definition.missingChildrenBehavior === 'COMPARE_ZERO'
      ? 'COMPARE_ZERO'
      : 'IGNORE';

  if (definition.message !== undefined) {
    validateTemplate(definition.message, 'definition.message');
  }

  if (typeof definition.label !== 'string' || !definition.label.trim()) {
    throw new AggregateReconciliationValidationError(
      'label deve ser uma string preenchida.',
    );
  }

  return {
    definition: {
      dslVersion: AGGREGATE_RECONCILIATION_DSL_VERSION,
      kind: SpedRuleKind.AGGREGATE_RECONCILIATION,
      root: 'C100',
      fixedAnalysisCode: definition.fixedAnalysisCode as string,
      severity: SpedAnalysisSeverity.ERROR,
      child: definition.child as AggregateChildRecord,
      parentField: definition.parentField as AggregateParentFieldPath,
      childField: definition.childField as AggregateChildFieldPath,
      aggregate: 'SUM',
      tolerance,
      precision,
      missingChildrenBehavior,
      label: definition.label as string,
      message: definition.message as string | undefined,
    },
    resultDefinition: {
      fields: validateFields(resultDefinition.fields),
      issueFields: validateIssueFields(resultDefinition.issueFields),
    },
  };
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AggregateReconciliationValidationError(label + ' deve ser objeto.');
  }

  return value as Record<string, unknown>;
}

function normalizeFiniteNumber(value: unknown, label: string) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AggregateReconciliationValidationError(
      label + ' deve ser um numero finito.',
    );
  }

  return value;
}

function normalizeInteger(value: unknown, label: string) {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new AggregateReconciliationValidationError(label + ' deve ser inteiro.');
  }

  return value;
}

function validateTemplate(value: unknown, path: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AggregateReconciliationValidationError(
      path + ' deve ser uma string preenchida.',
    );
  }

  const matches = value.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g);
  for (const match of matches) {
    const placeholder = match[1].trim();
    if (!ALLOWED_TEMPLATE_FIELDS.has(placeholder)) {
      throw new AggregateReconciliationValidationError(
        path + ' usa placeholder nao permitido: ' + placeholder + '.',
      );
    }
  }
}

function validateFields(value: unknown): SpedAnalysisField[] {
  if (!Array.isArray(value) || !value.length) {
    throw new AggregateReconciliationValidationError(
      'resultDefinition.fields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.fields[' + index + ']');

    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new AggregateReconciliationValidationError(
        'resultDefinition.fields[' + index + '].name deve ser preenchido.',
      );
    }

    if (typeof field.description !== 'string' || !field.description.trim()) {
      throw new AggregateReconciliationValidationError(
        'resultDefinition.fields[' + index + '].description deve ser preenchido.',
      );
    }

    if (typeof field.order !== 'number' || !Number.isInteger(field.order)) {
      throw new AggregateReconciliationValidationError(
        'resultDefinition.fields[' + index + '].order deve ser inteiro.',
      );
    }

    if (
      typeof field.dataType !== 'string' ||
      !SPED_ANALYSIS_DATA_TYPES.has(field.dataType as SpedAnalysisDataType)
    ) {
      throw new AggregateReconciliationValidationError(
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

function validateIssueFields(value: unknown): AggregateIssueFieldDefinition[] {
  if (!Array.isArray(value) || !value.length) {
    throw new AggregateReconciliationValidationError(
      'resultDefinition.issueFields deve ser uma lista preenchida.',
    );
  }

  return value.map((fieldInput, index) => {
    const field = asRecord(fieldInput, 'resultDefinition.issueFields[' + index + ']');

    if (typeof field.name !== 'string' || !field.name.trim()) {
      throw new AggregateReconciliationValidationError(
        'resultDefinition.issueFields[' + index + '].name deve ser preenchido.',
      );
    }

    const hasSource = 'source' in field;
    const hasTemplate = 'template' in field;
    if (hasSource === hasTemplate) {
      throw new AggregateReconciliationValidationError(
        'resultDefinition.issueFields[' +
          index +
          '] deve usar exatamente source ou template.',
      );
    }

    if (hasSource) {
      if (typeof field.source !== 'string' || !OUTPUT_FIELDS.has(field.source)) {
        throw new AggregateReconciliationValidationError(
          'resultDefinition.issueFields[' + index + '].source nao e permitido.',
        );
      }

      return {
        name: field.name,
        source: field.source as AggregateOutputFieldPath,
      };
    }

    validateTemplate(field.template, 'resultDefinition.issueFields[' + index + '].template');
    return {
      name: field.name,
      template: field.template as string,
    };
  });
}
