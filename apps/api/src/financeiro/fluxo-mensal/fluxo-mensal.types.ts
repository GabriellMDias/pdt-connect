export const FLUXO_MENSAL_DESCRIPTIONS = {
  initialBalance: "SALDO INICIAL",
  finalBalance: "( = ) SALDO FINAL",
  activeOverdueReceipts: "( + ) RECEBIMENTOS VENCIDOS ATIVOS",
  cashReceipt: "( + ) RECEBIMENTO CAIXA",
  installmentSaleReceipt: "( + ) RECEBIMENTO VENDA PRAZO",
  returnReceipt: "( + ) RECEBIMENTO DEVOLUCAO",
  revolvingCreditReceipt: "( + ) RECEBIMENTO CREDITO ROTATIVO",
  allowanceReceipt: "( + ) RECEBIMENTO VERBA",
  agreementReceipt: "( + ) RECEBIMENTO CONVENIO",
  cashSale: "( + ) VENDA A VISTA",
  supplierPayment: "( - ) PAGAMENTO FORNECEDOR",
} as const;

export type FluxoMensalWeekday =
  | "DOM"
  | "SEG"
  | "TER"
  | "QUA"
  | "QUI"
  | "SEX"
  | "SAB";

export type FluxoMensalDate = {
  iso: string;
  label: string;
  weekday: FluxoMensalWeekday;
};

export type FluxoMensalInitialBalanceAccount = {
  description: string;
  sequence: number;
  value: number;
};

export type FluxoMensalDetailRow = {
  description: string;
  sequence: number;
  isGroup: boolean;
  values: Record<string, number>;
};

export type FluxoMensalDailySummary = {
  date: string;
  label: string;
  credit: number;
  forecastCredit: number;
  debit: number;
  operationalBalance: number;
  accumulatedBalance: number;
};

export type FluxoMensalResponse = {
  filters: {
    storeIds: number[];
    /** Compatibilidade com consumidores antigos de loja unica. */
    storeId: number;
    initialDate: string;
    finalDate: string;
  };
  dates: FluxoMensalDate[];
  initialBalance: {
    total: number;
    accounts: FluxoMensalInitialBalanceAccount[];
  };
  detailRows: FluxoMensalDetailRow[];
  summary: {
    previousBalance: number;
    previousBalanceReal: number;
    daily: FluxoMensalDailySummary[];
    totals: {
      credit: number;
      forecastCredit: number;
      debit: number;
      operationalBalance: number;
      accumulatedBalance: number;
    };
  };
};

export type FluxoMensalRawRow = {
  description: string;
  sequence: number;
  date: string | Date;
  value: number | string | null;
};

export type FluxoMensalForecastRawRow = {
  description: string;
  sequence: number;
  weekday: number;
  value: number | string | null;
};

export type FluxoMensalInitialBalanceRawRow = {
  description: string;
  sequence: number;
  value: number | string | null;
};
