// Run from apps/web: node src/features/dashboard-builder/DashboardScroll.browser-test.cjs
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
window.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  window.requests.push({ path: String(url), offset: body.offset });
  const rows = Array.from({ length: 100 }, (_, index) => ({ id: body.offset + index, marker: "R" + (body.offset + index) }));
  return new Response(JSON.stringify({ versionId: "published-v1", offset: body.offset,
    limit: body.limit, rows, hasMore: true, aggregates: {}, durationMs: 1 }),
    { status: 200, headers: { "Content-Type": "application/json" } });
};
const fields = [{ name: "id", label: "ID", type: "INTEGER", visible: true },
  { name: "marker", label: "Marcador", type: "TEXT", visible: true }];
const definition = {
  dashboard: { id: "dashboard", name: "Rolagem" },
  version: { id: "published-v1", revision: 1, version: 1, status: "PUBLISHED", parameters: [],
    levels: [
      { key: "main", name: "Principal", sortOrder: 0, arguments: [], components: [{
        key: "sales", title: "sales", type: "TABLE", sortOrder: 0,
        x: 0, y: 0, width: 12, height: 420, sqlText: "", text: "", fields,
        parameterNames: [], tableConfig: { mode: "CONTINUOUS", chunkSize: 100,
          maxCachedChunks: 8, preloadThreshold: 20, overscan: 6, rowHeight: 40,
          stableSortField: "id", sortDirection: "asc",
          columns: fields.map((field, index) => ({ field: field.name, label: field.label,
            visible: true, order: index, width: 140, alignment: "left", format: "", sortable: true })) },
        events: [{ eventType: "DOUBLE_CLICK_ROW", action: { type: "OPEN_DASHBOARD_LEVEL",
          targetLevelKey: "detail", argumentMappings: [{ argumentName: "id",
            value: { source: "ROW_FIELD", fieldName: "id" } }] } }],
      }] },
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
    <MemoryRouter><DashboardView definition={definition} id="launcher" runtime /></MemoryRouter>
  </AuthContext.Provider>
);
`;

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "dashboard-scroll-harness.tsx", loader: "tsx" },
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
    await page.evaluate(() => [...document.querySelectorAll("button")]
      .find((button) => button.textContent.trim() === "Atualizar").click());
    const viewport = "section:has(h2[title=sales]) .overflow-auto";
    await page.waitForFunction(() => document.querySelector('section:has(h2[title=sales]) tbody tr[data-index]'));
    await page.$eval(viewport, (element) => { element.scrollTop = 1000; element.dispatchEvent(new Event("scroll", { bubbles: true })); });
    await page.waitForFunction(() => document.querySelector('section:has(h2[title=sales]) .overflow-auto')?.scrollTop >= 900);
    const before = await page.$eval(viewport, (element) => element.scrollTop);
    await page.$eval(viewport, (element) => {
      const bounds = element.getBoundingClientRect();
      const row = [...element.querySelectorAll('tbody tr[data-index]:not([aria-busy])')]
        .find((item) => {
          const rect = item.getBoundingClientRect();
          return rect.top >= bounds.top && rect.bottom <= bounds.bottom;
        });
      if (!row) throw new Error('visible row was not rendered');
      row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    await page.waitForFunction(() => document.body.textContent.includes("Detail "));
    await page.evaluate(() => [...document.querySelectorAll("button")]
      .find((button) => button.textContent.trim() === "Principal").click());
    await page.waitForFunction(() => window.requests.filter((item) => item.path.includes("/levels/main/")).length >= 2);
    await page.waitForFunction(() => document.querySelector('section:has(h2[title=sales]) .overflow-auto')?.scrollTop >= 900);
    const restored = await page.$eval(viewport, (element) => element.scrollTop);
    assert.ok(Math.abs(restored - before) < 80, `scroll changed from ${before} to ${restored}`);
    assert.equal(await page.evaluate(() => window.requests.filter((item) => item.path.includes("/levels/main/")).length), 2);
    assert.deepEqual(errors, []);
    console.info("PASS Dashboard continuous: breadcrumb restores scroll from bounded extent metadata and reloads only the visible block.");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
