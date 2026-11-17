// Run from apps/web: node src/features/dashboard-builder/DashboardExecution.browser-test.cjs
// Simulates independent component requests in DRAFT Preview; no app server or DB.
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
window.aborts = [];
window.fetch = (url, init) => {
  const path = String(url);
  if(path.includes("/tipo_data/options-selected")) return Promise.resolve(new Response(JSON.stringify(
    [{value:1,label:"Entrada"}]
  ),{status:200,headers:{"Content-Type":"application/json"}}));
  if(path.includes("/options")) return Promise.resolve(new Response(JSON.stringify(
    path.includes("/good/") ? {items:[{value:1,label:"Loja disponível"}],hasMore:false} : {message:"Lookup indisponível"}
  ),{status:path.includes("/good/")?200:503,headers:{"Content-Type":"application/json"}}));
  const body = JSON.parse(init.body);
  const kind = path.includes("/components/slow/") ? "slow" : "fast";
  window.requests.push({ path, kind, body });
  const response = () => new Response(JSON.stringify({
    versionId: "draft-v1", offset: body.offset, limit: body.limit,
    rows: kind === "fast" ? [{ id: 7, marker: "FAST" }]
      : [{ id: 9, marker: "SLOW-" + body.parameters.store }],
    hasMore: false, total: 1, aggregates: {}, durationMs: 1,
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  if (kind === "fast") return Promise.resolve(response());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(response()), 5000);
    init.signal.addEventListener("abort", () => {
      clearTimeout(timer);
      window.aborts.push(body.parameters.store);
      reject(new DOMException("Aborted", "AbortError"));
    }, { once: true });
  });
};
const config = (fields) => ({
  mode: "PAGINATED", pageSize: 20, pageSizeOptions: [20], chunkSize: 100,
  overscan: 6, preloadThreshold: 20, maxCachedChunks: 8, rowHeight: 40,
  sortDirection: "asc", columns: fields.map((field, index) => ({
    field: field.name, label: field.label, visible: true, order: index,
    width: 140, alignment: "left", format: "", sortable: true,
  })),
});
const fields = [
  { name: "id", label: "ID", type: "INTEGER", visible: true },
  { name: "marker", label: "Marcador", type: "TEXT", visible: true },
];
const table = (key, parameterNames, y) => ({
  key, title: key, type: "TABLE", sortOrder: 0, x: 0, y, width: 12,
  height: 240, sqlText: "", text: "", fields, parameterNames, tableConfig: config(fields),
  events: key === "fast" ? [{ eventType: "DOUBLE_CLICK_ROW", action: {
    type: "OPEN_DASHBOARD_LEVEL", targetLevelKey: "detail",
    argumentMappings: [{ argumentName: "id", value: { source: "ROW_FIELD", fieldName: "id" } }],
  } }] : [],
});
const definition = {
  dashboard: { id: "dashboard", name: "Preview", active: true },
  version: { id: "draft-v1", revision: 1, version: 1, status: "DRAFT",
    parameters: [{ name: "store", label: "Loja", type: "integer", defaultValue: 1, required: true },
      { name: "tipo_data", label: "Tipo de data", type: "select", source: "SQL", defaultValue: 1 },
      { name: "produto_test", label: "Produto", type: "multiSelect", source: "STATIC",
        options: [{value:2000,label:"Isqueiro Bic"},{value:2001,label:"Outro produto"}] },
      { name: "good", label:"Seleção",type:"select",source:"DATA_DICTIONARY" },
      { name: "bad", label:"Indisponível",type:"select",source:"DATA_DICTIONARY" }],
    levels: [
      { key: "main", name: "Principal", sortOrder: 0, arguments: [],
        components: [table("fast", [], 0), table("slow", ["store"], 260)] },
      { key: "detail", name: "Detalhe", sortOrder: 1,
        arguments: [{ name: "id", type: "integer", required: true }],
        components: [{ key: "text", title: "Detalhe", type: "TEXT", sortOrder: 0,
          x: 0, y: 0, width: 12, height: 160, sqlText: "", text: "Detail $P{id}",
          fields: [], parameterNames: ["id"] }] },
    ],
  },
};
createRoot(document.getElementById("root")).render(
  <AuthContext.Provider value={{ token: "simulated", userId: 1, user: null,
    permissions: [], isAuthenticated: true, loginUser: async () => {}, logout: () => {} }}>
    <MemoryRouter><DashboardView definition={definition} id="dashboard" runtime={false} /></MemoryRouter>
  </AuthContext.Provider>
);
`;

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "dashboard-execution-harness.tsx", loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' },
    write: false, logLevel: "warning",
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
    await page.waitForSelector('button[aria-controls="dashboard-parameters"]');
    assert.equal(await page.$("#dashboard-parameters"), null, "Filters are not expanded inline");
    await page.click('button[aria-controls="dashboard-parameters"]');
    await page.waitForSelector('[role="dialog"] #dashboard-parameters');
    await page.waitForFunction(() => document.querySelector('[aria-label="Tipo de data"]')?.textContent.includes("Entrada"));
    assert.equal(await page.$eval('[aria-label="Tipo de data"]', (node) => node.textContent.trim()), "1 - Entrada");
    await page.click('[aria-label="Produto"]');
    await page.waitForFunction(() => {
      const options = document.querySelector('[role="listbox"]')?.textContent ?? "";
      return options.includes("2000 - Isqueiro Bic") && options.includes("2001 - Outro produto");
    });
    await page.type('[aria-label="Buscar Produto"]', "2000");
    assert.equal(await page.$eval('[role="listbox"]', (node) => node.textContent.includes("2000 - Isqueiro Bic")), true);
    assert.equal(await page.$eval('[role="listbox"]', (node) => node.textContent.includes("2001 - Outro produto")), false);
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="listbox"]', { hidden: true });
    await page.click('[aria-label="Seleção"]');
    await page.waitForFunction(()=>document.querySelector('[role="listbox"]')?.textContent.includes("Loja disponível"));
    await page.type('[aria-label="Buscar Seleção"]', 'x');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(()=>document.querySelector('[role="listbox"]')?.textContent.includes("Loja disponível"));
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="listbox"]', { hidden: true });
    await page.click('[aria-label="Indisponível"]');
    await page.waitForSelector('[role=alert]');
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="listbox"]', { hidden: true });
    await page.evaluate(() => [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Aplicar").click());
    await page.waitForFunction(() => document.body.textContent.includes("FAST"));
    assert.ok(!(await page.$eval("body", node => node.textContent)).includes("SLOW-1"));
    const before = await page.evaluate(() => window.requests.slice());
    assert.equal(before.filter(item => item.kind === "fast").length, 1);
    assert.equal(before.filter(item => item.kind === "slow").length, 1);
    await page.click('button[aria-controls="dashboard-parameters"]');
    await page.waitForSelector("#dashboard-parameters");
    await page.evaluate(() => [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Cancelar").click());
    await page.waitForFunction(()=>!document.querySelector("#dashboard-parameters"));
    assert.equal(await page.evaluate(()=>window.requests.length), before.length, "Opening/cancelling modal must not refetch datasets");
    await page.click('button[aria-controls="dashboard-parameters"]');
    assert.ok(before.every((item) => item.path.includes("/dashboards/dashboard/draft/")));
    await page.click('input[type="number"]', { clickCount: 3 });
    await page.keyboard.press("Backspace");
    await page.type('input[type="number"]', "2");
    assert.equal(await page.evaluate(()=>window.requests.length), before.length, "Editing a filter does not execute before Apply");
    await page.evaluate(() => [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Aplicar").click());
    await page.waitForFunction(() => window.requests.some((item) =>
      item.kind === "slow" && item.body.parameters.store === "2"));
    assert.equal(await page.evaluate(() => window.requests.filter((item) => item.kind === "fast").length), 1);
    await page.waitForFunction(() => window.aborts.includes(1));
    await page.click("section:has(h2[title=fast]) tbody tr", { clickCount: 2 });
    await page.waitForFunction(() => document.body.textContent.includes("Detail 7"));
    await page.waitForFunction(() => window.aborts.includes("2"));
    assert.deepEqual(errors, []);
    console.info("PASS Dashboard Preview: independent components/lookups, modal filters only apply on confirmation, fast result before slow, selective Parameter refetch, abort on change/level, DRAFT endpoint.");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
