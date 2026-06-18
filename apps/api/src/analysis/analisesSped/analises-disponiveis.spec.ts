import {
  SpedAnalysisSeverity,
  SpedRuleKind,
  SpedRuleSource,
} from '../contracts/sped-analysis.contract';
import { ValorDocC100xC190 } from './c100/c100xc190-valorDoc';
import { AnalisesDisponiveis } from './analises-disponiveis';

describe('AnalisesDisponiveis contract', () => {
  it('preserves the fixed analysis catalog order and identity', () => {
    expect(AnalisesDisponiveis.map((analysis) => analysis.code)).toEqual([
      'BaseICMSC100xC190',
      'ICMS_C100xC190',
      'BaseICMS_C100xC170',
      'ICMS_C100xC170',
      'ValorMerc_C100xC170',
      'BaseICMSST_C100xC170',
      'DescC100xC170',
      'ICMSSTC100xC170',
      'IPI_C100xC170',
      'PIS_C100xC170',
      'COFINS_C100xC170',
      'CFOP1556_TIPOITEM7',
      'CFOP1556_comCredICMS',
      'CFOP1556_CSTx90',
      'CFOP1551_TIPOITEM8',
      'CFOP1551_comCredICMS',
      'CFOP1551_CSTx90',
      'CFOP1406_CSTx60',
      'CFOP1407_CSTx60',
      'CfopMPTipoItem0102',
      'CFOPMPRev_CSTx02090',
      'CFOPRevSubTrib_CSTx60',
      'CFOPMPSubTrib_CSTx60',
      'CFOPBonif_comCredICMSCST0220',
      'CFOPBonif_semCredICMSCST9060',
      'tipoItemxNat',
      'TIPOITEM7CFOP1407E1556',
    ]);
  });

  it('adapts every current analysis to the explicit fixed-code contract', () => {
    expect(AnalisesDisponiveis).toHaveLength(27);
    expect(
      AnalisesDisponiveis.every(
        (analysis) => analysis.source === SpedRuleSource.FIXED_CODE,
      ),
    ).toBe(true);
    expect(
      AnalisesDisponiveis.filter(
        (analysis) => analysis.kind === SpedRuleKind.AGGREGATE_RECONCILIATION,
      ),
    ).toHaveLength(11);
    expect(
      AnalisesDisponiveis.filter(
        (analysis) => analysis.kind === SpedRuleKind.ITEM_PREDICATE,
      ),
    ).toHaveLength(11);
    expect(
      AnalisesDisponiveis.filter(
        (analysis) => analysis.kind === SpedRuleKind.LOOKUP_PREDICATE,
      ),
    ).toHaveLength(4);
    expect(
      AnalisesDisponiveis.filter(
        (analysis) => analysis.kind === SpedRuleKind.REPORT_PROJECTION,
      ),
    ).toHaveLength(1);
    expect(
      AnalisesDisponiveis.filter(
        (analysis) => analysis.severity === SpedAnalysisSeverity.INFO,
      ),
    ).toHaveLength(1);
  });

  it('keeps the original execute implementation unchanged', () => {
    expect(AnalisesDisponiveis[0].execute).toBe(ValorDocC100xC190.execute);
  });
});
