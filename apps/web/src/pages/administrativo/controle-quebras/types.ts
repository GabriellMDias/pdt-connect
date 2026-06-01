import type {
  CurvaAbcClassificacao,
  CurvaAbcMercadologicoPair,
} from "../curva-abc/types";

export type ControleQuebrasRow = {
  mercadologico1: number;
  mercadologico1Descricao: string;
  mercadologico2: number;
  mercadologico2Descricao: string;
  produto: number;
  descricao: string;
  curva_abc_volume_mercadologico1: CurvaAbcClassificacao;
  curva_abc_valor_mercadologico1: CurvaAbcClassificacao;
  curva_abc_volume_mercadologico2: CurvaAbcClassificacao;
  curva_abc_valor_mercadologico2: CurvaAbcClassificacao;
  volumeQuebra: number;
  valorQuebra: number;
  percentualVolume: number;
  percentualValor: number;
  faturamento: number;
  percentualQuebraFaturamento: number;
};

export type GetControleQuebrasParams = {
  initialDate: string;
  finalDate: string;
  storeIds?: Array<number | string>;
  mercadologicoPair?: CurvaAbcMercadologicoPair[];
};
