import { AnalisesDisponiveis } from '../analisesSped/analises-disponiveis';
import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDefinition,
} from '../contracts/sped-analysis.contract';
import {
  AGGREGATE_RECONCILIATION_DSL_VERSION,
  type AggregateChildFieldPath,
  type AggregateChildRecord,
  type AggregateIssueFieldDefinition,
  type AggregateParentFieldPath,
  type AggregateReconciliationResultDefinition,
  type AggregateReconciliationRuleDefinition,
} from './aggregate-reconciliation-dsl';

export type AggregateReconciliationSeedRule = {
  code: string;
  name: string;
  description: string;
  groupName: string;
  executionOrder: number;
  definition: AggregateReconciliationRuleDefinition;
  resultDefinition: AggregateReconciliationResultDefinition;
};

type RuleSpec = {
  code: string;
  executionOrder: number;
  child: AggregateChildRecord;
  parentField: AggregateParentFieldPath;
  childField: AggregateChildFieldPath;
  label: string;
};

const fixedAnalysesByCode = new Map(
  AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]),
);

const SPECS: RuleSpec[] = [
  {
    code: 'BaseICMSC100xC190',
    executionOrder: 10,
    child: 'C190',
    parentField: 'C100.VL_DOC',
    childField: 'C190.VL_OPR',
    label: 'Valor',
  },
  {
    code: 'ICMS_C100xC190',
    executionOrder: 20,
    child: 'C190',
    parentField: 'C100.VL_ICMS',
    childField: 'C190.VL_ICMS',
    label: 'ICMS',
  },
  {
    code: 'BaseICMS_C100xC170',
    executionOrder: 30,
    child: 'C170',
    parentField: 'C100.VL_BC_ICMS',
    childField: 'C170.VL_BC_ICMS',
    label: 'Base ICMS',
  },
  {
    code: 'ICMS_C100xC170',
    executionOrder: 40,
    child: 'C170',
    parentField: 'C100.VL_ICMS',
    childField: 'C170.VL_ICMS',
    label: 'ICMS',
  },
  {
    code: 'ValorMerc_C100xC170',
    executionOrder: 50,
    child: 'C170',
    parentField: 'C100.VL_MERC',
    childField: 'C170.VL_ITEM',
    label: 'ValorMerc',
  },
  {
    code: 'BaseICMSST_C100xC170',
    executionOrder: 60,
    child: 'C170',
    parentField: 'C100.VL_BC_ICMS_ST',
    childField: 'C170.VL_BC_ICMS_ST',
    label: 'Base ICMS ST',
  },
  {
    code: 'DescC100xC170',
    executionOrder: 70,
    child: 'C170',
    parentField: 'C100.VL_DESC',
    childField: 'C170.VL_DESC',
    label: 'Desconto',
  },
  {
    code: 'ICMSSTC100xC170',
    executionOrder: 80,
    child: 'C170',
    parentField: 'C100.VL_ICMS_ST',
    childField: 'C170.VL_ICMS_ST',
    label: 'ICMS ST',
  },
  {
    code: 'IPI_C100xC170',
    executionOrder: 90,
    child: 'C170',
    parentField: 'C100.VL_IPI',
    childField: 'C170.VL_IPI',
    label: 'IPI',
  },
  {
    code: 'PIS_C100xC170',
    executionOrder: 100,
    child: 'C170',
    parentField: 'C100.VL_PIS',
    childField: 'C170.VL_PIS',
    label: 'PIS',
  },
  {
    code: 'COFINS_C100xC170',
    executionOrder: 110,
    child: 'C170',
    parentField: 'C100.VL_COFINS',
    childField: 'C170.VL_COFINS',
    label: 'COFINS',
  },
];

export const AGGREGATE_RECONCILIATION_SEED_RULES: AggregateReconciliationSeedRule[] =
  SPECS.map((spec) => {
    const fixed = getFixedAnalysis(spec.code);
    return {
      code: spec.code,
      name: fixed.description,
      description: fixed.description,
      groupName: fixed.groupName,
      executionOrder: spec.executionOrder,
      definition: {
        dslVersion: AGGREGATE_RECONCILIATION_DSL_VERSION,
        kind: SpedRuleKind.AGGREGATE_RECONCILIATION,
        root: 'C100',
        fixedAnalysisCode: spec.code,
        severity: SpedAnalysisSeverity.ERROR,
        child: spec.child,
        parentField: spec.parentField,
        childField: spec.childField,
        aggregate: 'SUM',
        tolerance: 0.01,
        precision: 2,
        missingChildrenBehavior: 'IGNORE',
        label: spec.label,
      },
      resultDefinition: {
        fields: fixed.fields.map((field) => ({ ...field })),
        issueFields: buildIssueFields(spec),
      },
    };
  });

function buildIssueFields(spec: RuleSpec): AggregateIssueFieldDefinition[] {
  return [
    { name: 'chave', source: 'NOTE.CHAVE' },
    { name: 'numDoc', source: 'C100.NUM_DOC' },
    { name: 'codPart', source: 'C100.COD_PART' },
    { name: `${spec.label}_C100`, source: 'AGGREGATE.PARENT_VALUE' },
    { name: `soma_${spec.label}_${spec.child}`, source: 'AGGREGATE.CHILD_SUM' },
    { name: 'diferenca', source: 'AGGREGATE.DIFFERENCE' },
  ];
}

function getFixedAnalysis(code: string): SpedAnalysisDefinition {
  const analysis = fixedAnalysesByCode.get(code);
  if (!analysis) {
    throw new Error('Analise fixa nao encontrada para seed SPED aggregate: ' + code);
  }

  return analysis;
}
