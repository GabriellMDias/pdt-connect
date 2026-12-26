import { buildFluxoMensalDates } from "../fluxo-mensal/fluxo-mensal.transform";
import type {
  DailyFlow,
  FlowTotals,
  FluxoRealResponse,
  OpeningAccount,
} from "./fluxo-real.types";

type FlowInput = Omit<FluxoRealResponse, "daily" | "totals" | "warnings">;

function cents(value: number) {
  if (!Number.isSafeInteger(value))
    throw new Error("Valor monetário inválido.");
  return value;
}

function opening(
  accounts: OpeningAccount[],
  storeIds: number[],
  warnings: string[],
) {
  const available = accounts.filter((account) => account.balance !== null);
  if (!available.length) {
    warnings.push(
      "Sem saldo anterior disponível. Apenas os movimentos podem ser apurados.",
    );
    return null;
  }
  if (
    available.length < accounts.length ||
    storeIds.some((id) => !available.some((a) => a.storeId === id))
  ) {
    warnings.push(
      "Saldo parcial. Há contas ou lojas sem posição anterior ao período.",
    );
  }
  if (available.some((a) => !a.finalized)) {
    warnings.push(
      "Saldo provisório. Há conciliações não finalizadas na abertura.",
    );
  }
  return available.reduce((sum, a) => cents(sum + cents(a.balance!)), 0);
}

function close(
  initial: number | null,
  receipts: number,
  suppliers: number,
  advances: number,
): FlowTotals {
  const paid = cents(suppliers + advances);
  const change = cents(receipts - paid);
  return {
    initial,
    receipts,
    suppliers,
    advances,
    paid,
    change,
    closing: initial === null ? null : cents(initial + change),
  };
}

export function buildFlow(input: FlowInput, today: string): FluxoRealResponse {
  const { filters, accounts, payments, receipts } = input;
  const warnings: string[] = [];
  const initial = opening(accounts, filters.storeIds, warnings);
  if (receipts.some((r) => r.review)) {
    warnings.push(
      "Há baixas para conferir. Consulte os recebimentos antes de usar o saldo.",
    );
  }
  if (filters.finalDate === today)
    warnings.push("O dia de hoje ainda está em andamento.");

  const days = new Map<
    string,
    Pick<FlowTotals, "receipts" | "suppliers" | "advances">
  >(
    buildFluxoMensalDates(filters.initialDate, filters.finalDate).map(
      ({ iso }) => [iso, { receipts: 0, suppliers: 0, advances: 0 }] as const,
    ),
  );
  const bucket = (date: string, storeId: number) => {
    const day = days.get(date);
    if (!day || !filters.storeIds.includes(storeId))
      throw new Error("Movimento fora da seleção.");
    return day;
  };
  for (const receipt of receipts) {
    const day = bucket(receipt.date, receipt.storeId);
    day.receipts = cents(day.receipts + cents(receipt.net));
  }
  for (const payment of payments) {
    const day = bucket(payment.date, payment.storeId);
    const key = payment.type === "advance" ? "advances" : "suppliers";
    day[key] = cents(day[key] + cents(payment.net));
  }

  const daily: DailyFlow[] = [];
  let totals = close(initial, 0, 0, 0);
  for (const [date, day] of days) {
    daily.push({
      date,
      ...close(totals.closing, day.receipts, day.suppliers, day.advances),
    });
    totals = close(
      initial,
      cents(totals.receipts + day.receipts),
      cents(totals.suppliers + day.suppliers),
      cents(totals.advances + day.advances),
    );
  }
  return { ...input, daily, totals, warnings };
}
