// Run from apps/web: node src/features/dashboard-builder/DashboardView.browser-test.cjs
// Browser-level navigation with mocked read-only transport; no app server or DB.
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");
const { dashboardTestDocument } = require("./browser-test-support.cjs");

const harness = `
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { DashboardView } from "./DashboardView";

window.requests = [];
window.parentTotal = 40;
window.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  window.requests.push({ url: String(url), body });
  const detail = String(url).includes("/levels/detail/");
  const rows = detail
    ? [{ id_produto: 42, descricao: "Produto 42", id_loja: body.parameters.id_loja }]
    : [{ loja_codigo: 3, valor: body.offset === 20 ? 200 : 100 }];
  return new Response(JSON.stringify({
    versionId: "published-v1", rows, offset: body.offset, limit: body.limit,
    hasMore: false, total: detail ? rows.length : window.parentTotal, aggregates: {}, durationMs: 1,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
};

const config = (fields) => ({
  mode: "PAGINATED", pageSize: 20, pageSizeOptions: [20], chunkSize: 100,
  overscan: 6, preloadThreshold: 20, maxCachedChunks: 8, rowHeight: 40,
  sortDirection: "asc", columns: fields.map((field, index) => ({
    field: field.name, label: field.label, visible: true, order: index,
    width: 140, alignment: "left", format: "", sortable: true,
  })),
});
const rootFields = [
  { name: "loja_codigo", label: "Loja", type: "INTEGER", visible: true },
  { name: "valor", label: "Valor", type: "DECIMAL", visible: true },
];
const detailFields = [
  { name: "id_produto", label: "Produto", type: "INTEGER", visible: true },
  { name: "descricao", label: "Descrição", type: "TEXT", visible: true },
  { name: "id_loja", label: "Loja", type: "INTEGER", visible: true },
];
const table = (key, fields, parameterNames) => ({
  key, title: key, type: "TABLE", sortOrder: 0, x: 0, y: 0, width: 12,
  height: 350, sqlText: "", text: "", fields, parameterNames,
  tableConfig: config(fields),
});
const definition = {
  dashboard: { id: "dashboard", name: "Vendas", dataSource: "PDT_CONNECT", active: true, controlAccess: true },
  version: {
    id: "published-v1", version: 1, revision: 1, status: "PUBLISHED", parameters: [],
    levels: [
      { key: "main", name: "Principal", sortOrder: 0, arguments: [], components: [{
        ...table("sales", rootFields, []),
        events: [{ eventType: "DOUBLE_CLICK_ROW", action: {
          type: "OPEN_DASHBOARD_LEVEL", targetLevelKey: "detail",
          argumentMappings: [{ argumentName: "id_loja", value: { source: "ROW_FIELD", fieldName: "loja_codigo" } }],
        } }],
      }] },
      { key: "detail", name: "Nível 2", sortOrder: 1,
        arguments: [{ name: "id_loja", type: "integer", required: true }],
        components: [table("products", detailFields, ["id_loja"])],
      },
    ],
  },
};
createRoot(document.getElementById("root")).render(
  <AuthContext.Provider value={{ token: "simulated", userId: 1, user: null,
    permissions: [], isAuthenticated: true, loginUser: async () => {}, logout: () => {} }}>
    <MemoryRouter><DashboardView definition={definition} id="launcher" runtime /></MemoryRouter>
  </AuthContext.Provider>
);
`;

async function clickButton(page, label) {
  const handle = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent.trim() === text,
      ),
    label,
  );
  const element = handle.asElement();
  assert.ok(element, `Button not found: ${label}`);
  await element.click();
  await handle.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "dashboard-view-harness.tsx",
      loader: "tsx",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' },
    write: false,
    logLevel: "warning",
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport({ width: 1366, height: 768 });
    await page.setContent(await dashboardTestDocument());
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector('[data-dashboard-component="sales"]');
    const sizes=[];
    for (const width of [1366, 1920, 390]) {
      await page.setViewport({width,height:width===1920?1080:844});
      await page.waitForFunction(() => document.querySelector('[data-testid="dashboard-runtime"]').clientWidth === innerWidth-80);
      const size=await page.evaluate(()=>{
        const viewport=document.querySelector('[data-testid="dashboard-runtime-viewport"]').getBoundingClientRect();
        const table=document.querySelector('[data-dashboard-component="sales"]').getBoundingClientRect();
        return {screen:innerWidth,available:viewport.width,width:table.width,height:table.height,availableHeight:viewport.height,pageOverflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.ok(Math.abs(size.width-size.available)<2,JSON.stringify(size));
      assert.ok(Math.abs(size.height-size.availableHeight)<2,JSON.stringify(size));
      assert.equal(size.pageOverflow,false,JSON.stringify(size)); sizes.push(size);
    }
    await page.setViewport({width:1366,height:768});
    await clickButton(page, "Atualizar");
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("3"),
    );
    assert.equal(
      await page.evaluate(() => window.requests[0].body.parameters.id_loja),
      undefined,
    );
    await clickButton(page, "Próxima");
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("200"),
    );
    assert.ok((await page.$eval("body", (node) => node.textContent)).includes("Página 2 de 2"));
    await page.click("tbody tr", { clickCount: 2 });
    await page.waitForFunction(() =>
      window.requests.some((item) => item.url.includes("/levels/detail/")),
    );
    const detail = await page.evaluate(() =>
      window.requests.find((item) => item.url.includes("/levels/detail/")),
    );
    assert.equal(detail.body.parameters.id_loja, 3);
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("Produto 42"),
    );
    await clickButton(page, "Principal");
    await page.waitForFunction(() =>
      window.requests.filter((item) => item.url.includes("/levels/main/") && item.body.offset === 20).length >= 2,
    );
    assert.ok((await page.$eval("body", (node) => node.textContent)).includes("Página 2 de 2"));
    assert.ok((await page.$eval("tbody", (node) => node.textContent)).includes("200"));
    await page.click('section:has(h2[title=sales]) tbody tr', {clickCount:2});
    await page.waitForFunction(()=>document.body.textContent.includes("Produto 42"));
    await page.evaluate(()=>{window.parentTotal=1;});
    await clickButton(page,"Principal");
    await page.waitForFunction(()=>document.body.textContent.includes("Página 1 de 1"));
    assert.ok((await page.$eval("tbody",node=>node.textContent)).includes("100"),"a removed restored page must clamp and load the remaining server page");
    assert.deepEqual(errors, []);
    console.info(
      `PASS DashboardView Chromium: ${JSON.stringify(sizes)}; published drill-down maps row arguments and restores the parent's server-side page after breadcrumb return.`,
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
