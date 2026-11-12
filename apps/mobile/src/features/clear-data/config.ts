import type { ClearDataRoutineDefinition } from '@/src/features/clear-data/types';

export const clearDataRoutineDefinitions: readonly ClearDataRoutineDefinition[] = [
  {
    key: 'rupture',
    label: 'Ruptura',
    groupLabel: 'Administrativo',
    description: 'Remove o histórico local de coletas de ruptura da loja atual.',
  },
  {
    key: 'balanco',
    label: 'Balanço',
    groupLabel: 'Estoque',
    description: 'Remove os itens coletados localmente nos balanços da loja atual.',
  },
  {
    key: 'consumo',
    label: 'Consumo',
    groupLabel: 'Estoque',
    description: 'Remove o histórico local de lançamentos de consumo da loja atual.',
  },
  {
    key: 'quebra',
    label: 'Quebra',
    groupLabel: 'Estoque',
    description: 'Remove o histórico local de lançamentos de quebra da loja atual.',
  },
  {
    key: 'perda',
    label: 'Perda',
    groupLabel: 'Estoque',
    description: 'Remove o histórico local de lançamentos de perda da loja atual.',
  },
  {
    key: 'producao',
    label: 'Produção',
    groupLabel: 'Estoque',
    description: 'Remove o histórico local de lançamentos de produção da loja atual.',
  },
  {
    key: 'troca',
    label: 'Troca',
    groupLabel: 'Estoque',
    description: 'Remove o histórico local de lançamentos de troca da loja atual.',
  },
];
