// Run from apps/web: node src/features/dashboard-builder/DashboardDesigner.browser-test.cjs
// Uses the actual React Designer, react-rnd and generated application CSS; no API or database.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { buildSync } = require("esbuild");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");
const puppeteer = require("../../../../api/node_modules/puppeteer");

const harness = `
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import DashboardDesigner from "./DashboardDesigner";
const text = { key: "text", title: "Texto de teste", type: "TEXT", sortOrder: 0,
  x: 1, y: 30, width: 4, height: 120, sqlText: "", text: "Receita: $P{receita}", fields: [] };
const initial = { id: "draft-1", version: 1, revision: 4, status: "DRAFT", parameters: [
  { name: "receita", label: "Receita", type: "text", sampleValue: "R$ 1.200" }
], levels: [{ key: "main", name: "Principal", sortOrder: 0, arguments: [], components: [text,
  { key: "table", title: "Vendas", type: "TABLE", sortOrder: 1, x: 0, y: 250,
    width: 12, height: 200, sqlText: "", text: "", fields: [
      { name: "loja", label: "Loja", type: "TEXT", visible: true },
      { name: "valor", label: "Valor", type: "MONEY", visible: true }
    ] }
] }] };
function Harness() {
  const [version, setVersion] = useState(initial);
  const [busy, setBusy] = useState(false);
  window.designerVersion = version;
  window.setDesignerBusy = setBusy;
  window.setGeometry = (patch) => setVersion(current => ({ ...current, levels: current.levels.map(level => ({
    ...level, components: level.components.map(item => item.key === "text" ? { ...item, ...patch } : item)
  })) }));
  window.replaceDraft = () => setVersion(current => ({ ...current, id: "draft-2", version: 2, revision: 1 }));
  return <DashboardDesigner version={version} busy={busy} onChange={setVersion}
    onSave={() => setVersion(current => ({ ...current, revision: current.revision + 1 }))}
    onPreview={() => {}} onDetectFields={() => {}} />;
}
createRoot(document.getElementById("root")).render(<MemoryRouter><Harness /></MemoryRouter>);
`;

async function clickButton(page, text) {
  const handle = await page.evaluateHandle(label => [...document.querySelectorAll("button")]
    .find(button => button.textContent.trim() === label), text);
  assert.ok(handle.asElement(), `Button not found: ${text}`);
  await handle.asElement().click();
  await handle.dispose();
}

async function geometry(page) {
  return page.evaluate(() => {
    const { x, y, width, height } = window.designerVersion.levels[0].components[0];
    return { x, y, width, height };
  });
}

async function waitGeometry(page, expected) {
  try {
    await page.waitForFunction(target => {
      const item = window.designerVersion.levels[0].components[0];
      return Object.entries(target).every(([key, value]) => item[key] === value);
    }, {}, expected);
  } catch (error) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(await geometry(page))} at zoom ${await page.$eval('select[aria-label="Zoom do canvas"]', node => node.value)}`, { cause: error });
  }
}

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "designer-harness.tsx", loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' }, write: false, logLevel: "warning",
  });
  const webRoot = path.resolve(__dirname, "../../..");
  const cssPath = path.join(webRoot, "src/index.css");
  const css = await postcss([tailwind({ base: webRoot })]).process(readFileSync(cssPath, "utf8"), { from: cssPath });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setViewport({ width: 1366, height: 768 });
    await page.setRequestInterception(true);
    page.on("request", request => request.isNavigationRequest()
      ? request.respond({ status: 200, contentType: "text/html", body: `<style>${css.css}body{margin:0;font:14px Arial;color:white}#root{height:100vh;padding:16px}</style><div id="root"></div>` })
      : request.abort());
    await page.goto("http://localhost/designer-test");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForFunction(() => document.querySelector("[data-dashboard-canvas]")?.clientWidth > 1000);
    assert.ok(await page.$eval('[data-dashboard-component="text"]', node => node.textContent.includes("R$ 1.200")));
    assert.equal(await page.$$eval('[data-dashboard-component="table"] table th', nodes => nodes.length), 2);
    assert.notEqual(await page.$eval('section[aria-label="Designer do dashboard"]', node => getComputedStyle(node).color), "rgb(255, 255, 255)");
    const metrics = [];
    for (const width of [1366, 1920]) {
      await page.setViewport({ width, height: width === 1366 ? 768 : 1080 });
      await page.waitForFunction(() => {
        const workspace = document.querySelector("[data-dashboard-workspace]");
        const canvas = document.querySelector("[data-dashboard-canvas]");
        return Math.abs(workspace.clientWidth - canvas.clientWidth) < 1;
      });
      const dimensions = await page.evaluate(() => {
        const main = document.querySelector('main[aria-label="Área de edição"]');
        const canvas = document.querySelector("[data-dashboard-canvas]");
        const table = document.querySelector('[data-dashboard-component="table"]');
        return { viewport: innerWidth, canvas: canvas.clientWidth, table: table.getBoundingClientRect().width,
          height: canvas.getBoundingClientRect().height, available: main.clientHeight - 16,
          bodyOverflow: document.documentElement.scrollWidth > innerWidth };
      });
      assert.ok(Math.abs(dimensions.canvas - dimensions.table) <= 2, JSON.stringify(dimensions));
      assert.ok(Math.abs(dimensions.height - dimensions.available) <= 2, JSON.stringify(dimensions));
      assert.equal(dimensions.bodyOverflow, false);
      const before = await geometry(page);
      await page.click('button[aria-label="Propriedades"]');
      await page.waitForFunction(prior => document.querySelector("[data-dashboard-canvas]").clientWidth < prior - 300, {}, dimensions.canvas);
      await page.click('button[aria-label="Fechar propriedades"]');
      await page.waitForFunction(prior => document.querySelector("[data-dashboard-canvas]").clientWidth === prior, {}, dimensions.canvas);
      await page.click('button[aria-label="Componentes e níveis"]');
      await page.waitForFunction(prior => document.querySelector("[data-dashboard-canvas]").clientWidth < prior - 100, {}, dimensions.canvas);
      await page.click('button[aria-label="Componentes e níveis"]');
      await page.waitForFunction(prior => document.querySelector("[data-dashboard-canvas]").clientWidth === prior, {}, dimensions.canvas);
      assert.deepEqual(await geometry(page), before, "panel resizing must not alter persisted columns");
      metrics.push(dimensions);
    }
    await page.setViewport({ width: 1366, height: 768 });
    for (const zoom of [0.5, 0.75, 1, 1.25, 1.5]) {
      await page.evaluate(() => window.setGeometry({ x: 1, y: 30, width: 4, height: 120 }));
      await waitGeometry(page, { x: 1, y: 30, width: 4, height: 120 });
      await page.select('select[aria-label="Zoom do canvas"]', String(zoom));
      await page.$eval('main[aria-label="Área de edição"]', node => { node.scrollLeft = 0; node.scrollTop = 0; });
      const column = await page.$eval("[data-dashboard-canvas]", node => node.getBoundingClientRect().width / 12);
      const handle = await page.$('[data-dashboard-component="text"] .dashboard-component-handle');
      const box = await handle.boundingBox();
      await page.mouse.move(box.x + 20, box.y + 8);
      await page.mouse.down();
      await page.mouse.move(box.x + 20 + column * 2, box.y + 8 + 40 * zoom, { steps: 12 });
      await page.mouse.up();
      await waitGeometry(page, { x: 3, y: 70, width: 4, height: 120 });
      const itemBox = await (await page.$('[data-dashboard-component="text"]')).boundingBox();
      await page.mouse.move(itemBox.x + itemBox.width - 2, itemBox.y + itemBox.height - 2);
      await page.mouse.down();
      await page.mouse.move(itemBox.x + itemBox.width - 2 + column * 2, itemBox.y + itemBox.height - 2 + 30 * zoom, { steps: 12 });
      await page.mouse.up();
      await waitGeometry(page, { x: 3, y: 70, width: 6, height: 150 });
      await page.evaluate(scale => {
        const canvas = document.querySelector("[data-dashboard-canvas]");
        const rect = canvas.getBoundingClientRect();
        const transfer = new DataTransfer();
        transfer.setData("application/x-dashboard-component", "TEXT");
        canvas.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer,
          clientX: rect.left + rect.width / 12 * 2.25, clientY: rect.top + 180 * scale }));
      }, zoom);
      await page.waitForFunction(() => window.designerVersion.levels[0].components.at(-1).type === "TEXT");
      const dropped = await page.evaluate(() => {
        const { x, y, width, height } = window.designerVersion.levels[0].components.at(-1);
        return { x, y, width, height };
      });
      assert.deepEqual(dropped, { x: 2, y: 180, width: 4, height: 140 });
      await page.click('button[aria-label="Desfazer"]');
    }
    await page.select('select[aria-label="Zoom do canvas"]', "1");
    await page.click('[data-dashboard-component="text"] .dashboard-component-handle');
    await page.click('button[aria-label="Propriedades"]');
    await clickButton(page, "Largura total");
    await waitGeometry(page, { x: 0, width: 12 });
    await clickButton(page, "Salvar");
    await page.waitForFunction(() => window.designerVersion.revision === 5);
    await page.click('button[aria-label="Desfazer"]');
    await waitGeometry(page, { x: 3, width: 6 });
    assert.equal(await page.evaluate(() => window.designerVersion.revision), 5);
    await page.click('button[aria-label="Refazer"]');
    await waitGeometry(page, { x: 0, width: 12 });
    assert.equal(await page.evaluate(() => window.designerVersion.revision), 5);
    await page.evaluate(() => window.setDesignerBusy(true));
    await page.waitForFunction(() => document.querySelector('input[aria-label="Coluna X"]').matches(":disabled"));
    await page.evaluate(() => { window.setDesignerBusy(false); window.replaceDraft(); });
    await page.waitForFunction(() => document.querySelector('button[aria-label="Desfazer"]').disabled && document.querySelector('button[aria-label="Refazer"]').disabled);
    assert.equal(await page.evaluate(() => window.designerVersion.id), "draft-2");
    assert.deepEqual(errors, []);
    console.info(`PASS Designer Chromium: ${JSON.stringify(metrics)}; real drag, resize and drop at 50/75/100/125/150%; responsive panels; full width; save/undo revision; new draft history reset; busy controls.`);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
