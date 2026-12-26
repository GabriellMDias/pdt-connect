/** Valores monetários em centavos inteiros. Datas civis em YYYY-MM-DD. */
export type FluxoFilters = {
  storeIds: number[];
  initialDate: string;
  finalDate: string;
};

export type OpeningAccount = {
  id: string;
  storeId: number;
  bank: string;
  date: string | null;
  finalized: boolean;
  balance: number | null;
};

export type Payment = {
  id: string;
  type: 'supplier' | 'advance';
  date: string;
  storeId: number;
  document: string;
  supplier: string;
  method: string;
  amount: number;
  increase: number;
  deductions: number;
  net: number;
  applied: number;
  unused: number;
  remaining: number;
  description: string;
};

export type Receipt = {
  id: string;
  date: string;
  storeId: number;
  document: string;
  source: string;
  method: string;
  vrAmount: number;
  viaCash: number;
  offset: number;
  fees: number;
  net: number;
  description: string;
  review: boolean;
};

export type FlowTotals = {
  initial: number | null;
  receipts: number;
  suppliers: number;
  advances: number;
  paid: number;
  change: number;
  closing: number | null;
};

export type DailyFlow = FlowTotals & { date: string };

export type FluxoRealResponse = {
  filters: FluxoFilters;
  stores: { id: number; name: string }[];
  queriedAt: string;
  accounts: OpeningAccount[];
  payments: Payment[];
  receipts: Receipt[];
  daily: DailyFlow[];
  totals: FlowTotals;
  warnings: string[];
};
