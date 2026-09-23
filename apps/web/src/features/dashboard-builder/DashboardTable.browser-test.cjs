// Run from apps/web: node src/features/dashboard-builder/DashboardTable.browser-test.cjs
// Real React/Chromium, mocked read-only block transport; no app server or database.
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");

const harness = `
  import React, { StrictMode, useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { MemoryRouter } from 'react-router-dom';
  import DashboardTable from './DashboardTable';
  import { DashboardBlockCache } from './block-cache';
  window.metrics = { requests: [], maxRows:0, maxChunks:0, cache:null, disposals:0, drill:null };
  window.behavior = { holdNext:false, ignoreAbort:false, failNext:false };
  const metrics=window.metrics;
  const publish=DashboardBlockCache.prototype.publish;
  DashboardBlockCache.prototype.publish=function(){
    publish.call(this);
    const snapshot=this.getSnapshot();
    metrics.cache={...snapshot};
    metrics.maxRows=Math.max(metrics.maxRows,snapshot.rowsLoaded);
    metrics.maxChunks=Math.max(metrics.maxChunks,snapshot.cacheSize);
  };
  const dispose=DashboardBlockCache.prototype.dispose;
  DashboardBlockCache.prototype.dispose=function(){metrics.disposals++;dispose.call(this);};
  const fields=[{name:'id',label:'Código',type:'INTEGER',visible:true},{name:'name',label:'Nome',type:'TEXT',visible:true}];
  window.fetch=(url,init)=>new Promise((resolve,reject)=>{
    const body=JSON.parse(init.body);
    const request={url,body,aborted:false,completed:false,held:window.behavior.holdNext,fail:window.behavior.failNext};
    metrics.requests.push(request);
    const ignoreAbort=window.behavior.ignoreAbort;
    window.behavior.holdNext=false;
    window.behavior.ignoreAbort=false;
    window.behavior.failNext=false;
    let timeout;
    const finish=()=>{
      request.completed=true;
      if(request.fail){resolve(new Response(JSON.stringify({message:'Falha simulada na página'}),{status:500}));return;}
      if(url.endsWith('/distinct')){resolve(new Response(JSON.stringify({versionId:'v1',values:Array.from({length:body.limit},(_,index)=>body.offset+index),offset:body.offset,limit:body.limit,hasMore:true}),{status:200}));return;}
      if(url.endsWith('/export')){resolve(new Response(new Blob(['complete-export']),{status:200}));return;}
      const rows=Array.from({length:Math.min(body.limit,100000-body.offset)},(_,index)=>{
        const position=body.offset+index;
        return {id:body.sort?.direction==='desc'?99999-position:position,name:'STORE-'+body.parameters.store+'-ROW-'+position};
      });
      resolve(new Response(JSON.stringify({versionId:'v1',rows,fields,offset:body.offset,limit:body.limit,hasMore:body.offset+rows.length<100000,total:100000,durationMs:1,...(body.offset===0?{aggregates:{id:1.5}}:{})}),{status:200}));
    };
    const abort=()=>{request.aborted=true;if(!ignoreAbort){clearTimeout(timeout);reject(new DOMException('Aborted','AbortError'));}};
    if(init.signal.aborted){abort();return;}
    init.signal.addEventListener('abort',abort,{once:true});
    if(request.held) window.releaseHeld=finish;
    else timeout=setTimeout(finish,15);
  });
  function Harness(){
    const [parameters,setParameters]=useState({store:1});
    const [mode,setMode]=useState('CONTINUOUS');
    const [mounted,setMounted]=useState(true);
    const [runId,setRunId]=useState(0);
    window.harness={setParameters,setMode,setMounted,refresh:()=>setRunId(value=>value+1)};
    const component=React.useMemo(()=>({key:'sales',title:'Sales',type:'TABLE',sortOrder:0,x:0,y:0,width:12,height:480,
      sqlText:'SELECT id, name FROM simulated ORDER BY id',text:'',fields,dataSource:'PDT_CONNECT',parameterNames:['store'],
      tableConfig:{mode,pageSize:20,pageSizeOptions:[20,50],chunkSize:100,overscan:6,preloadThreshold:20,maxCachedChunks:8,rowHeight:40,stableSortField:'id',sortDirection:'asc',columns:[
        {field:'id',label:'Código',visible:true,order:0,width:120,alignment:'right',format:'',sortable:true,aggregate:'avg'},
        {field:'name',label:'Nome',visible:true,order:1,width:440,alignment:'left',format:'',sortable:true}
      ]}}),[mode]);
    return <div id="dashboard-host">{mounted&&<DashboardTable component={component} endpoint="dashboards/demo/draft/levels/main/components/sales" versionId="v1" parameters={parameters} token="simulated" enabled runId={runId} onRowDoubleClick={row=>{window.metrics.drill=row;}}/>}</div>;
  }
  createRoot(document.getElementById('root')).render(<StrictMode><MemoryRouter><Harness/></MemoryRouter></StrictMode>);
`;

async function button(page, text) {
  const found = await page.evaluateHandle(
    (label) =>
      [...document.querySelectorAll("button")].find(
        (element) => element.textContent.trim() === label,
      ),
    text,
  );
  const element = found.asElement();
  assert.ok(element, `Missing button ${text}`);
  await element.click();
  await found.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "dashboard-table-harness.tsx",
      loader: "tsx",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"' },
    write: false,
    logLevel: "warning",
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent(`<style>
      body{margin:0;font:14px sans-serif}#dashboard-host{height:480px;width:720px;display:flex;flex-direction:column}
      .flex{display:flex}.flex-col{flex-direction:column}.flex-1{flex:1 1 0%}.min-h-0{min-height:0}.shrink-0{flex-shrink:0}
      .overflow-auto{overflow:auto}.overflow-x-auto{overflow-x:auto}.flex-wrap{flex-wrap:wrap}.h-5{height:20px}
      table{border-collapse:collapse;width:100%}th,td{padding:8px 16px}thead{background:#eee}td>div{line-height:23px}
      tr{border-bottom:1px solid #ddd}button{padding:3px}input,select{max-width:150px} .rounded-lg{border-radius:8px}
    </style><div id="root"></div>`);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForFunction(() =>
      document.querySelector("table")?.textContent.includes("STORE-1-ROW-0"),
    );
    await page.click("tbody tr", { clickCount: 2 });
    assert.equal(
      await page.evaluate(() => window.metrics.drill?.id),
      0,
      "Virtualized rows must preserve drill navigation",
    );
    assert.ok(
      await page.evaluate(() => window.metrics.disposals >= 1),
      "StrictMode must exercise effect cleanup",
    );
    assert.ok(await page.$$eval("tr[data-index]", (rows) => rows.length < 32));
    const completed = () =>
      page.evaluate(
        () => window.metrics.requests.filter((item) => item.completed).length,
      );
    const viewport = ".rounded-lg.overflow-auto";

    // Discover >8 chunks via real scroll, forcing cache eviction without changing offsets.
    for (let index = 0; index < 12; index++) {
      const before = await completed();
      await page.$eval(viewport, (element) => {
        element.scrollTop = element.scrollHeight;
      });
      await page.waitForFunction(
        (count) =>
          window.metrics.requests.filter((item) => item.completed).length >
          count,
        {},
        before,
      );
      await page.waitForFunction(
        () => window.metrics.cache && !window.metrics.cache.loading,
      );
      assert.ok(
        await page.$$eval("tr[data-index]", (rows) => rows.length < 32),
      );
    }
    const cached = await page.evaluate(() => ({
      maxRows: window.metrics.maxRows,
      maxChunks: window.metrics.maxChunks,
      discovered: window.metrics.cache.count,
    }));
    assert.ok(cached.discovered >= 1200);
    assert.ok(cached.maxRows <= 800, JSON.stringify(cached));
    assert.ok(cached.maxChunks <= 8, JSON.stringify(cached));
    assert.match(
      await page.$eval("tfoot", (element) => element.textContent),
      /Média: 1,5/,
    );
    const firstFetches = await page.evaluate(
      () =>
        window.metrics.requests.filter((item) => item.body.offset === 0).length,
    );
    await page.$eval(viewport, (element) => {
      element.scrollTop = 0;
    });
    await page.waitForFunction(
      (count) =>
        window.metrics.requests.filter((item) => item.body.offset === 0)
          .length > count,
      {},
      firstFetches,
    );
    await page.waitForFunction(() =>
      document.querySelector("table")?.textContent.includes("STORE-1-ROW-0"),
    );
    assert.equal(await page.$eval(viewport, (element) => element.scrollTop), 0);

    // A late old transport response must never overwrite a new parameter dataset.
    await page.evaluate(() => {
      window.behavior.holdNext = true;
      window.behavior.ignoreAbort = true;
      window.harness.setParameters({ store: 2 });
    });
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) => item.held && item.body.parameters.store === 2,
      ),
    );
    await page.evaluate(() => window.harness.setParameters({ store: 3 }));
    await page.waitForFunction(() =>
      document.querySelector("table")?.textContent.includes("STORE-3-ROW-0"),
    );
    assert.ok(
      await page.evaluate(
        () =>
          window.metrics.requests.find(
            (item) => item.held && item.body.parameters.store === 2,
          ).aborted,
      ),
    );
    await page.evaluate(() => window.releaseHeld());
    await page.waitForFunction(
      () =>
        window.metrics.requests.find(
          (item) => item.held && item.body.parameters.store === 2,
        ).completed,
    );
    assert.doesNotMatch(
      await page.$eval("table", (element) => element.textContent),
      /STORE-2/,
    );

    // Backend sorting resets the dataset; it cannot merely sort cached rows locally.
    await page.click("th");
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) =>
          item.completed &&
          item.body.sort?.field === "id" &&
          item.body.sort.direction === "asc",
      ),
    );
    assert.equal(await page.$eval(viewport, (element) => element.scrollTop), 0);
    await page.click("th");
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) => item.completed && item.body.sort?.direction === "desc",
      ),
    );
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("99.999"),
    );

    await page.click('[aria-label="Filtrar Código"]');
    await page.waitForSelector('[data-distinct-viewport] input');
    await page.click('[data-distinct-viewport] input');
    await button(page, "Aplicar");
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) =>
          item.completed &&
          item.body.filters?.some(
            (filter) =>
              filter.field === "id" &&
              filter.operator === "notIn" &&
              filter.values[0] === 0,
          ),
      ),
    );
    // Transport deliberately returns id99999: the UI must not filter this into an empty local subset.
    assert.match(
      await page.$eval("tbody", (element) => element.textContent),
      /99\.999/,
    );
    await page.click('[aria-label="Filtrar Código"]');
    await page.waitForSelector('[data-distinct-viewport] input');
    await page.click('[role="dialog"] input[type="checkbox"]');
    await button(page, "Aplicar");
    await page.waitForFunction(
      () => window.metrics.cache && !window.metrics.cache.loading,
    );

    // Disposing a level/component cancels active requests.
    await page.evaluate(() => {
      window.behavior.holdNext = true;
      window.harness.setParameters({ store: 4 });
    });
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) => item.held && item.body.parameters.store === 4,
      ),
    );
    await page.evaluate(() => window.harness.setMounted(false));
    await page.waitForFunction(
      () =>
        window.metrics.requests.find(
          (item) => item.held && item.body.parameters.store === 4,
        ).aborted,
    );
    await page.evaluate(() => {
      window.harness.setMode("PAGINATED");
      window.harness.setParameters({ store: 5 });
      window.harness.setMounted(true);
    });
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) =>
          item.completed &&
          item.body.parameters.store === 5 &&
          item.body.limit === 20,
      ),
    );
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("STORE-5-ROW-19"),
    );
    await page.click("tbody tr", { clickCount: 2 });
    assert.equal(
      await page.evaluate(() => window.metrics.drill?.name),
      "STORE-5-ROW-0",
      "Paginated rows must preserve drill navigation",
    );
    assert.equal(await page.$$eval("tbody tr", (rows) => rows.length), 20);
    await page.evaluate(() => {
      window.behavior.failNext = true;
    });
    await button(page, "Próxima");
    await page.waitForSelector('[role="alert"]');
    assert.doesNotMatch(
      await page.$eval("tbody", (element) => element.textContent),
      /STORE-5-ROW-/,
    );
    await button(page, "Tentar novamente");
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) =>
          item.completed &&
          item.body.parameters.store === 5 &&
          item.body.offset === 20 &&
          item.body.limit === 20,
      ),
    );
    await page.waitForFunction(() =>
      document.querySelector("tbody")?.textContent.includes("STORE-5-ROW-39"),
    );
    assert.equal(
      await page.$$eval("tbody tr", (rows) => rows.length),
      20,
      "Server page must not be sliced again in the browser",
    );
    assert.match(
      await page.$eval("tfoot", (element) => element.textContent),
      /Média: 1,5/,
    );
    await page.select("select", "50");
    await page.waitForFunction(() =>
      window.metrics.requests.some(
        (item) =>
          item.completed &&
          item.body.parameters.store === 5 &&
          item.body.offset === 0 &&
          item.body.limit === 50,
      ),
    );
    await page.waitForFunction(
      () => document.querySelectorAll("tbody tr").length === 50,
    );
    const requests = await page.evaluate(() => window.metrics.requests);
    assert.ok(
      requests.every(
        (item) =>
          item.body.limit <= 100 &&
          item.body.expectedVersionId === "v1" &&
          (item.url.endsWith("/blocks") || item.url.endsWith("/distinct")),
      ),
    );
    assert.deepEqual(errors, []);
    console.info(
      `PASS DashboardTable integrated Chromium: ${requests.length} bounded requests, drill-down in continuous/paginated modes, StrictMode, virtual DOM, cache<=8 chunks/800 rows, reload after eviction, stale-response rejection, sorting, filters, parameters, unmount cancellation, server pagination.`,
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
