import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Component } from "./api";
import DashboardText from "./DashboardText";
import { dashboardTextConfig, renderDashboardText } from "./text-config";

const component: Component = {
  key: "title",
  title: "Título",
  type: "TEXT",
  sortOrder: 0,
  x: 0,
  y: 0,
  width: 4,
  height: 120,
  sqlText: "",
  text: "Vendas da Loja $P{store_id}",
  fields: [],
  textConfig: {
    fontFamily: "Georgia",
    fontSize: 22,
    bold: true,
    italic: true,
    color: "#112233",
    alignment: "center",
    background: "#ffffff",
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#445566",
    borderRadius: 6,
    padding: 12,
  },
};

test("TEXT resolves Dashboard parameters in Designer and published renderer", () => {
  assert.equal(
    renderDashboardText(component.text, { store_id: 7 }),
    "Vendas da Loja 7",
  );
  const html = renderToStaticMarkup(
    <DashboardText component={component} parameters={{ store_id: 7 }} />,
  );
  assert.match(html, /Vendas da Loja 7/);
  assert.match(html, /font-family:Georgia/);
  assert.match(html, /font-size:22px/);
  assert.match(html, /border-style:dashed/);
});

test("TEXT renders authored and parameter HTML as escaped text", () => {
  const html = renderToStaticMarkup(
    <DashboardText
      component={{
        ...component,
        text: "<script>alert(1)</script> $P{value}",
      }}
      parameters={{ value: '<img src=x onerror="alert(2)">' }}
    />,
  );
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
});

test("TEXT allowlists style values and safely formats multi-select values", () => {
  assert.deepEqual(
    dashboardTextConfig({
      textConfig: {
        fontFamily: "not-a-font" as "Inter",
        color: "javascript:alert(1)",
        fontSize: 999,
      },
    }),
    dashboardTextConfig({ textConfig: {} }),
  );
  assert.equal(
    renderDashboardText("Lojas: $P{stores}", { stores: [1, 2, 3] }),
    "Lojas: 1, 2, 3",
  );
});
