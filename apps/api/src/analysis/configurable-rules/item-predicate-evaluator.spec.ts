import { Cfop1406CSTx60 } from '../analisesSped/c170/cfop1406-CSTx60';
import { CfopBonifComCredICMSCST0220 } from '../analisesSped/c170/cfopBonif-comCredIcms-CST0220';
import type { SpedAnalysisContext } from '../contracts/sped-analysis.contract';
import { ItemPredicateEvaluator } from './item-predicate-evaluator';
import { ITEM_PREDICATE_SEED_RULES } from './item-predicate-seed-data';
import { validateItemPredicateRule } from './item-predicate-dsl';

describe('ItemPredicateEvaluator', () => {
  const evaluator = new ItemPredicateEvaluator();

  it('seed contains only the 11 C170 ITEM_PREDICATE rules allowed for shadow mode', () => {
    expect(ITEM_PREDICATE_SEED_RULES.map((rule) => rule.code)).toEqual([
      'CFOP1406_CSTx60',
      'CFOP1407_CSTx60',
      'CFOP1551_comCredICMS',
      'CFOP1551_CSTx90',
      'CFOP1556_comCredICMS',
      'CFOP1556_CSTx90',
      'CFOPBonif_comCredICMSCST0220',
      'CFOPBonif_semCredICMSCST9060',
      'CFOPMPRev_CSTx02090',
      'CFOPMPSubTrib_CSTx60',
      'CFOPRevSubTrib_CSTx60',
    ]);
  });

  it('rejects fields and operators outside the limited DSL', () => {
    const rule = getSeedRule('CFOP1406_CSTx60');

    expect(() =>
      validateItemPredicateRule(
        {
          ...rule.definition,
          when: {
            all: [
              {
                field: '0200.TIPO_ITEM',
                operator: 'EQ',
                value: '00',
              },
            ],
          },
        },
        rule.resultDefinition,
      ),
    ).toThrow('whitelist');

    expect(() =>
      validateItemPredicateRule(
        {
          ...rule.definition,
          when: {
            all: [
              {
                field: 'C170.CST_ICMS',
                operator: 'ENDS_WITH',
                value: '60',
              },
            ],
          },
        },
        rule.resultDefinition,
      ),
    ).toThrow('operator');

    expect(() =>
      validateItemPredicateRule(
        {
          ...rule.definition,
          when: {
            all: [
              {
                field: 'C170.CST_ICMS',
                operator: 'GT',
                value: 0,
              },
            ],
          },
        },
        rule.resultDefinition,
      ),
    ).toThrow('não é compatível');
  });

  it('matches the fixed CFOP 1406 x CST 060 output shape', () => {
    const rule = getSeedRule('CFOP1406_CSTx60');
    const context = buildContext({
      CFOP: '1406',
      CST_ICMS: '000',
      VL_ICMS: 0,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
    );
    const fixed = Cfop1406CSTx60.execute(context.notas as any, context.itens0200 as any);

    expect(configurable.errors).toEqual(fixed);
  });

  it('preserves the fixed bonificacao cstIcms issue key for shadow comparison', () => {
    const rule = getSeedRule('CFOPBonif_comCredICMSCST0220');
    const context = buildContext({
      CFOP: '1910',
      CST_ICMS: '060',
      VL_ICMS: 12.34,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
    );
    const fixed = CfopBonifComCredICMSCST0220.execute(
      context.notas as any,
      context.itens0200 as any,
    );

    expect(configurable.errors).toEqual(fixed);
    expect(configurable.errors[0]).toHaveProperty('cstIcms', '060');
  });

  it('applies active simple exceptions before returning configurable issues', () => {
    const rule = getSeedRule('CFOP1406_CSTx60');
    const context = buildContext({
      COD_ITEM: 'ITEM-EXC',
      CFOP: '1406',
      CST_ICMS: '000',
      VL_ICMS: 0,
    });

    const configurable = evaluator.evaluate(
      rule.definition,
      rule.resultDefinition,
      context,
      {
        exceptions: [
          {
            id: 99,
            name: 'Item homologado',
            active: true,
            order: 0,
            condition: {
              field: 'C170.COD_ITEM',
              operator: 'EQ',
              value: 'ITEM-EXC',
            },
          },
        ],
      },
    );

    expect(configurable.errors).toEqual([]);
    expect(configurable.summary.issuesBeforeExceptions).toBe(1);
    expect(configurable.summary.exceptionsApplied).toBe(1);
    expect(configurable.summary.exceptionHits).toEqual({ '99': 1 });
  });
});

function getSeedRule(code: string) {
  const rule = ITEM_PREDICATE_SEED_RULES.find((item) => item.code === code);
  if (!rule) {
    throw new Error('Seed rule not found: ' + code);
  }

  return rule;
}

function buildContext(itemOverrides: Record<string, unknown>): SpedAnalysisContext {
  const item = {
    COD_ITEM: 'ITEM-1',
    CFOP: '1406',
    CST_ICMS: '000',
    VL_ICMS: 0,
    ...itemOverrides,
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
    itens0200: new Map([
      [
        'ITEM-1',
        {
          COD_ITEM: 'ITEM-1',
          DESCR_ITEM: 'Produto teste',
        } as any,
      ],
    ]),
    registros0400: new Map(),
  };
}
