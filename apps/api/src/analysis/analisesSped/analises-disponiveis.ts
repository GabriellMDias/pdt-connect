import { BaseICMSC100xC170 } from './c100/c100xc170-baseIcms';
import { ICMSC100xC170 } from './c100/c100xc170-icms';
import { ValorMercC100xC170 } from './c100/c100xc170-valorMerc';
import { BaseICMSSTC100xC170 } from './c100/c100xc170-baseIcmsSt';
import { DescC100xC170 } from './c100/c100xc170-desc';
import { ICMSSTC100xC170 } from './c100/c100xc170-icmsSt';
import { IPIC100xC170 } from './c100/c100xc170-ipi';
import { PisC100xC170 } from './c100/c100xc170-pis';
import { CofinsC100xC170 } from './c100/c100xc170-cofins';
import { ICMSC100xC190 } from './c100/c100xc190-icms';
import { ValorDocC100xC190 } from './c100/c100xc190-valorDoc';
import { Cfop1556TipoItem7 } from './c170/cfop1556-tipoItem7';
import { Cfop1556ComCredICMS } from './c170/cfop1556-comCredIcms';
import { Cfop1556CSTx90 } from './c170/cfop1556-CSTx90';
import { Cfop1551TipoItem8 } from './c170/cfop1551-tipoItem8';
import { Cfop1551ComCredICMS } from './c170/cfop1551-comCredIcms';
import { Cfop1551CSTx90 } from './c170/cfop1551-CSTx90';
import { Cfop1406CSTx60 } from './c170/cfop1406-CSTx60';
import { Cfop1407CSTx60 } from './c170/cfop1407-CSTx60';
import { CfopMPTipoItem0102 } from './c170/cfopMP-tipoItem0102';
import { CfopMPRevCSTx02090 } from './c170/cfopMPRev-CSTx02090';
import { CfopRevSubTribCSTx60 } from './c170/cfopRevSubTrib-CSTx60';
import { CfopMPSubTribCSTx60 } from './c170/cfopMPSubTrib-CSTx60';
import { CfopBonifComCredICMSCST0220 } from './c170/cfopBonif-comCredIcms-CST0220';
import { CfopBonifSemCredICMSCST9060 } from './c170/cfopBonif-semCredIcms-CST9060';
import { TipoItemxNat } from './reports/tipoItemxNat';
import { TipoItem7Cfop1407e1556 } from './c170/tipoItem7xcfop1407&1556';
import {
  defineFixedSpedAnalysis,
  SpedAnalysisSeverity,
  SpedRuleKind,
  type FixedSpedAnalysisImplementation,
  type SpedAnalysisDefinition,
} from '../contracts/sped-analysis.contract';

const aggregateRule = (analysis: FixedSpedAnalysisImplementation) =>
  defineFixedSpedAnalysis(analysis, {
    kind: SpedRuleKind.AGGREGATE_RECONCILIATION,
  });

const itemRule = (analysis: FixedSpedAnalysisImplementation) =>
  defineFixedSpedAnalysis(analysis, {
    kind: SpedRuleKind.ITEM_PREDICATE,
  });

const lookupRule = (analysis: FixedSpedAnalysisImplementation) =>
  defineFixedSpedAnalysis(analysis, {
    kind: SpedRuleKind.LOOKUP_PREDICATE,
  });

const reportRule = (analysis: FixedSpedAnalysisImplementation) =>
  defineFixedSpedAnalysis(analysis, {
    kind: SpedRuleKind.REPORT_PROJECTION,
    severity: SpedAnalysisSeverity.INFO,
  });

export const AnalisesDisponiveis: readonly SpedAnalysisDefinition[] = [
  aggregateRule(ValorDocC100xC190),
  aggregateRule(ICMSC100xC190),
  aggregateRule(BaseICMSC100xC170),
  aggregateRule(ICMSC100xC170),
  aggregateRule(ValorMercC100xC170),
  aggregateRule(BaseICMSSTC100xC170),
  aggregateRule(DescC100xC170),
  aggregateRule(ICMSSTC100xC170),
  aggregateRule(IPIC100xC170),
  aggregateRule(PisC100xC170),
  aggregateRule(CofinsC100xC170),
  lookupRule(Cfop1556TipoItem7),
  itemRule(Cfop1556ComCredICMS),
  itemRule(Cfop1556CSTx90),
  lookupRule(Cfop1551TipoItem8),
  itemRule(Cfop1551ComCredICMS),
  itemRule(Cfop1551CSTx90),
  itemRule(Cfop1406CSTx60),
  itemRule(Cfop1407CSTx60),
  lookupRule(CfopMPTipoItem0102),
  itemRule(CfopMPRevCSTx02090),
  itemRule(CfopRevSubTribCSTx60),
  itemRule(CfopMPSubTribCSTx60),
  itemRule(CfopBonifComCredICMSCST0220),
  itemRule(CfopBonifSemCredICMSCST9060),
  reportRule(TipoItemxNat),
  lookupRule(TipoItem7Cfop1407e1556),
];
