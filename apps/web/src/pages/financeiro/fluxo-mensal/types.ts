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
    /** Mantido pelo backend para compatibilidade com consultas antigas. */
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

export type GetFluxoMensalParams = {
  storeIds: Array<number | string>;
  initialDate: string;
  finalDate: string;
};
