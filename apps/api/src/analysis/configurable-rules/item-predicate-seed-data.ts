import { AnalisesDisponiveis } from '../analisesSped/analises-disponiveis';
import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDefinition,
} from '../contracts/sped-analysis.contract';
import {
  ITEM_PREDICATE_DSL_VERSION,
  ItemPredicateOperator,
  type ItemPredicateConditionGroup,
  type ItemPredicateIssueFieldDefinition,
  type ItemPredicateResultDefinition,
  type ItemPredicateRuleDefinition,
} from './item-predicate-dsl';

export type ItemPredicateSeedRule = {
  code: string;
  name: string;
  description: string;
  groupName: string;
  executionOrder: number;
  definition: ItemPredicateRuleDefinition;
  resultDefinition: ItemPredicateResultDefinition;
};

type RuleSpec = {
  code: string;
  executionOrder: number;
  when: ItemPredicateConditionGroup;
  message: string;
  issueFields: ItemPredicateIssueFieldDefinition[];
};

const fixedAnalysesByCode = new Map(
  AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]),
);

const ISSUE_FIELDS_CST_ICMS: ItemPredicateIssueFieldDefinition[] = [
  { name: 'chave', source: 'NOTE.CHAVE' },
  { name: 'numDoc', source: 'C100.NUM_DOC' },
  { name: 'codItem', source: 'C170.COD_ITEM' },
  { name: 'descrItem', source: '0200.DESCR_ITEM' },
  { name: 'cfop', source: 'C170.CFOP' },
  { name: 'cstICMS', source: 'C170.CST_ICMS' },
  { name: 'erro', template: '' },
];

const ISSUE_FIELDS_CST_ICMS_BONIFICACAO: ItemPredicateIssueFieldDefinition[] = [
  { name: 'chave', source: 'NOTE.CHAVE' },
  { name: 'numDoc', source: 'C100.NUM_DOC' },
  { name: 'codItem', source: 'C170.COD_ITEM' },
  { name: 'descrItem', source: '0200.DESCR_ITEM' },
  { name: 'cfop', source: 'C170.CFOP' },
  { name: 'cstIcms', source: 'C170.CST_ICMS' },
  { name: 'erro', template: '' },
];

const ISSUE_FIELDS_VALOR_ICMS: ItemPredicateIssueFieldDefinition[] = [
  { name: 'chave', source: 'NOTE.CHAVE' },
  { name: 'numDoc', source: 'C100.NUM_DOC' },
  { name: 'codItem', source: 'C170.COD_ITEM' },
  { name: 'descrItem', source: '0200.DESCR_ITEM' },
  { name: 'cfop', source: 'C170.CFOP' },
  { name: 'valorICMS', source: 'C170.VL_ICMS' },
  { name: 'erro', template: '' },
];

const SPECS: RuleSpec[] = [
  {
    code: 'CFOP1406_CSTx60',
    executionOrder: 10,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1406' },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['060'],
        },
      ],
    },
    message: 'CFOP 1406 exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOP1407_CSTx60',
    executionOrder: 20,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1407' },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['060'],
        },
      ],
    },
    message: 'CFOP 1407 exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOP1551_comCredICMS',
    executionOrder: 30,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1551' },
        { field: 'C170.VL_ICMS', operator: ItemPredicateOperator.GT, value: 0 },
      ],
    },
    message:
      'CFOP 1551 não deve ter crédito ICMS. Valor ICMS: {{C170.VL_ICMS}}',
    issueFields: ISSUE_FIELDS_VALOR_ICMS,
  },
  {
    code: 'CFOP1551_CSTx90',
    executionOrder: 40,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1551' },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['090'],
        },
      ],
    },
    message: 'CFOP 1551 exige CST = 090, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOP1556_comCredICMS',
    executionOrder: 50,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1556' },
        { field: 'C170.VL_ICMS', operator: ItemPredicateOperator.GT, value: 0 },
      ],
    },
    message:
      'CFOP 1556 não deve ter crédito ICMS. Valor ICMS: {{C170.VL_ICMS}}',
    issueFields: ISSUE_FIELDS_VALOR_ICMS,
  },
  {
    code: 'CFOP1556_CSTx90',
    executionOrder: 60,
    when: {
      all: [
        { field: 'C170.CFOP', operator: ItemPredicateOperator.EQ, value: '1556' },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['090'],
        },
      ],
    },
    message: 'CFOP 1556 exige CST = 090, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOPBonif_comCredICMSCST0220',
    executionOrder: 70,
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: ItemPredicateOperator.IN,
          values: ['1910', '2910'],
        },
        { field: 'C170.VL_ICMS', operator: ItemPredicateOperator.GT, value: 0 },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['000', '020'],
        },
      ],
    },
    message:
      'Entrada de Bonificacao com Credito de ICMS com CST Diferente de x00 ou x20',
    issueFields: ISSUE_FIELDS_CST_ICMS_BONIFICACAO,
  },
  {
    code: 'CFOPBonif_semCredICMSCST9060',
    executionOrder: 80,
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: ItemPredicateOperator.IN,
          values: ['1910', '2910'],
        },
        { field: 'C170.VL_ICMS', operator: ItemPredicateOperator.IS_ZERO },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['090', '060'],
        },
      ],
    },
    message:
      'Entrada de Bonificacao sem Credito de ICMS com CST Diferente de x90 ou x60',
    issueFields: ISSUE_FIELDS_CST_ICMS_BONIFICACAO,
  },
  {
    code: 'CFOPMPRev_CSTx02090',
    executionOrder: 90,
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: ItemPredicateOperator.IN,
          values: ['1101', '2101', '1102', '2102'],
        },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['000', '020', '040', '090'],
        },
      ],
    },
    message:
      'CFOP {{C170.CFOP}} exige CST = 000, 020, 040 ou 090, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOPMPSubTrib_CSTx60',
    executionOrder: 100,
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: ItemPredicateOperator.IN,
          values: ['1401', '2401'],
        },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['060'],
        },
      ],
    },
    message: 'CFOP {{C170.CFOP}} exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
  {
    code: 'CFOPRevSubTrib_CSTx60',
    executionOrder: 110,
    when: {
      all: [
        {
          field: 'C170.CFOP',
          operator: ItemPredicateOperator.IN,
          values: ['1403', '2403'],
        },
        {
          field: 'C170.CST_ICMS',
          operator: ItemPredicateOperator.NOT_IN,
          values: ['060'],
        },
      ],
    },
    message: 'CFOP {{C170.CFOP}} exige CST = 060, mas encontrado {{C170.CST_ICMS}}',
    issueFields: ISSUE_FIELDS_CST_ICMS,
  },
];

export const ITEM_PREDICATE_SEED_RULES: ItemPredicateSeedRule[] = SPECS.map(
  (spec) => {
    const fixed = getFixedAnalysis(spec.code);
    return {
      code: spec.code,
      name: fixed.description,
      description: fixed.description,
      groupName: fixed.groupName,
      executionOrder: spec.executionOrder,
      definition: {
        dslVersion: ITEM_PREDICATE_DSL_VERSION,
        kind: SpedRuleKind.ITEM_PREDICATE,
        root: 'C170',
        fixedAnalysisCode: spec.code,
        severity: SpedAnalysisSeverity.ERROR,
        when: spec.when,
        message: spec.message,
      },
      resultDefinition: {
        fields: fixed.fields.map((field) => ({ ...field })),
        issueFields: spec.issueFields.map((field) =>
          field.name === 'erro' ? { ...field, template: spec.message } : { ...field },
        ),
      },
    };
  },
);

function getFixedAnalysis(code: string): SpedAnalysisDefinition {
  const analysis = fixedAnalysesByCode.get(code);
  if (!analysis) {
    throw new Error('Análise fixa não encontrada para seed SPED: ' + code);
  }

  return analysis;
}
