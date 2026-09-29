// Isolated browser regressions with the real PDT controls/dialogs and mocked transport.
// Run from apps/web: node src/features/report-builder/ReportSchedulesLaunchers.browser-test.cjs
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");
const {
  dashboardTestDocument,
} = require("../dashboard-builder/browser-test-support.cjs");

const harness = `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '../../context/AuthContext';
import {NotificationsContext} from '../../context/NotificationsContext';
import Schedules from './ReportEmailSchedulesPage';
import Launchers from './components/ReportLaunchersDialog';
import {reportEmailSchedulesApi as schedulesApi, reportLaunchersApi as launchersApi} from './api';
const report={id:'report-a',key:'sales',name:'Vendas',publishedVersion:{id:'published',version:1}};
const schedule={id:'schedule',reportId:'report-a',report,subjectTemplate:'Assunto original',bodyTemplate:'Texto original',
 parameterValues:{date:{mode:'DAYS_AGO',days:7}},recipients:[{userId:1,user:{id:1,name:'Ana',email:'ana@example.test'}}],
 codeJob:{name:'Vendas semanais',description:'Descrição',enabled:true,notificarSucesso:true,notificarFalha:true,scheduleType:'CRON',
 weeklyWeekday:2,weeklyTime:'08:30',timezone:'America/Sao_Paulo',maxAttempts:4,retryDelaySeconds:120}};
let launchers=[{id:'launcher',label:'Vendas da loja',description:'Descrição',parentMenuKey:'settings.reports',iconKey:'assessment',sortOrder:3,enabled:true,keywords:['vendas','loja'],parameterPreset:{store:7}}];
let sections=[];
window.requests=[]; window.pending={}; window.signals={}; window.menuChanges=0;
window.fetch=async(url,init={})=>{
 const path=String(url);const method=init.method||'GET';let result=[];
 if(path.endsWith('/launcher-menu/sections')){
  if(method==='POST'){const body=JSON.parse(init.body);result={id:'section-new',key:'menu-section:reports',...body};sections.push(result)}
  else result=sections;
 }
 return new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json'}});
};
window.addEventListener('report-launchers:changed',()=>window.menuChanges++);
const record=(operation,body)=>window.requests.push({operation,body});
schedulesApi.list=async()=>{record('list');if(window.listFails)throw Error('Falha de listagem');return [schedule]};
schedulesApi.reports=async()=>[{id:'report-a',key:'sales',name:'Vendas'},{id:'report-b',key:'stock',name:'Estoque'}];
schedulesApi.recipients=async()=>[{id:1,name:'Ana',email:'ana@example.test'}];
schedulesApi.definition=async(_,id,signal)=>{
 record('definition',id); window.signals[id]=signal;
 if(window.definitionFails)throw Error('Falha ao carregar parâmetros');
 const data={parameters:[{name:'date',label:id==='report-b'?'Data do estoque':'Data das vendas',type:'date',defaultValue:'2026-09-01'}]};
 if(window.deferDefinitions)return new Promise(resolve=>window.pending[id]=()=>resolve(data));
 return data;
};
schedulesApi.options=async()=>[];
schedulesApi.preview=async(_,body,signal)=>{record('preview',body); window.signals.preview=signal;
 const result={subject:body.subjectTemplate,body:body.bodyTemplate,recipients:[{email:'ana@example.test'}],attachmentName:'vendas.pdf'};
 return new Promise(resolve=>window.pending.preview=()=>resolve(result));
};
schedulesApi.update=async(_,id,body)=>{record('schedule-update',body);Object.assign(schedule,body);return schedule};
schedulesApi.create=async(_,body)=>{record('schedule-create',body);return schedule};
schedulesApi.remove=async()=>{record('schedule-remove')};
schedulesApi.runNow=async()=>{record('schedule-run');return new Promise(resolve=>window.pending.run=resolve)};
launchersApi.list=async(_,id,signal)=>{record('launcher-list',id);window.signals.launchers=signal;return launchers};
launchersApi.update=async(_,id,launcherId,body)=>{record('launcher-update',body);launchers=launchers.map(item=>({...item,...body}));return launchers[0]};
launchersApi.create=async(_,id,body)=>{record('launcher-create',body);return body};
launchersApi.remove=async()=>{record('launcher-remove');return new Promise(resolve=>window.pending.remove=()=>{launchers=[];resolve({})})};
const notifications={items:[],unreadCount:0,lastEventAt:0,loading:false,error:null,fetchPage:async()=>({items:[],totalPages:1,page:1}),markAllRead:async()=>{}};
function App(){const [mode,setMode]=useState('schedules');window.setMode=setMode;return mode==='schedules'?<Schedules/>:mode==='launchers'?<Launchers report={report} token="test" onClose={()=>setMode('closed')}/>:<p>Fechado</p>}
createRoot(document.getElementById('root')).render(<AuthContext.Provider value={{token:'test',userId:0,user:null,permissions:[],isAuthenticated:true,logout:()=>{}}}>
 <NotificationsContext.Provider value={notifications}><MemoryRouter><App/></MemoryRouter></NotificationsContext.Provider></AuthContext.Provider>);
`;

async function button(page, label) {
  const handle = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll("button")].find(
        (element) => element.textContent.trim() === text && !element.disabled,
      ),
    label,
  );
  assert.ok(handle.asElement(), `Missing enabled button: ${label}`);
  await handle.asElement().click();
  await handle.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "schedules-launchers-harness.tsx",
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
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    await page.setViewport({ width: 1366, height: 900 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("dialog", async (dialog) => {
      errors.push(`Unexpected native dialog: ${dialog.message()}`);
      await dialog.dismiss();
    });
    await page.setContent(
      await dashboardTestDocument("#root{height:100vh;margin:0}"),
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector("table tbody tr");
    assert.equal(await page.$$eval("h1", (nodes) => nodes.length), 1);
    await button(page, "Editar");
    await page.waitForSelector('[aria-label="Nome do agendamento"]');
    await page.waitForFunction(() =>
      document.body.textContent.includes("Data das vendas"),
    );
    assert.equal(
      await page.$eval('[aria-label="Dias"]', (element) => element.value),
      "7",
    );
    await page.type('[aria-label="Nome do agendamento"]', " atualizado");
    await button(page, "Salvar");
    await page.waitForFunction(
      () => !document.querySelector('[role="dialog"]'),
    );
    const scheduleBody = await page.evaluate(
      () =>
        window.requests.find((item) => item.operation === "schedule-update")
          .body,
    );
    assert.deepEqual(scheduleBody.parameterValues, {
      date: { mode: "DAYS_AGO", days: 7 },
    });
    assert.deepEqual(scheduleBody.weeklyAt, {
      weekday: 2,
      time: "08:30",
      timezone: "America/Sao_Paulo",
    });
    assert.equal(scheduleBody.maxAttempts, 4);
    assert.equal(scheduleBody.retryDelaySeconds, 120);
    assert.equal(scheduleBody.notificarSucesso, true);
    assert.equal(scheduleBody.notificarFalha, true);
    assert.deepEqual(scheduleBody.recipientUserIds, [1]);

    // Ignore transport cancellation deliberately: the UI must still reject late responses.
    await page.evaluate(() => {
      window.deferDefinitions = true;
    });
    await button(page, "Novo agendamento");
    await page.waitForFunction(
      () =>
        document.querySelector('[aria-label="Relatório publicado"]')?.options
          .length === 3,
    );
    await page.select('[aria-label="Relatório publicado"]', "report-a");
    await page.waitForFunction(() => Boolean(window.pending["report-a"]));
    await page.select('[aria-label="Relatório publicado"]', "report-b");
    await page.waitForFunction(() => Boolean(window.pending["report-b"]));
    assert.equal(
      await page.evaluate(() => window.signals["report-a"].aborted),
      true,
    );
    await page.evaluate(() => {
      window.pending["report-b"]();
    });
    await page.waitForFunction(() =>
      document.body.textContent.includes("Data do estoque"),
    );
    await page.evaluate(() => {
      window.pending["report-a"]();
    });
    assert.equal(
      await page.$eval(
        '[aria-label="Relatório publicado"]',
        (element) => element.value,
      ),
      "report-b",
    );
    assert.equal(
      await page.evaluate(() =>
        document.body.textContent.includes("Data das vendas"),
      ),
      false,
    );
    await page.select('[aria-label="Relatório publicado"]', "");
    await page.waitForFunction(
      () => !document.body.textContent.includes("Data do estoque"),
    );
    assert.equal(
      await page.evaluate(
        () =>
          [...document.querySelectorAll("button")].find(
            (element) => element.textContent.trim() === "Salvar",
          ).disabled,
      ),
      true,
    );
    await button(page, "Cancelar");
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((item) => item.operation === "schedule-create")
            .length,
      ),
      0,
    );

    await page.evaluate(() => {
      window.deferDefinitions = false;
      window.definitionFails = true;
    });
    await button(page, "Editar");
    await page.waitForFunction(() =>
      document.body.textContent.includes("Falha ao carregar parâmetros"),
    );
    assert.equal(
      await page.evaluate(
        () =>
          [...document.querySelectorAll("button")].find(
            (element) => element.textContent.trim() === "Salvar",
          ).disabled,
      ),
      true,
    );
    await page.evaluate(() => {
      window.definitionFails = false;
    });
    await button(page, "Tentar novamente");
    await page.waitForFunction(() =>
      document.body.textContent.includes("Data das vendas"),
    );
    await button(page, "Prévia");
    await page.waitForFunction(() => Boolean(window.pending.preview));
    await page.type('[aria-label="Assunto"]', " alterado");
    assert.equal(
      await page.evaluate(() => window.signals.preview.aborted),
      true,
    );
    await page.evaluate(() => window.pending.preview());
    assert.equal(
      await page.evaluate(() =>
        document.body.textContent.includes("vendas.pdf"),
      ),
      false,
    );
    await button(page, "Cancelar");
    await button(page, "Executar");
    await page.waitForFunction(() => Boolean(window.pending.run));
    assert.equal(
      await page.evaluate(
        () =>
          [...document.querySelectorAll("button")].find(
            (element) => element.textContent.trim() === "Executando...",
          ).disabled,
      ),
      true,
    );
    await page.evaluate(() => window.pending.run());
    await page.waitForFunction(
      () => !document.body.textContent.includes("Executando..."),
    );
    await button(page, "Excluir");
    await page.waitForSelector('[aria-label="Fechar Excluir agendamento"]');
    await button(page, "Cancelar");
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((item) => item.operation === "schedule-remove")
            .length,
      ),
      0,
    );

    await page.evaluate(() => window.setMode("launchers"));
    await page.waitForSelector('[aria-label="Editar Vendas da loja"]');
    assert.equal(
      await page.$('[role="dialog"] input'),
      null,
      "Launcher form must only open on demand",
    );
    await page.click('[aria-label="Editar Vendas da loja"]');
    await page.waitForSelector('[aria-label="Nome no menu"]');
    await button(page, "Organizar menu");
    await button(page, "Nova seção");
    await page.type('[aria-label="Nome da seção"]', "Relatórios Gerais");
    await page.select('[aria-label="Dentro de"]', "");
    await button(page, "Salvar seção");
    await page.waitForFunction(() => document.querySelector('[aria-label="Destino no menu"]')?.value === "menu-section:reports");
    await page.click('[aria-label="Fechar Seções do menu"]');
    assert.equal(
      await page.$eval(
        '[aria-label="Fechar Launchers · Vendas"]',
        (element) => element.disabled,
      ),
      true,
    );
    await page.type('[aria-label="Nome no menu"]', " atualizado");
    await button(page, "Salvar Launcher");
    await page.waitForSelector(
      '[aria-label="Editar Vendas da loja atualizado"]',
    );
    const launcherBody = await page.evaluate(
      () =>
        window.requests.find((item) => item.operation === "launcher-update")
          .body,
    );
    assert.deepEqual(launcherBody.parameterPreset, { store: 7 });
    assert.deepEqual(launcherBody.keywords, ["vendas", "loja"]);
    assert.equal(launcherBody.sortOrder, 3);
    assert.equal(launcherBody.parentMenuKey, "menu-section:reports");
    await page.click('[aria-label="Desativar Vendas da loja atualizado"]');
    await page.waitForSelector(
      '[aria-label="Ativar Vendas da loja atualizado"]',
    );
    await page.click('[aria-label="Excluir Vendas da loja atualizado"]');
    await page.waitForSelector('[aria-label="Fechar Excluir Launcher"]');
    await button(page, "Cancelar");
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((item) => item.operation === "launcher-remove")
            .length,
      ),
      0,
    );
    await page.click('[aria-label="Excluir Vendas da loja atualizado"]');
    await button(page, "Excluir");
    await page.waitForFunction(() => Boolean(window.pending.remove));
    await page.keyboard.press("Escape");
    assert.equal(
      await page.$eval(
        '[aria-label="Fechar Excluir Launcher"]',
        (element) => element.disabled,
      ),
      true,
    );
    await page.evaluate(() => window.pending.remove());
    await page.waitForFunction(() =>
      document.body.textContent.includes(
        "Este relatório ainda não possui Launchers.",
      ),
    );
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((item) => item.operation === "launcher-remove")
            .length,
      ),
      1,
    );
    assert.equal(await page.evaluate(() => window.menuChanges), 3);
    assert.deepEqual(errors, []);
    console.info(
      "PASS schedules/launchers: real Layout, shared tables and modal forms; scheduler config and launcher presets preserved; report-definition and preview races; definition retry; busy run/delete guards; cancellation without writes; no native dialogs.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
