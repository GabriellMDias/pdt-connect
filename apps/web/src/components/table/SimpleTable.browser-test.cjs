// Standalone headless regression: node src/components/table/SimpleTable.browser-test.cjs
// Reuses the API's existing Puppeteer runtime; never connects to an application/database.
const assert = require("node:assert/strict");
const path = require("node:path");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");

async function main() {
  const result = buildSync({
    stdin: {
      resolveDir: __dirname,
      sourcefile: "virtual-table-harness.tsx",
      loader: "tsx",
      contents: `
        import React, { Profiler, useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import SimpleTable from './SimpleTable';
        const columns = [{key:'id',field:'id',header:'Code',width:120,sortable:true,sticky:'left'}, {key:'name',field:'name',header:'Name',width:600,overflow:'wrap'}];
        window.metrics = { range: [], clicks: [], sorts: [], commits: 0, rowReads: 0 };
        function Harness() {
          const [reset, setReset] = useState(0);
          const [sort, setSort] = useState(null);
          const [measured, setMeasured] = useState(false);
          const [count, setCount] = useState(1000);
          window.measureWrappedRows = () => { setMeasured(true); setReset(value=>value+1); };
          window.setDatasetSize = next => { setMeasured(false); setCount(next); setReset(value=>value+1); };
          return <Profiler id="simple-table" onRender={() => { window.metrics.commits += 1; }}><SimpleTable data={[]} columns={columns} wrapperClassName="viewport" stickyHeader
            sortState={sort}
            onSortChange={next => { window.metrics.sorts.push(next); setSort(next); setReset(value=>value+1); }}
            onRowDoubleClick={(row,index) => window.metrics.clicks.push({id:row.id,index})}
            rowAriaSelected={(_,index)=>index===50000}
            virtualRows={{count,resetKey:String(reset),estimateSize:40,overscan:6,measureRows:measured,
              getRow:index=>{ window.metrics.rowReads += 1; return {id:index,name:measured && index%2===0 ? ('Wrapped text '+index+' ').repeat(30) : 'Row '+index}; },
              onRangeChange:(start,end)=>{ window.metrics.range=[start,end]; }
            }} /></Profiler>;
        }
        const local = Array.from({length: 1000}, (_, id) => ({id, name: 'Item ' + id}));
        function Details() {
          const [expanded, setExpanded] = useState(null);
          const [data, setData] = useState(local);
          window.filterRows = () => setData(local.slice(100, 110).reverse());
          return <SimpleTable data={data} columns={columns} ariaLabel="Lançamentos" wrapperClassName="viewport"
            virtualizeLocalRows={{estimateSize:40,overscan:6,measureRows:true}}
            getRowKey={row => row.id}
            onRowClick={row => setExpanded(current => current === row.id ? null : row.id)}
            rowDetail={(row, index) => expanded === row.id
              ? <div id="detail" style={{height:120}}>{row.name} / {index}</div> : null}
          />;
        }
        const root = createRoot(document.getElementById('root'));
        window.showDetails = () => root.render(<Details/>);
        root.render(<Harness/>);
      `,
    },
    absWorkingDir: path.resolve(__dirname, "../../.."),
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' },
    write: false,
    logLevel: "warning",
  });
  const browser = await puppeteer.launch({ headless: true, args: ["--js-flags=--expose-gc"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent(`<style>body{margin:0}.viewport{height:400px;width:600px;overflow:auto}table{border-collapse:collapse;width:100%}th,td{padding:8px 16px}thead{background:#eee}td>div{line-height:23px}tr{border-bottom:1px solid #ddd}</style><div id="root"></div>`);
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.waitForSelector('tr[data-index="0"]');
    const scaleMetrics = [];
    for (const count of [1_000, 10_000, 50_000, 100_000]) {
      await page.evaluate((next) => {
        window.metrics.commits = 0;
        window.metrics.rowReads = 0;
        window.setDatasetSize(next);
      }, count);
      await page.waitForFunction((expected) => document.querySelector('table')?.getAttribute('aria-rowcount') === String(expected), {}, count);
      await page.waitForFunction(() => document.querySelector('.viewport')?.scrollTop === 0 && window.metrics.range[0] === 0);
      await page.$eval('.viewport', (element, next) => { element.scrollTop = Math.floor(next * 20); }, count);
      await page.waitForFunction((expected) => window.metrics.range[0] > expected / 2 - 50, {}, count);
      const middleDomRows = await page.$$eval('tr[data-index]', rows => rows.length);
      await page.$eval('.viewport', element => { element.scrollTop = 0; });
      await page.waitForFunction(() => window.metrics.range[0] === 0);
      await page.evaluate(() => globalThis.gc?.());
      const browserMetrics = await page.metrics();
      const uiMetrics = await page.evaluate(() => ({ commits: window.metrics.commits, rowReads: window.metrics.rowReads }));
      assert.ok(middleDomRows <= 26, `${count}: rendered ${middleDomRows} rows`);
      assert.ok(uiMetrics.commits <= 12, `${count}: ${uiMetrics.commits} React commits`);
      scaleMetrics.push({ count, domRows: middleDomRows, heapBytes: browserMetrics.JSHeapUsedSize, ...uiMetrics });
    }
    const heaps = scaleMetrics.map(item => item.heapBytes);
    assert.ok(Math.max(...heaps) - Math.min(...heaps) < 16 * 1024 * 1024, JSON.stringify(scaleMetrics));
    assert.ok(await page.$$eval("tr[data-index]", rows => rows.length <= 24));
    await page.$eval(".viewport", element => { element.scrollTop = 2_000_000; });
    await page.waitForFunction(() => window.metrics.range[0] > 49_900);
    assert.ok(await page.$$eval("tr[data-index]", rows => rows.length <= 26));
    await page.waitForSelector('tr[data-index="50000"]');
    const row = await page.$('tr[data-index="50000"]');
    await row.click({ clickCount: 2 });
    assert.deepEqual(await page.evaluate(() => window.metrics.clicks.at(-1)), { id: 50000, index: 50000 });
    assert.equal(await row.evaluate(element => element.getAttribute("aria-selected")), "true");
    await page.$eval(".viewport", element => { element.style.height = "180px"; });
    await page.waitForFunction(() => document.querySelectorAll("tr[data-index]").length <= 19);
    await page.click("th");
    await page.waitForFunction(() => document.querySelector(".viewport").scrollTop === 0 && window.metrics.range[0] === 0);
    assert.deepEqual(await page.evaluate(() => window.metrics.sorts.at(-1)), { key: "id", direction: "asc" });
    await page.evaluate(() => window.measureWrappedRows());
    await page.waitForFunction(() => document.querySelector('tr[data-index="0"]').getBoundingClientRect().height > 60);
    const sizes = await page.$$eval("tr[data-index]", rows => rows.slice(0, 2).map(row => row.getBoundingClientRect().height));
    assert.ok(sizes[0] > sizes[1], `Expected measured variable rows, got ${sizes}`);
    await page.$eval(".viewport", element => { element.scrollTop = 5000; });
    await page.waitForFunction(() => window.metrics.range[0] > 50);
    assert.ok(await page.$$eval("tr[data-index]", rows => rows.length <= 19));
    await page.evaluate(() => window.showDetails());
    await page.waitForSelector('table[aria-label="Lançamentos"]');
    await page.$eval('.viewport', element => { element.scrollTop = 4000; });
    const target = 'tbody[data-index="102"] > tr:first-child';
    await page.waitForSelector(target);
    const baseline = await page.$eval('.viewport', e => [e.scrollTop, e.scrollHeight]);
    await page.click(target);
    await page.waitForSelector('#detail');
    assert.deepEqual(await page.$eval('#detail', e => [e.textContent, e.parentElement.colSpan]), ['Item 102 / 102', 2]);
    await page.waitForFunction(height => document.querySelector('.viewport').scrollHeight >= height + 120, {}, baseline[1]);
    assert.equal(await page.$eval('.viewport', e => e.scrollTop), baseline[0]);
    // The virtualizer must retain the detail's height even outside the mounted range.
    await page.$eval('.viewport', e => { e.scrollTop = 12000; });
    await page.waitForSelector('#detail', { hidden: true });
    assert.ok(await page.$eval('.viewport', e => e.scrollHeight) >= baseline[1] + 120);
    await page.$eval('.viewport', (e, top) => { e.scrollTop = top; }, baseline[0]);
    await page.waitForSelector('#detail');
    await page.click(target);
    await page.waitForSelector('#detail', { hidden: true });
    await page.waitForFunction(height => document.querySelector('.viewport').scrollHeight === height, {}, baseline[1]);
    assert.equal(await page.$eval('.viewport', e => e.scrollTop), baseline[0]);
    await page.click(target);
    await page.evaluate(() => window.filterRows());
    await page.waitForFunction(() => document.querySelector('#detail')?.textContent === 'Item 102 / 7');
    assert.equal(await page.$eval('.viewport', e => e.scrollTop), 0);
    assert.deepEqual(errors, []);
    console.info(`PASS shared table performance ${JSON.stringify(scaleMetrics)}; bounded DOM, deep scroll, double-click, selection, resize, remote sort reset, measured variable rows, expandable local rows.`);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
