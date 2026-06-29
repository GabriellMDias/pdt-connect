import { Cfop1556TipoItem7 } from '../analisesSped/c170/cfop1556-tipoItem7';
import type { SpedAnalysisContext } from '../contracts/sped-analysis.contract';
import { LookupPredicateEvaluator } from './lookup-predicate-evaluator';
import { LOOKUP_PREDICATE_SEED_RULES } from './lookup-predicate-seed-data';

describe('LookupPredicateEvaluator', () => {
  const evaluator = new LookupPredicateEvaluator();

  it('seed contains the Tipo Item rules that depend on registro 0200', () => {
    expect(LOOKUP_PREDICATE_SEED_RULES.map((rule) => rule.code)).toEqual([
      'CFOP1556_TIPOITEM7',
      'CFOP1551_TIPOITEM8',
      'CfopMPTipoItem0102',
      'TIPOITEM7CFOP1407E1556',
    ]);
  });

  it('matches the fixed CFOP 1556 x Tipo Item 07 output shape', () => {
    const rule = getSeedRule('CFOP1556_TIPOITEM7');
    const context = buildContext({
      cfop: '1556',
      tipoItem: '08',
      include0200: true,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
    );
    const fixed = Cfop1556TipoItem7.execute(
      context.notas as any,
      context.itens0200 as any,
    );

    expect(configurable.errors).toEqual(fixed);
  });

  it('preserves fixed behavior when CFOP target item has no registro 0200', () => {
    const rule = getSeedRule('CFOP1556_TIPOITEM7');
    const context = buildContext({
      cfop: '1556',
      include0200: false,
    });

    expect(() =>
      evaluator.evaluate(rule.definition, rule.resultDefinition, context),
    ).toThrow('Registro 0200 nao encontrado');
    expect(() =>
      Cfop1556TipoItem7.execute(context.notas as any, context.itens0200 as any),
    ).toThrow();
  });

  it('ignores missing 0200 for Tipo Item 07 x CFOP because the fixed rule uses optional lookup', () => {
    const rule = getSeedRule('TIPOITEM7CFOP1407E1556');
    const context = buildContext({
      cfop: '1102',
      include0200: false,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
    );

    expect(configurable.errors).toEqual([]);
  });

  it('applies active simple exceptions using fields from registro 0200', () => {
    const rule = getSeedRule('CFOP1556_TIPOITEM7');
    const context = buildContext({
      cfop: '1556',
      tipoItem: '08',
      include0200: true,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
      {
        exceptions: [
          {
            id: 77,
            name: 'Tipo Item homologado',
            active: true,
            order: 0,
            condition: {
              field: '0200.TIPO_ITEM',
              operator: 'EQ',
              value: '08',
            },
          },
        ],
      },
    );

    expect(configurable.errors).toEqual([]);
    expect(configurable.summary.issuesBeforeExceptions).toBe(1);
    expect(configurable.summary.exceptionsApplied).toBe(1);
    expect(configurable.summary.exceptionHits).toEqual({ '77': 1 });
  });

  it('allows IS_EMPTY exceptions when the lookup record is absent and the rule uses USE_NULL', () => {
    const rule = getSeedRule('CFOP1556_TIPOITEM7');
    const context = buildContext({
      cfop: '1556',
      include0200: false,
    });

    const configurable = evaluator.evaluate(
      {
        ...rule.definition,
        missingLookupBehavior: 'USE_NULL',
        when: {
          all: [{ field: 'C170.CFOP', operator: 'EQ', value: '1556' }],
        },
      },
      rule.resultDefinition,
      context,
      {
        exceptions: [
          {
            id: 78,
            name: 'Item sem 0200 tratado',
            active: true,
            order: 0,
            condition: {
              field: '0200.TIPO_ITEM',
              operator: 'IS_EMPTY',
            },
          },
        ],
      },
    );

    expect(configurable.errors).toEqual([]);
    expect(configurable.summary.issuesBeforeExceptions).toBe(1);
    expect(configurable.summary.exceptionsApplied).toBe(1);
  });
});

function getSeedRule(code: string) {
  const rule = LOOKUP_PREDICATE_SEED_RULES.find((item) => item.code === code);
  if (!rule) {
    throw new Error('Seed rule not found: ' + code);
  }

  return rule;
}

function buildContext(args: {
  cfop: string;
  tipoItem?: string;
  include0200: boolean;
}): SpedAnalysisContext {
  const item = {
    COD_ITEM: 'ITEM-1',
    COD_NAT: 'NAT-1',
    CFOP: args.cfop,
    CST_ICMS: '000',
    VL_ICMS: 0,
  } as any;

  return {
    notas: new Map([
      [
        'CHAVE-1',
        {
          c100: {
            NUM_DOC: '123',
          } as any,
          itens: [item],
          resumosC190: [],
        },
      ],
    ]),
    itens0200: args.include0200
      ? new Map([
          [
            'ITEM-1',
            {
              COD_ITEM: 'ITEM-1',
              DESCR_ITEM: 'Produto teste',
              TIPO_ITEM: args.tipoItem ?? '07',
            } as any,
          ],
        ])
      : new Map(),
    registros0400: new Map(),
  };
}
