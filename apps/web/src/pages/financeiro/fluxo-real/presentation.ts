import type {
  FluxoFilters,
  FluxoRealResponse,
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

export const views = {
  summary: "Resumo diário",
  payments: "Pagamentos",
  advances: "Só adiantamentos",
  receipts: "Recebimentos",
};

export type View = keyof typeof views;
export type DetailView = Exclude<View, "summary">;
export type OpenDetails = (view: DetailView, date?: string) => void;
export type Entry = Payment | Receipt;

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function treatment(row: Receipt) {
  const values = [
    row.review && "Conferir",
    row.viaCash && "Via caixa",
    row.offset && "Compensado",
    row.fees && "Com taxa",
  ].filter(Boolean);
  return values.join(" · ") || "Integral";
}

export const paymentType = (row: Payment) =>
  row.type === "advance" ? "Adiantamento" : "Fornecedor";

export function filterEntries(
  report: FluxoRealResponse,
  view: View,
  day: string,
  search: string,
) {
  if (view === "summary") return [];
  const query = normalize(search.trim());
  const all: Entry[] = view === "receipts" ? report.receipts : report.payments;
  return all.filter((row) => {
    if (day && row.date !== day) return false;
    if (view === "advances" && !("type" in row && row.type === "advance"))
      return false;
    if (!query) return true;
    const label =
      "type" in row
        ? row.supplier + " " + paymentType(row)
        : row.source + " " + treatment(row);
    return normalize(
      [row.document, label, row.method, storeLabel(report, row.storeId)].join(
        " ",
      ),
    ).includes(query);
  });
}

export function entryTotals(entries: Entry[]) {
  const totals = {
    amount: 0,
    increase: 0,
    deductions: 0,
    net: 0,
    applied: 0,
    unused: 0,
    remaining: 0,
    suppliers: 0,
    advances: 0,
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
      if (row.type === "advance") {
        totals.advances += row.net;
        totals.applied += row.applied;
        totals.unused += row.unused;
        totals.remaining += row.remaining;
      } else totals.suppliers += row.net;
    } else {
      totals.vrAmount += row.vrAmount;
      totals.viaCash += row.viaCash;
      totals.offset += row.offset;
      totals.fees += row.fees;
    }
  }
  return {
    ...totals,
    discounted: totals.viaCash + totals.offset + totals.fees,
  };
}

export type EntryTotals = ReturnType<typeof entryTotals>;

export const summaryLabels = {
  initial: "Saldo inicial",
  receipts: "Recebimentos",
  suppliers: "Fornecedores",
  advances: "Adiantamentos",
  paid: "Total pago",
  change: "Variação",
  closing: "Saldo final",
};

export type SummaryKey = keyof typeof summaryLabels;
export const summaryKeys = Object.keys(summaryLabels) as SummaryKey[];

export type DetailAmount = Exclude<keyof EntryTotals, "suppliers" | "advances">;

export const amountLabels: Record<DetailAmount, string> = {
  amount: "Valor",
  increase: "Acréscimos",
  deductions: "Deduções",
  net: "Saída",
  applied: "Compensado",
  unused: "Inutilizado",
  remaining: "Restante",
  vrAmount: "Líquido VR",
  discounted: "Descontado",
  viaCash: "Via caixa",
  offset: "Compensações",
  fees: "Taxas",
};

export const detailAmounts: Record<DetailView, DetailAmount[]> = {
  payments: ["amount", "increase", "deductions", "net"],
  advances: ["amount", "applied", "unused", "remaining"],
  receipts: ["vrAmount", "discounted", "net"],
};

export function amountLabel(key: DetailAmount, view: DetailView) {
  if (key === "net" && view === "receipts") return "Entrada";
  if (key === "amount" && view === "advances") return "Valor adiantado";
  return amountLabels[key];
}

export function entryAmount(row: Entry, key: DetailAmount): number {
  if (key === "net") return row.net;
  if (key === "discounted")
    return "source" in row ? row.viaCash + row.offset + row.fees : 0;
  if (
    key === "vrAmount" ||
    key === "viaCash" ||
    key === "offset" ||
    key === "fees"
  )
    return "source" in row ? row[key] : 0;
  return "type" in row ? row[key] : 0;
}
