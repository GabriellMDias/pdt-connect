"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGGREGATE_RECONCILIATION_SEED_RULES = void 0;
const analises_disponiveis_1 = require("../analisesSped/analises-disponiveis");
const sped_analysis_contract_1 = require("../contracts/sped-analysis.contract");
const aggregate_reconciliation_dsl_1 = require("./aggregate-reconciliation-dsl");
const fixedAnalysesByCode = new Map(analises_disponiveis_1.AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]));
const SPECS = [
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
exports.AGGREGATE_RECONCILIATION_SEED_RULES = SPECS.map((spec) => {
    const fixed = getFixedAnalysis(spec.code);
    return {
        code: spec.code,
        name: fixed.description,
        description: fixed.description,
        groupName: fixed.groupName,
        executionOrder: spec.executionOrder,
        definition: {
            dslVersion: aggregate_reconciliation_dsl_1.AGGREGATE_RECONCILIATION_DSL_VERSION,
            kind: sped_analysis_contract_1.SpedRuleKind.AGGREGATE_RECONCILIATION,
            root: 'C100',
            fixedAnalysisCode: spec.code,
            severity: sped_analysis_contract_1.SpedAnalysisSeverity.ERROR,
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
function buildIssueFields(spec) {
    return [
        { name: 'chave', source: 'NOTE.CHAVE' },
        { name: 'numDoc', source: 'C100.NUM_DOC' },
        { name: 'codPart', source: 'C100.COD_PART' },
        { name: `${spec.label}_C100`, source: 'AGGREGATE.PARENT_VALUE' },
        { name: `soma_${spec.label}_${spec.child}`, source: 'AGGREGATE.CHILD_SUM' },
        { name: 'diferenca', source: 'AGGREGATE.DIFFERENCE' },
    ];
}
function getFixedAnalysis(code) {
    const analysis = fixedAnalysesByCode.get(code);
    if (!analysis) {
        throw new Error('Analise fixa nao encontrada para seed SPED aggregate: ' + code);
    }
    return analysis;
}
//# sourceMappingURL=aggregate-reconciliation-seed-data.js.map