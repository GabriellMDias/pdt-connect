import { AnalisesDisponiveis } from '../analisesSped/analises-disponiveis';
import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDefinition,
} from '../contracts/sped-analysis.contract';
import {
  LOOKUP_PREDICATE_DSL_VERSION,
  LookupPredicateOperator,
  type LookupPredicateConditionGroup,
  type LookupPredicateIssueFieldDefinition,
  type LookupPredicateResultDefinition,
  type LookupPredicateRuleDefinition,
  type LookupMissingBehavior,
} from './lookup-predicate-dsl';

export type LookupPredicateSeedRule = {
  code: string;
  name: string;
  description: string;
  groupName: string;
  executionOrder: number;
  definition: LookupPredicateRuleDefinition;
  resultDefinition: LookupPredicateResultDefinition;
};

type RuleSpec = {
  code: string;
  executionOrder: number;
  missingLookupBehavior: LookupMissingBehavior;
  when: LookupPredicateConditionGroup;
  message: string;
};

const fixedAnalysesByCode = new Map(
  AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]),
);

const ISSUE_FIELDS_TIPO_ITEM: LookupPredicateIssueFieldDefinition[] = [
  { name: 'chave', source: 'NOTE.CHAVE' },
  { name: 'numDoc', source: 'C100.NUM_DOC' },
  { name: 'codItem', source: 'C170.COD_ITEM' },
  { name: 'descrItem', source: '0200.DESCR_ITEM' },
  { name: 'cfop', source: 'C170.CFOP' },
  { name: 'tipoItem', source: '0200.TIPO_ITEM' },
  { name: 'erro', template: '' },
];

const SPECS: RuleSpec[] = [
  {
    code: 'CFOP1556_TIPOITEM7',
    executionOrder: 120,
    missingLookupBehavior: 'FAIL',
    when: {
      all: [
        { field: 'C170.CFOP', operator: LookupPredicateOperator.EQ, value: '1556' },
        {
          field: '0200.TIPO_ITEM',
          operator: LookupPredicateOperator.NEQ,
          value: '07',
        },
      ],
    },
    message: 'CFOP 1556 exige Tipo Item = 07, mas encontrado {{0200.TIPO_ITEM}}',
  },
  {
    code: 'CFOP1551_TIPOITEM8',
    executionOrder: 130,
    missingLookupBehavior: 'FAIL',
    when: {
      all: [
        { field: 'C170.CFOP', operator: LookupPredicateOperator.EQ, value: '1551' },
        {
          field: '0200.TIPO_ITEM',
          operator: LookupPredicateOperator.NEQ,
          value: '08',
        },
      ],
    },
    message: 'CFOP 1551 exige Tipo Item = 08, mas encontrado {{0200.TIPO_ITEM}}',
  },
  {
    code: 'CfopMPTipoItem0102',
    executionOrder: 140,
    missingLookupBehavior: 'FAIL',
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: LookupPredicateOperator.IN,
          values: ['1101', '1401', '2101', '2401'],
        },
        {
          field: '0200.TIPO_ITEM',
          operator: LookupPredicateOperator.NOT_IN,
          values: ['01', '02'],
        },
      ],
    },
    message:
      'CFOP {{C170.CFOP}} exige Tipo Item = 01 ou 02, mas encontrado {{0200.TIPO_ITEM}}',
  },
  {
    code: 'TIPOITEM7CFOP1407E1556',
    executionOrder: 150,
    missingLookupBehavior: 'USE_NULL',
    when: {
      all: [
        {
          field: '0200.TIPO_ITEM',
          operator: LookupPredicateOperator.EQ,
          value: '07',
        },
        {
          field: 'C170.CFOP',
          operator: LookupPredicateOperator.NOT_IN,
          values: ['1407', '1556'],
        },
      ],
    },
    message:
      'Tipo Item = 07 exige CFOP 1.407 ou 1.556, mas encontrado {{C170.CFOP}}',
  },
];

export const LOOKUP_PREDICATE_SEED_RULES: LookupPredicateSeedRule[] = SPECS.map(
  (spec) => {
    const fixed = getFixedAnalysis(spec.code);
    return {
      code: spec.code,
      name: fixed.description,
      description: fixed.description,
      groupName: fixed.groupName,
      executionOrder: spec.executionOrder,
      definition: {
        dslVersion: LOOKUP_PREDICATE_DSL_VERSION,
        kind: SpedRuleKind.LOOKUP_PREDICATE,
        root: 'C170',
        fixedAnalysisCode: spec.code,
        severity: SpedAnalysisSeverity.ERROR,
        missingLookupBehavior: spec.missingLookupBehavior,
        when: spec.when,
        message: spec.message,
      },
      resultDefinition: {
        fields: fixed.fields.map((field) => ({ ...field })),
        issueFields: ISSUE_FIELDS_TIPO_ITEM.map((field) =>
          field.name === 'erro'
            ? { ...field, template: spec.message }
            : { ...field },
        ),
      },
    };
  },
);

function getFixedAnalysis(code: string): SpedAnalysisDefinition {
  const analysis = fixedAnalysesByCode.get(code);
  if (!analysis) {
    throw new Error('Analise fixa nao encontrada para seed SPED lookup: ' + code);
  }

  return analysis;
}
