import type {
  Registro0200,
  Registro0400,
  RegistroC100,
  RegistroC170,
  RegistroC190,
} from '../parsers/types';

export const SpedRuleSource = {
  FIXED_CODE: 'FIXED_CODE',
  CONFIGURABLE: 'CONFIGURABLE',
} as const;

export type SpedRuleSource =
  (typeof SpedRuleSource)[keyof typeof SpedRuleSource];

export const SpedRuleKind = {
  ITEM_PREDICATE: 'ITEM_PREDICATE',
  LOOKUP_PREDICATE: 'LOOKUP_PREDICATE',
  AGGREGATE_RECONCILIATION: 'AGGREGATE_RECONCILIATION',
  REPORT_PROJECTION: 'REPORT_PROJECTION',
  FIXED_CODE: 'FIXED_CODE',
} as const;

export type SpedRuleKind = (typeof SpedRuleKind)[keyof typeof SpedRuleKind];

export const SpedAnalysisSeverity = {
  ERROR: 'ERROR',
  WARNING: 'WARNING',
  INFO: 'INFO',
} as const;

export type SpedAnalysisSeverity =
  (typeof SpedAnalysisSeverity)[keyof typeof SpedAnalysisSeverity];

export const SpedAnalysisExecutionStatus = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
  SKIPPED: 'SKIPPED',
} as const;

export type SpedAnalysisExecutionStatus =
  (typeof SpedAnalysisExecutionStatus)[keyof typeof SpedAnalysisExecutionStatus];

export type SpedAnalysisDataType =
  | 'string'
  | 'int'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'datetime';

export interface SpedAnalysisField {
  name: string;
  description: string;
  order: number;
  dataType: SpedAnalysisDataType;
}

export interface SpedAnalysisNote {
  c100: RegistroC100;
  itens: RegistroC170[];
  resumosC190: RegistroC190[];
}

export interface SpedAnalysisContext {
  notas: Map<string, SpedAnalysisNote>;
  itens0200: Map<string, Registro0200>;
  registros0400: Map<string, Registro0400>;
}

export type SpedAnalysisIssue = Record<string, unknown>;

export type SpedAnalysisExecutor<
  TIssue extends SpedAnalysisIssue = SpedAnalysisIssue,
> = (
  notas: SpedAnalysisContext['notas'],
  itens0200: SpedAnalysisContext['itens0200'],
  registros0400: SpedAnalysisContext['registros0400'],
) => TIssue[];

export interface SpedAnalysisDefinition<
  TIssue extends SpedAnalysisIssue = SpedAnalysisIssue,
> {
  code: string;
  description: string;
  groupName: string;
  source: SpedRuleSource;
  kind: SpedRuleKind;
  severity: SpedAnalysisSeverity;
  fields: readonly SpedAnalysisField[];
  execute: SpedAnalysisExecutor<TIssue>;
}

export interface SpedAnalysisSummary {
  totalNotas: number;
  notasComErro: number;
  [key: string]: unknown;
}

export interface SpedAnalysisResultMetadata {
  code: string;
  name: string;
  description: string | null;
  groupName: string;
  severity: SpedAnalysisSeverity;
  source: SpedRuleSource;
  kind: SpedRuleKind;
  executionMode: 'FIXED_ONLY' | 'SHADOW' | 'CONFIGURABLE_OFFICIAL' | 'DISABLED';
  executionOrder: number;
  ruleId: number | null;
  ruleVersionId: number | null;
  checksum: string | null;
  fallbackUsed: boolean;
}

export interface SpedAnalysisResultPayload<
  TIssue extends SpedAnalysisIssue = SpedAnalysisIssue,
> {
  fields: readonly SpedAnalysisField[];
  errors: TIssue[];
  summary: SpedAnalysisSummary;
  metadata?: SpedAnalysisResultMetadata;
}

export interface SpedAnalysisExecutionResult<
  TIssue extends SpedAnalysisIssue = SpedAnalysisIssue,
> {
  analysisCode: string;
  source: SpedRuleSource;
  kind: SpedRuleKind;
  severity: SpedAnalysisSeverity;
  status: SpedAnalysisExecutionStatus;
  durationMs: number;
  payload?: SpedAnalysisResultPayload<TIssue>;
  errorMessage?: string;
}

export interface SpedFileAnalysisSummary {
  tipo: string;
  descricao: string;
  totalNotas: number;
  notasComErro: number;
}

export interface SpedFileAnalysisResponse {
  loja: string;
  totalAnalises: number;
  resultados: SpedFileAnalysisSummary[];
}

type FixedAnalysisFieldInput = Omit<SpedAnalysisField, 'dataType'> & {
  dataType: string;
};

const SPED_ANALYSIS_DATA_TYPES = new Set<SpedAnalysisDataType>([
  'string',
  'int',
  'decimal',
  'boolean',
  'date',
  'datetime',
]);

function isSpedAnalysisDataType(value: string): value is SpedAnalysisDataType {
  return SPED_ANALYSIS_DATA_TYPES.has(value as SpedAnalysisDataType);
}

export interface FixedSpedAnalysisImplementation {
  code: string;
  description: string;
  groupName: string;
  fields: readonly FixedAnalysisFieldInput[];
  execute: SpedAnalysisExecutor;
}

export function defineFixedSpedAnalysis(
  implementation: FixedSpedAnalysisImplementation,
  metadata: {
    kind: SpedRuleKind;
    severity?: SpedAnalysisSeverity;
  },
): SpedAnalysisDefinition {
  const fields = implementation.fields.map((field): SpedAnalysisField => {
    if (!isSpedAnalysisDataType(field.dataType)) {
      throw new Error(
        `Invalid SPED analysis data type "${field.dataType}" in ${implementation.code}.${field.name}`,
      );
    }

    return { ...field, dataType: field.dataType };
  });

  return {
    ...implementation,
    source: SpedRuleSource.FIXED_CODE,
    kind: metadata.kind,
    severity: metadata.severity ?? SpedAnalysisSeverity.ERROR,
    fields,
    execute: implementation.execute,
  };
}
