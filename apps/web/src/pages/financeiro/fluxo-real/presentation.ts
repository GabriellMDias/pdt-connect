import type {
  DailyFlow,
  FlowTotals,
  FluxoFilters,
  FluxoRealResponse,
  OpeningAccount,
  Payment,
  Receipt,
} from "./types";

const timeZone = "America/Sao_Paulo";
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone,
  dateStyle: "short",
  timeStyle: "short",
});
const number = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const weekday = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  weekday: "short",
});

export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
}

export function lastWeek() {
  const end = today();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 6);
  return { initialDate: start.toISOString().slice(0, 10), finalDate: end };
}

export function validationError({
  storeIds,
  initialDate,
  finalDate,
}: FluxoFilters) {
  if (!storeIds.length) return "Selecione pelo menos uma loja.";
  if (!initialDate || !finalDate)
    return "Informe a data inicial e a data final.";
  if (finalDate < initialDate)
    return "A data final deve ser igual ou posterior à inicial.";
  if (finalDate > today())
    return "O fluxo realizado só permite consultas até hoje.";
  if (Date.parse(finalDate) - Date.parse(initialDate) >= 93 * 86_400_000)
    return "Consulte no máximo 93 dias de cada vez.";
  return null;
}

export const queryTime = (instant: string) =>
  dateTime.format(new Date(instant));
export const dateBR = (iso: string) => iso.split("-").reverse().join("/");
export const weekdayBR = (iso: string) => weekday.format(new Date(iso));
export function storeLabel(report: FluxoRealResponse, id: number) {
  return (
    report.stores.find((store) => store.id === id)?.name ||
    "Loja " + String(id).padStart(2, "0")
  );
}
export const money = (cents: number | null) =>
  cents === null ? "—" : number.format(cents / 100);
export const brl = (cents: number | null) =>
  cents === null ? "Indisponível" : "R$ " + money(cents);
export const variation = (cents: number) =>
  (cents > 0 ? "+" : "") + money(cents);

export type BankOpening = Pick<OpeningAccount, "bank" | "balance"> & {
  count: number;
  available: number;
  pending: number;
};

export function openingByBank(accounts: OpeningAccount[]) {
  const banks = new Map<string, BankOpening>();
  for (const { bank, balance, finalized } of accounts) {
    let row = banks.get(bank);
    if (!row) {
      row = { bank, balance: null, count: 0, available: 0, pending: 0 };
      banks.set(bank, row);
    }
    row.count++;
    if (balance === null) continue;
    row.balance = (row.balance ?? 0) + balance;
    row.available++;
    if (!finalized) row.pending++;
  }
  return [...banks.values()].sort((a, b) =>
    a.bank.localeCompare(b.bank, "pt-BR"),
  );
}

// Matching rows retain the API's chronological order, regardless of the display sort.
export function summaryTotals(rows: DailyFlow[]): FlowTotals {
  const first = rows[0];
  const last = rows.at(-1);
  const continuous =
    first &&
    last &&
    Date.parse(last.date) - Date.parse(first.date) ===
      (rows.length - 1) * 86_400_000;
  const totals: FlowTotals = {
    initial: continuous ? first.initial : null,
    closing: continuous ? last.closing : null,
    receipts: 0,
    suppliers: 0,
    advances: 0,
    paid: 0,
    change: 0,
  };
  for (const row of rows) {
    totals.receipts += row.receipts;
    totals.suppliers += row.suppliers;
    totals.advances += row.advances;
    totals.paid += row.paid;
    totals.change += row.change;
  }
  return totals;
}

export const views = {
  summary: "Resumo Diário",
  payments: "Pagamentos",
  receipts: "Recebimentos",
};

export type View = keyof typeof views;
export type DetailView = Exclude<View, "summary">;
export type OpenDetails = (
  view: DetailView,
  date?: string,
  paymentType?: Payment["type"],
) => void;
export type Entry = Payment | Receipt;

export function treatment(row: Receipt) {
  const values = [
    row.viaCash && "Via caixa",
    row.offset && "Compensado",
    row.fees && "Com taxa",
  ].filter(Boolean);
  return values.join(" · ") || (row.review ? "—" : "Integral");
}

// The API combines review warnings and explanatory text in one description.
export function entryDescription(row: Entry) {
  return "source" in row && row.review ? "" : row.description;
}

export const paymentTypes = {
  advance: "Adiantamento",
  supplier: "Fornecedor",
};

export const summaryLinks: Partial<
  Record<SummaryKey, { view: DetailView; paymentType?: Payment["type"] }>
> = {
  receipts: { view: "receipts" },
  advances: { view: "payments", paymentType: "advance" },
  suppliers: { view: "payments", paymentType: "supplier" },
  paid: { view: "payments" },
};

function receiptAdjustments(row: Pick<Receipt, "viaCash" | "offset" | "fees">) {
  return row.viaCash + row.offset + row.fees;
}

export function entryTotals(entries: Entry[]) {
  const totals = {
    amount: 0,
    increase: 0,
    deductions: 0,
    net: 0,
    vrAmount: 0,
    viaCash: 0,
    offset: 0,
    fees: 0,
  };
  for (const row of entries) {
    totals.net += row.net;
    if ("type" in row) {
      totals.amount += row.amount;
      totals.increase += row.increase;
      totals.deductions += row.deductions;
    } else {
      totals.vrAmount += row.vrAmount;
      totals.viaCash += row.viaCash;
      totals.offset += row.offset;
      totals.fees += row.fees;
    }
  }
  return {
    ...totals,
    adjustments: receiptAdjustments(totals),
  };
}

export type EntryTotals = ReturnType<typeof entryTotals>;

export const summaryLabels = {
  initial: "Saldo inicial",
  receipts: "Recebimentos",
  suppliers: "Fornecedores",
  advances: "Adiantamentos",
  paid: "Total pago",
  change: "Saldo operacional",
  closing: "Saldo final",
};

export type SummaryKey = keyof typeof summaryLabels;
export const summaryKeys = Object.keys(summaryLabels) as SummaryKey[];

export type DetailAmount = keyof EntryTotals;

export const amountLabels: Record<DetailAmount, string> = {
  amount: "Valor",
  increase: "Acréscimos",
  deductions: "Deduções",
  net: "Saída",
  vrAmount: "Valor da baixa",
  adjustments: "Ajustes",
  viaCash: "Via caixa",
  offset: "Compensações",
  fees: "Taxas",
};

export const detailAmounts = {
  payments: ["amount", "increase", "deductions", "net"],
  receipts: ["vrAmount", "adjustments", "net"],
} satisfies Record<DetailView, DetailAmount[]>;

export function amountLabel(key: DetailAmount, view: DetailView) {
  if (key === "net" && view === "receipts") return "Valor recebido";
  return amountLabels[key];
}

export function entryAmount(row: Entry, key: DetailAmount): number {
  if (key === "net") return row.net;
  if (key === "adjustments")
    return "source" in row ? receiptAdjustments(row) : 0;
  if (
    key === "vrAmount" ||
    key === "viaCash" ||
    key === "offset" ||
    key === "fees"
  )
    return "source" in row ? row[key] : 0;
  return "type" in row ? row[key] : 0;
}
