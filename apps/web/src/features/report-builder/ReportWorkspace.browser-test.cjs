// Real React/PDT layout and controls; HTTP is simulated, Monaco is replaced by
// a controlled textarea to exercise the query workflow without a CDN/network.
const assert = require("node:assert/strict");
const { build } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");
const {
  dashboardTestDocument,
} = require("../dashboard-builder/browser-test-support.cjs");

const harness = `
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '../../context/AuthContext';
import {NotificationsContext} from '../../context/NotificationsContext';
import Catalog from './ReportCatalogPage';
import Preview from './components/ReportPreviewPanel';
import Query from './components/ReportQueryModal';
import {reportBuilderApi as api} from './api';
window.requests=[];window.pending={};window.signals={};window.querySaved=null;
window.fetch=async()=>new Response('[]',{headers:{'Content-Type':'application/json'}});
let report={id:'sales',key:'sales',name:'Vendas',description:'Vendas por loja',dataSource:'PDT_CONNECT',active:true,controlAccess:true,publishedVersion:{id:'pub',version:2},draftVersion:{id:'draft',version:3,revision:1}};
api.list=async()=>[report];
api.update=async(_,id,body)=>{window.requests.push({action:'update',body});report={...report,...body};return report};
api.create=async(_,body)=>{window.requests.push({action:'create',body});return report};
api.detectFields=async(_,id,body,signal)=>{window.signals.fields=signal;window.requests.push({action:'fields',body});return new Promise(resolve=>window.pending.fields=()=>resolve({fields:[{name:'amount',type:'DECIMAL',pgTypeId:1700,label:'amount',visible:true}]}))};
api.sample=async()=>({fields:[{name:'amount'}],rows:[]});
api.validateQuery=async()=>({parameterNames:['store']});
const parameters=[{id:'active',name:'active',label:'Ativo',type:'boolean',defaultValue:'false'}, {id:'store',name:'store',label:'Loja',type:'select',source:'DATA_DICTIONARY'}, {id:'kind',name:'kind',label:'Tipo',type:'select',source:'DATA_DICTIONARY'}, {id:'note',name:'note',label:'Observação',type:'text',defaultValue:'inicial'}];
let failOptions=true;
const loadOptions=async(parameter,signal)=>{window.signals[parameter.name]=signal;if(parameter.name==='store'&&failOptions){failOptions=false;throw Error('Opções indisponíveis');}return [{value:1,label:parameter.name==='store'?'Loja 1':'Tipo 1'}]};
const preview=async(values,signal)=>{window.requests.push({action:'preview',values});window.signals.preview=signal;return new Promise(resolve=>window.pending.preview=()=>resolve({rowCount:1,version:{version:2},rendered:{pageCount:1,html:'<h1>Resultado seguro</h1><script>parent.hacked=true</script>'}}))};
const pdf=async()=>{window.requests.push({action:'pdf'});throw Error('PDF indisponível')};
const document={sqlText:'select amount from sales',parameters:[{id:'store',name:'store',label:'Loja',type:'integer'}],fields:[{name:'amount',label:'Valor',type:'DECIMAL',format:'0.00',visible:false}],variables:[{id:'total',name:'total',label:'Total',calculation:'sum'}]};
const notifications={items:[],unreadCount:0,lastEventAt:0,loading:false,error:null,fetchPage:async()=>({items:[],totalPages:1,page:1}),markAllRead:async()=>{}};
function App(){const [mode,setMode]=useState('catalog');const [tick,bump]=useState(0);window.setMode=setMode;window.rerender=()=>bump(v=>v+1);return mode==='catalog'?<Catalog/>:mode==='preview'?<div className='h-full p-2'><Preview parameters={parameters.map(p=>({...p}))} initialValues={{}} loadOptions={loadOptions} onPreview={preview} onPdf={pdf}/><span hidden>{tick}</span></div>:mode==='query'?<Query open reportId='sales' token='test' document={document} onSave={(sql,fields)=>window.querySaved={sql,fields}} onClose={()=>setMode('closed')}/>:<p>Fechado</p>}
createRoot(globalThis.document.getElementById('root')).render(<AuthContext.Provider value={{token:'test',userId:0,user:null,permissions:[],isAuthenticated:true,logout:()=>{}}}><NotificationsContext.Provider value={notifications}><MemoryRouter><App/></MemoryRouter></NotificationsContext.Provider></AuthContext.Provider>);
`;

async function clickText(page, text) {
  const button = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll("button")].find(
        (node) => node.textContent.trim() === text && !node.disabled,
      ),
    text,
  );
  assert.ok(button.asElement(), `Enabled button missing: ${text}`);
  await button.asElement().click();
  await button.dispose();
}
async function input(page, selector, value) {
  await page.focus(selector);
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  if (value) await page.type(selector, value);
}
async function main() {
  const bundle = await build({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "workspace-harness.tsx",
      loader: "tsx",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
    loader: { ".svg": "dataurl", ".png": "dataurl", ".gif": "dataurl" },
    define: {
      "process.env.NODE_ENV": '"development"',
      "import.meta.env": "{}",
    },
    write: false,
    logLevel: "warning",
    plugins: [
      {
        name: "monaco-test",
        setup(builder) {
          builder.onResolve({ filter: /^@monaco-editor\/react$/ }, () => ({
            path: "monaco",
            namespace: "test",
          }));
          builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents: `import React from 'react'; export default function Editor({value,onChange}){return React.createElement('textarea',{'aria-label':'SQL',value,onChange:e=>onChange(e.target.value),style:{width:'100%',height:'100%'}})}`,
            loader: "js",
            resolveDir: __dirname,
          }));
        },
      },
    ],
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    await page.setViewport({ width: 1366, height: 900 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent(
      await dashboardTestDocument("#root{height:100vh;margin:0}"),
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector("table tbody tr");
    assert.equal(
      await page.$$eval("h1", (nodes) => nodes.length),
      1,
      "One page title",
    );
    await page.click('[aria-label="Editar Vendas"]');
    await page.waitForSelector('[role="dialog"]');
    await input(page, '[aria-label="Nome"]', "Vendas atualizadas");
    await clickText(page, "Cancelar");
    assert.equal(
      await page.evaluate(() => window.requests.length),
      0,
      "Cancel must not mutate",
    );
    await page.click('[aria-label="Editar Vendas"]');
    await input(page, '[aria-label="Nome"]', "Vendas atualizadas");
    await clickText(page, "Salvar");
    await page.waitForFunction(
      () => !document.querySelector('[role="dialog"]'),
    );
    assert.equal(
      await page.evaluate(() => window.requests[0].body.name),
      "Vendas atualizadas",
    );
    assert.equal(
      await page.evaluate(() => window.requests[0].body.controlAccess),
      true,
    );

    await page.evaluate(() => window.setMode("preview"));
    await page.waitForSelector('[data-testid="report-preview"]');
    await page.waitForFunction(() =>
      document.body.textContent.includes("Opções indisponíveis"),
    );
    assert.equal(
      await page.$eval('input[type="checkbox"]', (node) => node.checked),
      false,
      "String false is false",
    );
    assert.ok(await page.$eval("select:nth-of-type(1)", () => true));
    assert.equal(
      await page.$$eval("option", (nodes) =>
        nodes.some((node) => node.textContent === "Tipo 1"),
      ),
      true,
      "One failed lookup must not erase another",
    );
    await clickText(page, "Tentar novamente");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("option")].some(
        (node) => node.textContent === "Loja 1",
      ),
    );
    await input(page, 'input[type="text"]', "valor alterado");
    await page.evaluate(() => window.rerender());
    await page.waitForFunction(
      () =>
        document.querySelector('input[type="text"]')?.value ===
        "valor alterado",
    );
    await clickText(page, "Gerar prévia");
    assert.equal(
      await page.$eval('input[type="text"]', (node) => node.disabled),
      true,
    );
    await page.evaluate(() => window.pending.preview());
    await page.waitForSelector("iframe");
    assert.equal(
      await page.$eval("iframe", (node) => node.getAttribute("sandbox")),
      "",
    );
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    await page.evaluate(() => window.rerender());
    assert.equal(
      await page.$$eval("iframe", (nodes) => nodes.length),
      1,
      "Equivalent props must preserve preview",
    );
    await input(page, 'input[type="text"]', "outro");
    assert.equal(
      await page.$$eval("iframe", (nodes) => nodes.length),
      0,
      "Parameter change invalidates old preview",
    );
    await clickText(page, "PDF");
    await page.waitForFunction(() =>
      document.body.textContent.includes("PDF indisponível"),
    );
    await clickText(page, "Gerar prévia");
    await page.evaluate(() => window.setMode("query"));
    await page.waitForSelector('[aria-label="SQL"]');
    assert.equal(
      await page.evaluate(() => window.signals.preview.aborted),
      true,
    );
    await page.evaluate(() => window.pending.preview());
    assert.equal(await page.$$eval("iframe", (nodes) => nodes.length), 0);

    await input(
      page,
      '[aria-label="SQL"]',
      "select amount from sales where store=:store",
    );
    await clickText(page, "Detectar Fields");
    await input(
      page,
      '[aria-label="SQL"]',
      "select amount from sales where store=:store order by amount",
    );
    assert.equal(
      await page.evaluate(() => window.signals.fields.aborted),
      true,
    );
    await page.evaluate(() => window.pending.fields());
    assert.equal(
      await page.$$eval(
        "button",
        (nodes) =>
          nodes.find((node) => node.textContent.trim() === "Salvar Query")
            .disabled,
      ),
      true,
      "Old fields must not validate changed SQL",
    );
    await clickText(page, "Detectar Fields");
    await page.evaluate(() => window.pending.fields());
    await page.waitForFunction(() =>
      [...document.querySelectorAll("button")].some(
        (node) => node.textContent.trim() === "Salvar Query" && !node.disabled,
      ),
    );
    await clickText(page, "Executar amostra");
    await page.waitForFunction(() =>
      document.body.textContent.includes("A consulta não retornou registros."),
    );
    await clickText(page, "Salvar Query");
    const saved = await page.evaluate(() => window.querySaved);
    assert.equal(saved.fields[0].label, "Valor");
    assert.equal(saved.fields[0].format, "0.00");
    assert.equal(saved.fields[0].visible, false);
    assert.equal(saved.fields[0].pgTypeId, 1700);
    assert.deepEqual(errors, []);
    console.log(
      "PASS report catalog, preview, lookup isolation, typed boolean, stable state, cancellation, sandbox, PDF errors, query metadata and stale detection",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
