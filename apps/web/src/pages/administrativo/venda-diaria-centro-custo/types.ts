export type VendaDiariaCentroCustoRow = {
  data: string;
  idLoja: number;
  loja: string | null;
  idCentroCusto: number;
  centroCusto: string;
  totalVenda: number;
};

export type GetVendaDiariaCentroCustoParams = {
  initialDate: string;
  finalDate: string;
  storeIds?: Array<number | string>;
  costCenterIds?: Array<number | string>;
};
