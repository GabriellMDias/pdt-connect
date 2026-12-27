import { buildFlow } from "./fluxo-real.transform";

function input(): Parameters<typeof buildFlow>[0] {
  return {
    filters: {
      initialDate: "2024-02-28",
      finalDate: "2024-03-01",
      storeIds: [1],
    },
    queriedAt: "2024-03-01T14:00:00.000Z",
    stores: [{ id: 1, name: "Unidade" }],
    accounts: [
      {
        id: "1",
        bank: "Banco",
        storeId: 1,
        balance: -101,
        date: "2024-02-27",
        finalized: true,
      },
    ],
    payments: [],
    receipts: [
      {
        id: "caixa:1",
        date: "2024-02-29",
        storeId: 1,
        vrAmount: 104,
        method: "Cartão",
        source: "Caixa",
        document: "1",
        description: "",
        viaCash: 0,
        offset: 0,
        fees: 3,
        net: 101,
        review: false,
      },
    ],
  };
}

describe("Fluxo de Caixa Real", () => {
  it("distingue um fechamento zerado de um dia sem posição e preserva o dia bissexto", () => {
    const result = buildFlow(input(), "2024-03-01");
    expect(result.daily.map((d) => [d.date, d.initial, d.closing])).toEqual([
      ["2024-02-28", -101, -101],
      ["2024-02-29", -101, 0],
      ["2024-03-01", 0, 0],
    ]);
    expect(result.totals.closing).toBe(0);
    expect(result.receipts[0]).toMatchObject({ vrAmount: 104, fees: 3, net: 101 });
    expect(result.totals.receipts).toBe(101);
    expect(result.warnings).toEqual([expect.stringContaining("em andamento")]);
  });

  it("não inventa saldo inicial quando há movimento e nenhuma posição bancária", () => {
    const result = buildFlow({ ...input(), accounts: [] }, "2024-03-02");
    expect(result.totals).toMatchObject({
      initial: null,
      receipts: 101,
      change: 101,
      closing: null,
    });
    expect(result.daily.every((d) => d.closing === null)).toBe(true);
  });

  it("rejeita qualquer movimento fora da seleção e valores sem precisão de centavos", () => {
    const data = input();
    for (const patch of [
      { storeId: 2 },
      { date: "2024-02-26" },
      { net: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      expect(() =>
        buildFlow(
          { ...data, receipts: [{ ...data.receipts[0], ...patch }] },
          "2024-03-02",
        ),
      ).toThrow();
    }
  });
});
