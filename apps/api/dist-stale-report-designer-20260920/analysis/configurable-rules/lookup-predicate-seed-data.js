"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOOKUP_PREDICATE_SEED_RULES = void 0;
const analises_disponiveis_1 = require("../analisesSped/analises-disponiveis");
const sped_analysis_contract_1 = require("../contracts/sped-analysis.contract");
const lookup_predicate_dsl_1 = require("./lookup-predicate-dsl");
const fixedAnalysesByCode = new Map(analises_disponiveis_1.AnalisesDisponiveis.map((analysis) => [analysis.code, analysis]));
const ISSUE_FIELDS_TIPO_ITEM = [
    { name: 'chave', source: 'NOTE.CHAVE' },
    { name: 'numDoc', source: 'C100.NUM_DOC' },
    { name: 'codItem', source: 'C170.COD_ITEM' },
    { name: 'descrItem', source: '0200.DESCR_ITEM' },
    { name: 'cfop', source: 'C170.CFOP' },
    { name: 'tipoItem', source: '0200.TIPO_ITEM' },
    { name: 'erro', template: '' },
];
const SPECS = [
    {
        code: 'CFOP1556_TIPOITEM7',
        executionOrder: 120,
        missingLookupBehavior: 'FAIL',
        when: {
            all: [
                { field: 'C170.CFOP', operator: lookup_predicate_dsl_1.LookupPredicateOperator.EQ, value: '1556' },
                {
                    field: '0200.TIPO_ITEM',
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.NEQ,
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
                { field: 'C170.CFOP', operator: lookup_predicate_dsl_1.LookupPredicateOperator.EQ, value: '1551' },
                {
                    field: '0200.TIPO_ITEM',
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.NEQ,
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
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.IN,
                    values: ['1101', '1401', '2101', '2401'],
                },
                {
                    field: '0200.TIPO_ITEM',
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.NOT_IN,
                    values: ['01', '02'],
                },
            ],
        },
        message: 'CFOP {{C170.CFOP}} exige Tipo Item = 01 ou 02, mas encontrado {{0200.TIPO_ITEM}}',
    },
    {
        code: 'TIPOITEM7CFOP1407E1556',
        executionOrder: 150,
        missingLookupBehavior: 'USE_NULL',
        when: {
            all: [
                {
                    field: '0200.TIPO_ITEM',
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.EQ,
                    value: '07',
                },
                {
                    field: 'C170.CFOP',
                    operator: lookup_predicate_dsl_1.LookupPredicateOperator.NOT_IN,
                    values: ['1407', '1556'],
                },
            ],
        },
        message: 'Tipo Item = 07 exige CFOP 1.407 ou 1.556, mas encontrado {{C170.CFOP}}',
    },
];
exports.LOOKUP_PREDICATE_SEED_RULES = SPECS.map((spec) => {
    const fixed = getFixedAnalysis(spec.code);
    return {
        code: spec.code,
        name: fixed.description,
        description: fixed.description,
        groupName: fixed.groupName,
        executionOrder: spec.executionOrder,
        definition: {
            dslVersion: lookup_predicate_dsl_1.LOOKUP_PREDICATE_DSL_VERSION,
            kind: sped_analysis_contract_1.SpedRuleKind.LOOKUP_PREDICATE,
            root: 'C170',
            fixedAnalysisCode: spec.code,
            severity: sped_analysis_contract_1.SpedAnalysisSeverity.ERROR,
            missingLookupBehavior: spec.missingLookupBehavior,
            when: spec.when,
            message: spec.message,
        },
        resultDefinition: {
            fields: fixed.fields.map((field) => ({ ...field })),
            issueFields: ISSUE_FIELDS_TIPO_ITEM.map((field) => field.name === 'erro'
                ? { ...field, template: spec.message }
                : { ...field }),
        },
    };
});
function getFixedAnalysis(code) {
    const analysis = fixedAnalysesByCode.get(code);
    if (!analysis) {
        throw new Error('Analise fixa nao encontrada para seed SPED lookup: ' + code);
    }
    return analysis;
}
//# sourceMappingURL=lookup-predicate-seed-data.js.map