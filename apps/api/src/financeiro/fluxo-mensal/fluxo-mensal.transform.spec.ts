import {
  buildFluxoMensalDates,
  buildFluxoMensalResponse,
  mapCashSaleForecastToDates,
  sumInitialBalance,
} from "./fluxo-mensal.transform";
import { FLUXO_MENSAL_DESCRIPTIONS } from "./fluxo-mensal.types";

describe("fluxo mensal transform", () => {
  it("monta datas com ISO, label brasileiro e dia da semana", () => {
    expect(buildFluxoMensalDates("2026-02-04", "2026-02-08")).toEqual([
      { iso: "2026-02-04", label: "04/02/2026 - QUA", weekday: "QUA" },
      { iso: "2026-02-05", label: "05/02/2026 - QUI", weekday: "QUI" },
      { iso: "2026-02-06", label: "06/02/2026 - SEX", weekday: "SEX" },
      { iso: "2026-02-07", label: "07/02/2026 - SAB", weekday: "SAB" },
      { iso: "2026-02-08", label: "08/02/2026 - DOM", weekday: "DOM" },
    ]);
  });

  it("mapeia a media de venda a vista por dia da semana para cada data", () => {
    const dates = buildFluxoMensalDates("2026-02-04", "2026-02-09");

    const rows = mapCashSaleForecastToDates(
      [
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 3,
          value: 120.5,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 7,
          value: 90,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 1,
          value: 77,
        },
        {
          description: "001 - DINHEIRO",
          sequence: 28,
          weekday: 3,
          value: 80,
        },
      ],
      dates,
    );

    expect(
      rows.find(
        (row) =>
          row.description === FLUXO_MENSAL_DESCRIPTIONS.cashSale &&
          row.date === "2026-02-04",
      )?.value,
    ).toBe(120.5);
    expect(
      rows.find(
        (row) =>
          row.description === FLUXO_MENSAL_DESCRIPTIONS.cashSale &&
          row.date === "2026-02-08",
      )?.value,
    ).toBe(90);
    expect(
      rows.find(
        (row) =>
          row.description === FLUXO_MENSAL_DESCRIPTIONS.cashSale &&
          row.date === "2026-02-09",
      )?.value,
    ).toBe(77);
    expect(
      rows.find(
        (row) =>
          row.description === FLUXO_MENSAL_DESCRIPTIONS.cashSale &&
          row.date === "2026-02-05",
      )?.value,
    ).toBe(0);
    expect(
      rows.find(
        (row) =>
          row.description === "001 - DINHEIRO" && row.date === "2026-02-04",
      )?.value,
    ).toBe(80);
  });

  it("soma saldo inicial por conta", () => {
    expect(
      sumInitialBalance([
        { description: "237 - BRADESCO", sequence: 0, value: "100.10" },
        { description: "001 - BANCO DO BRASIL", sequence: 0, value: 50.2 },
      ]),
    ).toEqual({
      total: 150.3,
      accounts: [
        { description: "001 - BANCO DO BRASIL", sequence: 0, value: 50.2 },
        { description: "237 - BRADESCO", sequence: 0, value: 100.1 },
      ],
    });
  });

  it("cria saldos sinteticos diarios e trata valores ausentes como zero", () => {
    const result = buildFluxoMensalResponse({
      storeIds: [1],
      initialDate: "2026-02-04",
      finalDate: "2026-02-05",
      initialBalanceRows: [
        { description: "001 - BANCO DO BRASIL", sequence: 0, value: 100 },
        { description: "237 - BRADESCO", sequence: 0, value: 50 },
      ],
      flowRows: [],
      forecastRows: [],
    });

    expect(result.detailRows[0]).toMatchObject({
      description: FLUXO_MENSAL_DESCRIPTIONS.initialBalance,
      sequence: 0,
      isGroup: true,
    });
    expect(result.detailRows[0].values).toEqual({
      "2026-02-04": 150,
      "2026-02-05": 150,
    });
    expect(result.detailRows[result.detailRows.length - 1]).toEqual({
      description: FLUXO_MENSAL_DESCRIPTIONS.finalBalance,
      sequence: 29,
      isGroup: true,
      values: {
        "2026-02-04": 150,
        "2026-02-05": 150,
      },
    });
  });

  it("calcula credito, previsao, debito, saldo operacional e acumulado", () => {
    const result = buildFluxoMensalResponse({
      storeIds: [1, 2],
      initialDate: "2026-02-04",
      finalDate: "2026-02-05",
      initialBalanceRows: [
        { description: "001 - BANCO DO BRASIL", sequence: 0, value: 100 },
        { description: "237 - BRADESCO", sequence: 0, value: 50 },
      ],
      flowRows: [
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashReceipt,
          sequence: 25,
          date: "2026-02-04",
          value: 80,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.installmentSaleReceipt,
          sequence: 22,
          date: "2026-02-04",
          value: 20,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.supplierPayment,
          sequence: 16,
          date: "2026-02-04",
          value: 30,
        },
      ],
      forecastRows: [
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 3,
          value: 10,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 4,
          value: 20,
        },
      ],
    });

    expect(result.summary.previousBalance).toBe(150);
    expect(result.filters).toMatchObject({
      storeIds: [1, 2],
      storeId: 1,
    });
    expect(result.summary.previousBalanceReal).toBe(150);
    expect(result.summary.daily).toEqual([
      {
        date: "2026-02-04",
        label: "04/02/2026 - QUA",
        credit: 100,
        forecastCredit: 10,
        debit: 30,
        operationalBalance: 80,
        accumulatedBalance: 230,
      },
      {
        date: "2026-02-05",
        label: "05/02/2026 - QUI",
        credit: 0,
        forecastCredit: 20,
        debit: 0,
        operationalBalance: 20,
        accumulatedBalance: 250,
      },
    ]);
    expect(result.summary.totals).toEqual({
      credit: 100,
      forecastCredit: 30,
      debit: 30,
      operationalBalance: 100,
      accumulatedBalance: 250,
    });
    expect(
      result.detailRows.find(
        (row) => row.description === FLUXO_MENSAL_DESCRIPTIONS.initialBalance,
      )?.values,
    ).toEqual({
      "2026-02-04": 150,
      "2026-02-05": 230,
    });
    expect(result.detailRows[result.detailRows.length - 1]).toMatchObject({
      description: FLUXO_MENSAL_DESCRIPTIONS.finalBalance,
      isGroup: true,
      values: {
        "2026-02-04": 230,
        "2026-02-05": 250,
      },
    });
  });

  it("reproduz os tres primeiros dias da exportacao sem somar linhas de detalhe", () => {
    const result = buildFluxoMensalResponse({
      storeIds: [1],
      initialDate: "2026-06-30",
      finalDate: "2026-07-02",
      initialBalanceRows: [
        {
          description: "001 - SALDO BANCARIO CONSOLIDADO",
          sequence: 0,
          value: 102550.02,
        },
      ],
      flowRows: [
        {
          description: "( - ) PAGAMENTOS VENCIDOS",
          sequence: 1,
          date: "2026-06-30",
          value: 1570811.04,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.activeOverdueReceipts,
          sequence: 2,
          date: "2026-06-30",
          value: 0,
        },
        {
          description: "RECEBIMENTO CONVENIO VENCIDO",
          sequence: 3,
          date: "2026-06-30",
          value: 8417.13,
        },
        {
          description: "RECEBIMENTO CREDITO ROTATIVO VENCIDO",
          sequence: 4,
          date: "2026-06-30",
          value: 27266.03,
        },
        {
          description: "RECEBIMENTO DEVOLUCAO VENCIDO",
          sequence: 5,
          date: "2026-06-30",
          value: 12314.92,
        },
        {
          description: "RECEBIMENTO VENDA PRAZO VENCIDO",
          sequence: 6,
          date: "2026-06-30",
          value: 10790.32,
        },
        {
          description: "RECEBIMENTO VERBA VENCIDO",
          sequence: 7,
          date: "2026-06-30",
          value: 1194.34,
        },
        {
          description: "RECEBIMENTO CONTRATO VENCIDO",
          sequence: 8,
          date: "2026-06-30",
          value: null,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.supplierPayment,
          sequence: 16,
          date: "2026-06-30",
          value: 88947.53,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.supplierPayment,
          sequence: 16,
          date: "2026-07-01",
          value: 106642.22,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.supplierPayment,
          sequence: 16,
          date: "2026-07-02",
          value: 43486.84,
        },
        {
          description: "000 - COMPRA MERCADORIAS PARA REVENDA",
          sequence: 17,
          date: "2026-06-30",
          value: 48524.1,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.returnReceipt,
          sequence: 21,
          date: "2026-06-30",
          value: 390.81,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.installmentSaleReceipt,
          sequence: 22,
          date: "2026-06-30",
          value: 2904.97,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.allowanceReceipt,
          sequence: 23,
          date: "2026-06-30",
          value: 20,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashReceipt,
          sequence: 25,
          date: "2026-06-30",
          value: 62013,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashReceipt,
          sequence: 25,
          date: "2026-07-01",
          value: 34593.08,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashReceipt,
          sequence: 25,
          date: "2026-07-02",
          value: 21110.65,
        },
      ],
      forecastRows: [
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 2,
          value: 26803.93,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 3,
          value: 26811,
        },
        {
          description: FLUXO_MENSAL_DESCRIPTIONS.cashSale,
          sequence: 27,
          weekday: 4,
          value: 27951.8,
        },
      ],
    });

    const initialRow = result.detailRows.find(
      (row) => row.description === FLUXO_MENSAL_DESCRIPTIONS.initialBalance,
    );
    const finalRow = result.detailRows[result.detailRows.length - 1];
    const activeOverdueRow = result.detailRows.find(
      (row) =>
        row.description === FLUXO_MENSAL_DESCRIPTIONS.activeOverdueReceipts,
    );

    expect(activeOverdueRow?.values["2026-06-30"]).toBe(59982.74);
    expect(initialRow?.values).toEqual({
      "2026-06-30": 102550.02,
      "2026-07-01": -1405093.1,
      "2026-07-02": -1450331.24,
    });
    expect(finalRow).toMatchObject({
      description: FLUXO_MENSAL_DESCRIPTIONS.finalBalance,
      isGroup: true,
      values: {
        "2026-06-30": -1405093.1,
        "2026-07-01": -1450331.24,
        "2026-07-02": -1444755.63,
      },
    });
  });
});
