// Run from apps/web: node src/features/dashboard-builder/TableProperties.browser-test.cjs
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");

const harness = `
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import TableProperties from "./TableProperties";
const main = { key: "main", name: "Principal", sortOrder: 0, arguments: [], components: [] };
const detail = { key: "detail", name: "Detalhe", sortOrder: 1,
  arguments: [{ name: "id_loja", type: "integer", required: true }], components: [] };
function Harness() {
  const [component, setComponent] = useState({
    key: "sales", title: "Vendas", type: "TABLE", sortOrder: 0,
    x: 0, y: 0, width: 12, height: 300, sqlText: "select 1", text: "",
    fields: [{ name: "loja_codigo", label: "Loja", type: "INTEGER" },
      { name: "nome", label: "Nome", type: "TEXT" }], events: [],
  });
  window.component = component;
  return <TableProperties component={component} busy={false}
    onChange={(patch) => setComponent((current) => ({ ...current, ...patch }))}
    onDetect={() => {}} parameters={[]} levelArguments={[]}
    sourceLevel={main} levels={[main, detail]} />;
}
createRoot(document.getElementById("root")).render(
  <MemoryRouter><Harness /></MemoryRouter>
);
`;

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "table-properties-harness.tsx", loader: "tsx" },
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
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(() => [...document.querySelectorAll("button")].find((item) => item.textContent === "Eventos").click());
    await page.evaluate(() => [...document.querySelectorAll("button")].find((item) => item.textContent === "Adicionar evento Double Click Row").click());
    await page.waitForFunction(() => document.body.textContent.includes("Mapeie o argumento obrigatório id_loja"));
    const options = await page.$$eval("select", (selects) => selects.map((select) => [...select.options].map((option) => option.value)));
    assert.ok(options.some((values) => values.includes("loja_codigo") && !values.includes("nome")));
    const fieldSelects = await page.$$("select");
    await fieldSelects.at(-1).select("loja_codigo");
    await page.waitForFunction(() => window.component.events[0].action.argumentMappings[0]?.value.fieldName === "loja_codigo");
    assert.ok((await page.$eval("body", (body) => body.textContent)).includes("$ROW{loja_codigo}"));
    assert.ok(!(await page.$eval("body", (body) => body.textContent)).includes("Mapeie o argumento obrigatório"));
    assert.deepEqual(errors, []);
    console.info("PASS TableProperties Chromium: Eventos tab maps a compatible Field, rejects missing required mapping, and shows $ROW expression.");
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
