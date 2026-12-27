import { strict as assert } from "node:assert";
import test from "node:test";
import {
  amountLabel,
  detailAmounts,
  entryAmount,
  entryTotals,
  summaryLinks,
  views,
  money,
  openingByBank,
  entryDescription,
  summaryTotals,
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

test("as três abas dão acesso direto ao resumo, aos pagamentos e aos recebimentos", () => {
  assert.deepEqual(Object.values(views), [
    "Resumo Diário",
    "Pagamentos",
    "Recebimentos",
  ]);
  assert.deepEqual(summaryLinks.receipts, { view: "receipts" });
  assert.deepEqual(summaryLinks.paid, { view: "payments" });
});

test("os atalhos do resumo distinguem parcelas e adiantamentos pelo tipo de pagamento", () => {
  assert.deepEqual(summaryLinks.suppliers, {
    view: "payments",
    paymentType: "supplier",
  });
  assert.deepEqual(summaryLinks.advances, {
    view: "payments",
    paymentType: "advance",
  });
  const advances = report.payments.filter(
    (row) => row.type === summaryLinks.advances?.paymentType,
  );
  const suppliers = report.payments.filter(
    (row) => row.type === summaryLinks.suppliers?.paymentType,
  );
  assert.equal(entryTotals(advances).net, report.totals.advances);
  assert.equal(entryTotals(suppliers).net, report.totals.suppliers);
  assert.equal(entryTotals(report.payments).net, report.totals.paid);
});

test("distingue a origem da baixa do tratamento aplicado ao recebimento", () => {
  assert.equal(report.receipts[0].source, "Caixa");
  assert.equal(treatment(report.receipts[0]), "Com taxa");
  assert.equal(report.receipts[1].source, "Devolução");
  assert.equal(treatment(report.receipts[1]), "Via caixa · Compensado");
});

test("soma o recebido líquido das linhas visíveis", () => {
  const all = entryTotals(report.receipts);
  assert.equal(all.net, report.totals.receipts);
  assert.equal(all.adjustments, 389);
  assert.equal(all.vrAmount - all.adjustments, all.net);
});

test("preserva a diferença entre ausência de saldo, zero e valores negativos", () => {
  assert.equal(money(null), "—");
  assert.equal(money(0), "0,00");
  assert.equal(money(-125001), "-1.250,01");
});

test("agrupa contas por banco sem converter posições ausentes em zero", () => {
  const sample = {
    storeId: 1,
    date,
    bank: "001 - Banco",
    balance: 300,
    finalized: true,
  };
  assert.deepEqual(
    openingByBank([
      { ...sample, id: "1" },
      { ...sample, id: "2", storeId: 2, balance: -300, finalized: false },
      { ...sample, id: "3", balance: null, date: null, finalized: false },
      {
        ...sample,
        id: "4",
        bank: "002 - Outro",
        balance: null,
        date: null,
        finalized: false,
      },
    ]),
    [
      { bank: sample.bank, balance: 0, count: 3, available: 2, pending: 1 },
      {
        bank: "002 - Outro",
        balance: null,
        count: 1,
        available: 0,
        pending: 0,
      },
    ],
  );
});

test("mostra a baixa, os ajustes e o valor recebido de cada lançamento", () => {
  const keys = detailAmounts.receipts;
  assert.deepEqual(
    keys.map((key) => amountLabel(key, "receipts")),
    ["Valor da baixa", "Ajustes", "Valor recebido"],
  );
  assert.deepEqual(
    report.receipts.map((row) => keys.map((key) => entryAmount(row, key))),
    [
      [1689, 89, 1600],
      [300, 300, 0],
    ],
  );
  const totals = entryTotals(report.receipts);
  assert.deepEqual(
    keys.map((key) => totals[key]),
    [1989, 389, 1600],
  );
  assert.equal(totals.net, report.totals.receipts);
});

test("omite os avisos de revisão e conserva a composição dos demais lançamentos", () => {
  const row = {
    ...report.receipts[0],
    review: true,
    description: "Confira os vínculos.",
  };
  assert.equal(entryDescription(row), "");
  assert.equal(treatment({ ...row, fees: 0 }), "—");
  assert.equal(
    entryDescription({ ...row, review: false, description: "Taxa de caixa" }),
    "Taxa de caixa",
  );
});

test("soma os dias filtrados e só apresenta abertura e fechamento de intervalos contínuos", () => {
  const first = {
    date: "2025-01-31",
    initial: 300,
    receipts: 150,
    suppliers: 30,
    advances: 20,
    paid: 50,
    change: 100,
    closing: 400,
  };
  const next = { ...first, date: "2025-02-01", initial: 400, closing: 500 };
  const expected = {
    initial: 300,
    receipts: 300,
    suppliers: 60,
    advances: 40,
    paid: 100,
    change: 200,
    closing: 500,
  };
  assert.deepEqual(summaryTotals([first, next]), expected);
  assert.deepEqual(summaryTotals([first, { ...next, date: "2025-02-02" }]), {
    ...expected,
    initial: null,
    closing: null,
  });
  assert.equal(summaryTotals([]).initial, null);
});
