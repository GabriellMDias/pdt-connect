// Real detail panel and shared dashboard renderer, with synthetic read-only data.
const assert = require("node:assert/strict");
const path = require("node:path");
const { buildSync } = require("esbuild");
const XLSX = require("xlsx");
const puppeteer = require("../../../../../../api/node_modules/puppeteer");
const { dashboardTestDocument } = require("../../../../features/dashboard-builder/browser-test-support.cjs");

const harness = `
  import React, { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import DRETable from './DRETable';
  import { RESULTADO_DIARIO_LINE_CONFIG } from '../resultado-diario.config';
  const lineConfig = RESULTADO_DIARIO_LINE_CONFIG.filter(line => ['recBruta', 'devolucao'].includes(line.key));
  const stores = [{id:1,storeName:'Loja teste'}];
  const costCenters = [{id:3,description:'Setor A'},{id:8,description:'Setor B'}];
  const data = [{costCenterId:3,data:{recBruta:1,devolucao:0}}];
  window.scenario = {count:1000, empty:false, fail:false};
  window.requests = [];
  window.exports = [];
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = blob => {
    const reader = new FileReader();
    reader.onload = () => window.exports.push({type:blob.type, data:reader.result.split(',')[1]});
    reader.readAsDataURL(blob);
    return createObjectURL(blob);
  };
  async function fetchDetails(lineId, filters) {
    window.requests.push({lineId,filters});
    if(window.scenario.fail) throw new Error('Falha simulada');
    const count = window.scenario.empty ? 0 : window.scenario.count;
    const items = Array.from({length:count}, (_,index) => ({
      date: index===count-1 ? '2026-10-01' : '2026-10-02',
      storeId:1, sourceStoreId:1, allocationStoreId:1, costCenterId:index%2 ? 8 : 3,
      accountId:123, accountDescription:'Conta teste', dreLineDescription:'Linha teste',
      allocationPercent:100, source:'NOT_CONSOLIDATED',
      origin:index>=count-2 ? 'Raro' : (index%2 ? 'Grupo A' : 'Grupo B'),
      description:'Registro '+index+(index%100===0 ? ' com descricao longa'.repeat(35) : ''),
      debitValue:index, creditValue:1, value:index-1,
    }));
    return {lineId,detailLevel:1,writesEnabled:false,items,totals:{debitValue:0,creditValue:0,value:0}};
  }
  function Harness() {
    const [period,setPeriod] = useState('2026-10-01');
    window.changePeriod = () => setPeriod('2026-09-01');
    return <DRETable data={data} stores={stores} costCenters={costCenters} selectedStoreIds={[1]}
      start={period} end="2026-10-14" lineConfig={lineConfig} fetchResultLineDetails={fetchDetails}/>;
  }
  createRoot(document.getElementById('root')).render(<Harness/>);
`;

const panel = '[role="dialog"]';
const viewport = `${panel} .overflow-auto`;
const formatter = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function clickText(page, selector, label) {
  const handle = await page.evaluateHandle((selector, label) =>
    [...document.querySelectorAll(selector)].find(element => element.textContent.trim() === label),
    selector, label,
  );
  const element = handle.asElement();
  assert.ok(element, `Missing ${selector}: ${label}`);
  await element.evaluate(async element => {
    const paper = element.closest('.MuiPopover-paper');
    await Promise.all((paper?.getAnimations() ?? []).map(animation => animation.finished.catch(() => {})));
  });
  await element.click();
  await handle.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "dre-details-harness.tsx", loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", jsx: "automatic",
    // Export icons use Vite's ?raw imports, so preserve the actual SVG markup.
    loader: { ".svg": "text", ".png": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' }, write: false, logLevel: "warning",
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.createCDPSession().then(client => client.send("Browser.setDownloadBehavior", { behavior: "deny" }));
    // Keep the real layout, with a bounded panel height for performance assertions.
    await page.setContent(await dashboardTestDocument("#root>div{height:660px}#root{color:black}"));
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector("#dre-table tbody tr");

    const scales = [];
    for (const count of [1000, 10000, 50000]) {
      await page.evaluate(count => { window.scenario = { count }; }, count);
      const started = Date.now();
      await page.click("#dre-table tbody tr", { clickCount: 2 });
      await page.waitForFunction(count => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === String(count), {}, count);
      await page.waitForSelector(`${panel} tr[data-index="0"]`);
      const initialRows = await page.$$eval(`${panel} tr[data-index]`, rows => rows.length);
      assert.ok(initialRows > 0 && initialRows < 60, `${count}: ${initialRows} mounted rows`);
      assert.match(await page.$eval(`${panel} tr[data-index="0"]`, row => row.textContent), new RegExp(`Registro ${count - 1}`));
      if (count === 50000 && process.env.PDT_DRE_TEST_SCREENSHOT) {
        await page.$eval(panel, async element => {
          await Promise.all(element.getAnimations().map(animation => animation.finished));
        });
        await page.screenshot({ path: path.resolve(process.env.PDT_DRE_TEST_SCREENSHOT) });
        const lightHeader = await page.$eval(`${panel} thead`, element => getComputedStyle(element).backgroundColor);
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        assert.notEqual(await page.$eval(`${panel} thead`, element => getComputedStyle(element).backgroundColor), lightHeader);
        const screenshot = path.parse(path.resolve(process.env.PDT_DRE_TEST_SCREENSHOT));
        await page.screenshot({ path: path.join(screenshot.dir, `${screenshot.name}-dark${screenshot.ext}`) });
        await page.evaluate(() => document.documentElement.classList.remove('dark'));
      }
      await page.$eval(viewport, element => { element.scrollTop = element.scrollHeight; });
      await page.waitForSelector(`${panel} tr[data-index="${count - 1}"]`);
      const lastRows = await page.$$eval(`${panel} tr[data-index]`, rows => rows.length);
      assert.ok(lastRows < 60, `${count}: ${lastRows} mounted rows at the end`);
      scales.push({ count, initialRows, lastRows, elapsedMs: Date.now() - started });
      if (count !== 50000) await page.click('[aria-label="Fechar detalhamento"]');
    }
    assert.deepEqual(await page.evaluate(() => window.requests.at(-1)), {
      lineId: "recBruta", filters: { initialDate: "2026-10-01", finalDate: "2026-10-14", storeIds: [1], costCenterIds: [3] },
    });

    // High-cardinality filter menus reuse the compact trigger and keep a bounded DOM.
    await page.click('[aria-label="Filtrar Historico/descricao"]');
    await page.waitForSelector('[role="option"]');
    assert.ok(await page.$$eval('[role="option"]', elements => elements.length < 30));
    // Opening a portal must attach the scroll observer before any search/selection.
    // A detached observer leaves the initial options in place as the menu scrolls.
    for (const position of [0.1, 0.5, 1]) {
      await page.$eval('[role="listbox"] .overflow-y-auto', (element, position) => {
        element.scrollTop = (element.scrollHeight - element.clientHeight) * position;
      }, position);
      const expected = position === 1 ? 49999 : position === 0.5 ? 25000 : 5000;
      await page.waitForFunction(expected => [...document.querySelectorAll('[role="option"]')]
        .some(element => element.title.startsWith(`Registro ${expected}`)), {}, expected);
      assert.ok(await page.$$eval('[role="option"]', elements => elements.length < 30));
    }
    await clickText(page, '[role="option"]', 'Registro 49999');
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '1');
    await clickText(page, '[role="listbox"] button', 'Limpar');
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '50000');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
    await page.click('[aria-label="Filtrar Historico/descricao"]');
    await page.waitForSelector('[role="option"]');
    await page.$eval('[role="listbox"] .overflow-y-auto', element => { element.scrollTop = element.scrollHeight; });
    await page.waitForFunction(() => [...document.querySelectorAll('[role="option"]')]
      .some(element => element.title === 'Registro 49999'));
    await page.type('[placeholder="Buscar opção..."]', 'Registro 49999');
    await clickText(page, '[role="option"]', 'Registro 49999');
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '1');
    await clickText(page, '[role="listbox"] button', 'Limpar');
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '50000');
    // Return from a small non-virtual search to the full virtual list.
    await page.click('[placeholder="Buscar opção..."]');
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => document.querySelector('[role="listbox"] .overflow-y-auto')?.scrollHeight > 1_000_000);
    await page.$eval('[role="listbox"] .overflow-y-auto', element => { element.scrollTop = element.scrollHeight; });
    await page.waitForFunction(() => [...document.querySelectorAll('[role="option"]')]
      .some(element => element.title === 'Registro 49999'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
    assert.ok(await page.$(panel), 'Closing a filter menu must retain the detail panel');

    // Sort all 50,000 rows, including rows that were never mounted, and reset scroll.
    await page.click(`${panel} th:last-child`, { offset: { x: 8, y: 8 } });
    await page.waitForFunction(() => document.querySelector('[role="dialog"] .overflow-auto').scrollTop === 0);
    await page.waitForFunction(() => document.querySelector('[role="dialog"] tr[data-index="0"]')?.textContent.includes('Registro 0'));
    const longHeight = await page.$eval(`${panel} tr[data-index="0"]`, row => row.getBoundingClientRect().height);
    const plainHeight = await page.$eval(`${panel} tr[data-index="1"]`, row => row.getBoundingClientRect().height);
    assert.equal(longHeight, 40);
    assert.equal(plainHeight, 40);
    assert.ok(await page.$eval(`${panel} th`, cell => cell.getBoundingClientRect().height <= 48));
    assert.equal(await page.$eval(`${panel} table`, table => getComputedStyle(table).fontSize), "14px");
    assert.equal(await page.$eval(`${panel} td`, cell => getComputedStyle(cell).borderRightWidth), "0px");
    await page.click(`${panel} tr[data-index="0"] td:nth-child(10)`, { clickCount: 2 });
    await page.waitForSelector('[data-table-preview]');
    assert.match(await page.$eval('[data-table-preview]', element => element.textContent), /com descricao longa/);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[data-table-preview]'));
    assert.ok(await page.$(panel), 'Closing a cell preview must retain the detail panel');
    await page.click(`${panel} th:last-child`, { offset: { x: 8, y: 8 } });
    await page.waitForFunction(() => document.querySelector('[role="dialog"] tr[data-index="0"]')?.textContent.includes('Registro 49999'));

    // Export contains every filtered/sorted row, never just the visible virtual window.
    await page.click('[title="Exportar Excel (.xlsx)"]');
    await page.waitForFunction(() => window.exports.length === 1);
    const workbook = XLSX.read(Buffer.from(await page.evaluate(() => window.exports[0].data), "base64"));
    const exported = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
    assert.equal(exported.length, 50001);
    assert.equal(exported[0][9], "Historico/descricao");
    assert.equal(exported[1][9], "Registro 49999");
    assert.equal(exported[1][12], 49998);
    assert.equal(exported.at(-1)[12], -1);

    await page.click('[aria-label="Filtrar Origem"]');
    await clickText(page, '[role="option"]', "Raro");
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '2');
    assert.match(await page.$eval(panel, element => element.textContent), /2 de 50\.000 registros/);
    assert.match(await page.$eval(panel, element => element.textContent), new RegExp(`Valor: ${formatter.format(49998 + 49997).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await page.click(`${panel} h3`); // Close the filter menu without clearing the selection.
    await page.click('[title="Exportar Excel (.xlsx)"]');
    await page.waitForFunction(() => window.exports.length === 2);
    const filteredWorkbook = XLSX.read(Buffer.from(await page.evaluate(() => window.exports[1].data), "base64"));
    assert.equal(XLSX.utils.sheet_to_json(filteredWorkbook.Sheets[filteredWorkbook.SheetNames[0]]).length, 2);
    await page.click('[title="Exportar PDF (.pdf)"]');
    await page.waitForFunction(() => window.exports.length === 3);
    const pdf = Buffer.from(await page.evaluate(() => window.exports[2].data), "base64");
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");

    // Filter to a row that produces no intersection, then clear both filters.
    await page.click('[aria-label="Filtrar Centro de custo"]');
    await clickText(page, '[role="option"]', "Setor A");
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '1');
    await page.click(`${panel} h3`);
    await page.click('[aria-label="Filtrar Origem"]');
    await clickText(page, '[role="option"]', "Raro");
    await clickText(page, '[role="option"]', "Grupo A");
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '0');
    assert.match(await page.$eval(panel, element => element.textContent), /Nenhum detalhe encontrado/);
    await page.click(`${panel} h3`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));

    // Reopening resets filters; period changes close the panel; errors/empty remain usable.
    await page.evaluate(() => { window.scenario = { count: 3 }; });
    await page.click("#dre-table tbody tr:nth-child(2)", { clickCount: 2 });
    await page.waitForFunction(() => document.querySelector('[role="dialog"] table')?.getAttribute('aria-rowcount') === '3');
    assert.equal(await page.evaluate(() => window.requests.at(-1).lineId), "devolucao");
    await page.evaluate(() => window.changePeriod());
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await page.evaluate(() => { window.scenario = { empty: true }; });
    await page.click("#dre-table tbody tr", { clickCount: 2 });
    await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('Nenhum detalhe encontrado'));
    await page.click('[aria-label="Fechar detalhamento"]');
    await page.evaluate(() => { window.scenario = { fail: true }; });
    await page.click("#dre-table tbody tr", { clickCount: 2 });
    await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('Falha simulada'));
    assert.deepEqual(errors, []);
    console.info(`PASS daily-result details ${JSON.stringify(scales)}; bounded DOM, deep scroll, compact Dashboard appearance, full text preview, full sorting/exports, combined filters/totals, close/reset/error/empty.`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
