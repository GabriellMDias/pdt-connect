"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REPORT_PROJECTION_SEED_RULES = void 0;
const analises_disponiveis_1 = require("../analisesSped/analises-disponiveis");
const sped_analysis_contract_1 = require("../contracts/sped-analysis.contract");
const report_projection_dsl_1 = require("./report-projection-dsl");
const fixedAnalysesByCode = new Map(analises_disponiveis_1.AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]));
exports.REPORT_PROJECTION_SEED_RULES = [
    buildTipoItemNaturezaRule(),
];
function buildTipoItemNaturezaRule() {
    const fixed = getFixedAnalysis('tipoItemxNat');
    return {
        code: fixed.code,
        name: fixed.description,
        description: fixed.description,
        groupName: fixed.groupName,
        executionOrder: 9000,
        definition: {
            dslVersion: report_projection_dsl_1.REPORT_PROJECTION_DSL_VERSION,
            kind: sped_analysis_contract_1.SpedRuleKind.REPORT_PROJECTION,
            root: 'C170',
            fixedAnalysisCode: fixed.code,
            severity: sped_analysis_contract_1.SpedAnalysisSeverity.INFO,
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
function getFixedAnalysis(code) {
    const analysis = fixedAnalysesByCode.get(code);
    if (!analysis) {
        throw new Error('Analise fixa nao encontrada para seed SPED report: ' + code);
    }
    return analysis;
}
//# sourceMappingURL=report-projection-seed-data.js.map