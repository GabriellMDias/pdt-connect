import { strict as assert } from "node:assert";
import test from "node:test";
import {
  entryTotals,
  filterEntries,
  money,
  treatment,
  validationError,
} from "./presentation.ts";
import type { FluxoRealResponse, Payment } from "./types";

const date = "2025-01-03";
const payment: Payment = {
  id: "supplier-1",
  type: "supplier",
  date,
  storeId: 1,
  document: "A12",
  supplier: "Distribuidora Teste",
  method: "TED",
  amount: 10000,
  increase: 50,
  deductions: 4000,
  net: 6050,
  applied: 0,
  unused: 0,
  remaining: 0,
  description: "",
};

const report: FluxoRealResponse = {
  filters: { storeIds: [1], initialDate: "2025-01-01", finalDate: date },
  stores: [{ id: 1, name: "Loja A" }],
  queriedAt: "2025-01-03T16:00:00.000Z",
  accounts: [],
  daily: [],
  warnings: [],
  payments: [
    {
      ...payment,
      id: "advance-1",
      type: "advance",
      date: "2025-01-01",
      document: "B20",
      amount: 5000,
      increase: 0,
      deductions: 0,
      net: 5000,
      applied: 4000,
      unused: 100,
      remaining: 900,
    },
    payment,
  ],
  receipts: [
    {
      id: "cash-1",
      date,
      storeId: 1,
      document: "C42",
      source: "Caixa",
      method: "Cartão",
      vrAmount: 1689,
      viaCash: 0,
      offset: 0,
      fees: 89,
      net: 1600,
      description: "",
      review: false,
    },
    {
      id: "refund-2",
      date,
      storeId: 1,
      document: "D12",
      source: "Devolução",
      method: "Baixa",
      vrAmount: 300,
      viaCash: 100,
      offset: 200,
      fees: 0,
      net: 0,
      description: "",
      review: true,
    },
  ],
  totals: {
    initial: null,
    suppliers: 6050,
    advances: 5000,
    paid: 11050,
    receipts: 1600,
    change: -9450,
    closing: null,
  },
};

test("valida a loja e o período inclusivo de 93 dias", () => {
  const filters = { ...report.filters, finalDate: "2025-04-03" };
  assert.equal(validationError(filters), null);
  assert.match(
    validationError({ ...filters, finalDate: "2025-04-04" })!,
    /93 dias/,
  );
  assert.match(validationError({ ...filters, storeIds: [] })!, /loja/);
  assert.match(
    validationError({ ...filters, finalDate: "2024-12-31" })!,
    /data final/,
  );
  assert.match(
    validationError({ ...filters, finalDate: "9999-01-01" })!,
    /hoje/,
  );
});

test("separa a saída no dia do adiantamento e sua compensação sem alterar a parcela", () => {
  const all = entryTotals(filterEntries(report, "payments", "", ""));
  assert.equal(all.net, report.totals.paid);
  assert.equal(all.advances, 5000);
  assert.equal(all.suppliers, 6050);
  assert.deepEqual(filterEntries(report, "payments", date, "A12"), [payment]);
  const advances = entryTotals(
    filterEntries(report, "advances", "", "distribuidora"),
  );
  assert.equal(advances.net, 5000);
  assert.equal(advances.applied, 4000);
  assert.equal(advances.remaining, 900);
  assert.equal(advances.unused, 100);
  assert.equal(filterEntries(report, "advances", date, "").length, 0);
});

test("soma o recebido líquido das linhas visíveis e busca origens, formas e pendências", () => {
  const all = entryTotals(filterEntries(report, "receipts", date, ""));
  assert.equal(all.net, report.totals.receipts);
  assert.equal(all.discounted, 389);
  assert.equal(all.vrAmount - all.discounted, all.net);
  assert.equal(
    filterEntries(report, "receipts", "", "cartao")[0].document,
    "C42",
  );
  const [item] = filterEntries(report, "receipts", "", "  DEVOLUCAO ");
  assert.equal(item.id, "refund-2");
  assert.equal(
    treatment(report.receipts[1]),
    "Conferir · Via caixa · Compensado",
  );
  assert.equal(filterEntries(report, "receipts", "", "conferir").length, 1);
  assert.equal(filterEntries(report, "receipts", "", "inexistente").length, 0);
});

test("preserva a diferença entre ausência de saldo, zero e valores negativos", () => {
  assert.equal(money(null), "—");
  assert.equal(money(0), "0,00");
  assert.equal(money(-125001), "-1.250,01");
});
