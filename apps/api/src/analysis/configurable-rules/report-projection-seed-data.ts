import { AnalisesDisponiveis } from '../analisesSped/analises-disponiveis';
import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  type SpedAnalysisDefinition,
} from '../contracts/sped-analysis.contract';
import {
  REPORT_PROJECTION_DSL_VERSION,
  type ReportProjectionResultDefinition,
  type ReportProjectionRuleDefinition,
} from './report-projection-dsl';

export type ReportProjectionSeedRule = {
  code: string;
  name: string;
  description: string;
  groupName: string;
  executionOrder: number;
  definition: ReportProjectionRuleDefinition;
  resultDefinition: ReportProjectionResultDefinition;
};

const fixedAnalysesByCode = new Map(
  AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]),
);

export const REPORT_PROJECTION_SEED_RULES: ReportProjectionSeedRule[] = [
  buildTipoItemNaturezaRule(),
];

function buildTipoItemNaturezaRule(): ReportProjectionSeedRule {
  const fixed = getFixedAnalysis('tipoItemxNat');

  return {
    code: fixed.code,
    name: fixed.description,
    description: fixed.description,
    groupName: fixed.groupName,
    executionOrder: 9000,
    definition: {
      dslVersion: REPORT_PROJECTION_DSL_VERSION,
      kind: SpedRuleKind.REPORT_PROJECTION,
      root: 'C170',
      fixedAnalysisCode: fixed.code,
      severity: SpedAnalysisSeverity.INFO,
    },
    resultDefinition: {
      fields: fixed.fields.map((field) => ({ ...field })),
      rowFields: [
        { name: 'chave', source: 'NOTE.CHAVE' },
        { name: 'numDoc', source: 'C100.NUM_DOC' },
        { name: 'codItem', source: 'C170.COD_ITEM' },
        {
          name: 'descrItem',
          source: '0200.DESCR_ITEM',
          fallback: 'Descrição não encontrada',
        },
        {
          name: 'tipoItem',
          source: '0200.TIPO_ITEM',
          fallback: 'Tipo Item não encontrado',
        },
        {
          name: 'nat',
          source: '0400.DESCR_NAT',
          fallback: 'Natureza não encontrada',
        },
      ],
    },
  };
}

function getFixedAnalysis(code: string): SpedAnalysisDefinition {
  const analysis = fixedAnalysesByCode.get(code);
  if (!analysis) {
    throw new Error('Analise fixa nao encontrada para seed SPED report: ' + code);
  }

  return analysis;
}
