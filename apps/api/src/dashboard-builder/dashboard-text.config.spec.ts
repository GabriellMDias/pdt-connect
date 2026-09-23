import {
  dashboardTextConfig,
  dashboardTextParameterNames,
  renderDashboardText,
} from "./dashboard-text.config";

describe("Dashboard TEXT", () => {
  it("normalizes styles and rejects CSS values outside the allowlist", () => {
    expect(dashboardTextConfig({ bold: true, padding: 12 })).toMatchObject({
      fontFamily: "Inter",
      bold: true,
      padding: 12,
      background: "transparent",
    });
    expect(() => dashboardTextConfig({ color: "url(javascript:1)" })).toThrow(
      "Cor",
    );
    expect(() =>
      dashboardTextConfig({ fontFamily: "evil;display:none" }),
    ).toThrow("inválida");
  });

  it("extracts only safe parameter expressions and never evaluates content", () => {
    expect(
      dashboardTextParameterNames("Vendas da $P{store_id} em $P{date}"),
    ).toEqual(["store_id", "date"]);
    expect(() => dashboardTextParameterNames("$F{secret}")).toThrow(
      "somente $P",
    );
    expect(() => dashboardTextParameterNames("$P{bad-name}")).toThrow(
      "somente $P",
    );
    expect(
      renderDashboardText("<script>alert(1)</script> $P{store}", {
        store: "<img src=x onerror=alert(1)>",
      }),
    ).toBe("<script>alert(1)</script> <img src=x onerror=alert(1)>");
  });

  it("renders scalar and multi-select parameter values deterministically", () => {
    expect(
      renderDashboardText("Lojas: $P{stores}; ativo: $P{active}", {
        stores: [1, 2, 3],
        active: false,
      }),
    ).toBe("Lojas: 1, 2, 3; ativo: false");
  });
});
