// Real Layout, catalog, editor, dialogs and shared table; isolated mocked transport.
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");
const { dashboardTestDocument } = require("./browser-test-support.cjs");

const harness = `
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { NotificationsContext } from "../../context/NotificationsContext";
import Catalog from "./DashboardCatalogPage";
import Editor from "./DashboardEditorPage";
const dashboard={id:"dashboard",key:"sales",name:"Vendas",description:"",dataSource:"PDT_CONNECT",active:true,controlAccess:true};
let definition={dashboard,version:{id:"draft-v1",version:1,revision:1,status:"DRAFT",parameters:[],levels:[{key:"main",name:"Principal",sortOrder:0,arguments:[],components:[]}]}};
let launchers=[{id:"launcher",label:"Vendas da loja",parentMenuKey:"settings",iconKey:"analytics",sortOrder:3,enabled:true,keywords:["vendas"],parameterPreset:{store:1}}];
let sections=[];
window.requests=[]; window.menuChanges=0;
window.addEventListener("dashboard-launchers:changed",()=>window.menuChanges++);
window.fetch=async(url,init={})=>{
 const path=String(url); const method=init.method || "GET";
 const body=init.body?JSON.parse(init.body):null; window.requests.push({path,method,body});
 let result=[];
 if(path.endsWith("/dashboards")) result=method==="POST"?{...dashboard,...body}:[dashboard];
 if(path.endsWith("/dashboards/dashboard")) { if(body) Object.assign(dashboard,body); result=dashboard; }
 if(path.endsWith("/draft")) { if(body) definition={dashboard,version:{...definition.version,...body,revision:definition.version.revision+1}}; result=definition; }
 if(path.endsWith("/launchers")) result=launchers;
 if(path.endsWith("/launcher-menu/sections")) {
   if(method==="POST") { const section={id:"section-new",key:"menu-section:new",...body}; sections.push(section); result=section; }
   else result=sections;
 }
 if(path.endsWith("/launchers/launcher")){ if(method==="DELETE") launchers=[]; else if(body) launchers=launchers.map(l=>({...l,...body})); result=launchers[0]??{}; }
 return new Response(JSON.stringify(result),{status:200,headers:{"Content-Type":"application/json"}});
};
const notifications={items:[],unreadCount:0,lastEventAt:0,loading:false,error:null,fetchPage:async()=>({items:[],totalPages:1,page:1}),markAllRead:async()=>{}};
createRoot(document.getElementById("root")).render(
 <AuthContext.Provider value={{token:"test",userId:0,user:null,permissions:[],isAuthenticated:true,logout:()=>{}}}>
 <NotificationsContext.Provider value={notifications}><MemoryRouter initialEntries={["/configuracoes/dashboards"]}>
 <Routes><Route path="/configuracoes/dashboards" element={<Catalog/>}/><Route path="/configuracoes/dashboards/:id/editor" element={<Editor/>}/></Routes>
 </MemoryRouter></NotificationsContext.Provider></AuthContext.Provider>);
`;

async function button(page, label) {
  const handle = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === text && !b.disabled,
      ),
    label,
  );
  assert.ok(handle.asElement(), `Missing button: ${label}`);
  await handle.asElement().click();
  await handle.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "dashboard-admin-harness.tsx",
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
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width: 1366, height: 768 });
    await page.setContent(
      await dashboardTestDocument("#root{height:100vh;margin:0}"),
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector('[aria-label="Editar Vendas"]');
    assert.equal(await page.$$eval("h1", (nodes) => nodes.length), 1);
    assert.equal(await page.$("[role=dialog]"), null);
    await button(page, "Novo dashboard");
    await page.waitForSelector("[role=dialog] input[aria-label=Nome]");
    await page.type("[aria-label=Nome]", "Cancelado");
    await button(page, "Cancelar");
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    assert.equal(
      await page.evaluate(
        () => window.requests.filter((r) => r.method === "POST").length,
      ),
      0,
    );
    await button(page, "Novo dashboard");
    await page.waitForSelector("[role=dialog] input[aria-label=Nome]");
    assert.equal(await page.$eval("[aria-label=Nome]", (n) => n.value), "");
    await page.type("[aria-label=Nome]", "Vendas");
    await page.type("[aria-label=Chave]", "sales");
    await page.select("[aria-label=Fonte]", "PDT_CONNECT");
    await button(page, "Criar");
    await page.waitForSelector('[aria-label="Designer do dashboard"]');
    assert.ok(
      (await page.$eval("[data-dashboard-canvas]", (n) => n.clientWidth)) >
        1150,
    );
    assert.equal(await page.$("[role=dialog]"), null);
    await button(page, "Configurações");
    await page.waitForSelector("[role=dialog]");
    await button(page, "Adicionar parâmetro");
    await page.waitForFunction(
      () => document.querySelectorAll("[role=dialog]").length === 2,
    );
    // The nested metadata dialog is usable without escaping/closing its parent.
    assert.equal(
      await page.$eval(
        '[aria-label="Fechar Configurações e parâmetros"]',
        (n) => n.disabled,
      ),
      true,
    );
    await button(page, "Cancelar");
    await page.waitForFunction(
      () => document.querySelectorAll("[role=dialog]").length === 1,
    );
    await button(page, "Salvar rascunho");
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    assert.ok(
      await page.evaluate(() =>
        window.requests.some(
          (r) => r.path.endsWith("/draft") && r.method === "PATCH",
        ),
      ),
    );
    await button(page, "Launchers");
    await page.waitForSelector('[aria-label="Editar Vendas da loja"]');
    assert.equal(
      await page.$("[role=dialog] input"),
      null,
      "list must not render the form below it",
    );
    await page.click('[aria-label="Editar Vendas da loja"]');
    await page.waitForSelector('[aria-label="Nome no menu"]');
    await button(page, "Organizar menu");
    await page.waitForSelector('[aria-label="Fechar Seções do menu"]');
    await button(page, "Nova seção");
    await page.type('[aria-label="Nome da seção"]', "Vendas");
    await page.select('[aria-label="Dentro de"]', "settings.registration");
    await button(page, "Salvar seção");
    await page.waitForFunction(() => document.querySelector('[aria-label="Destino no menu"]')?.value === "menu-section:new");
    await page.click('[aria-label="Fechar Seções do menu"]');
    await page.waitForFunction(() => !document.querySelector('[aria-label="Fechar Seções do menu"]'));
    await page.type('[aria-label="Nome no menu"]', " atualizado");
    await button(page, "Salvar Launcher");
    await page.waitForSelector(
      '[aria-label="Editar Vendas da loja atualizado"]',
    );
    const patch = await page.evaluate(
      () =>
        window.requests.find(
          (r) => r.path.endsWith("/launchers/launcher") && r.body?.label,
        ).body,
    );
    assert.deepEqual(patch.parameterPreset, { store: 1 });
    assert.deepEqual(patch.keywords, ["vendas"]);
    assert.equal(patch.parentMenuKey, "menu-section:new");
    assert.equal(await page.evaluate(() => window.requests.find((r) => r.path.endsWith("/launcher-menu/sections") && r.method === "POST")?.body?.parentMenuKey), "settings.registration");
    await page.click('[aria-label="Desativar Vendas da loja atualizado"]');
    await page.waitForSelector(
      '[aria-label="Ativar Vendas da loja atualizado"]',
    );
    await page.click('[aria-label="Excluir Vendas da loja atualizado"]');
    assert.equal(
      await page.$$eval("[role=dialog]", (nodes) => nodes.length),
      1,
      "delete confirmation must stay in the current dialog",
    );
    await button(page, "Cancelar");
    await page.waitForSelector(
      '[aria-label="Excluir Vendas da loja atualizado"]',
    );
    assert.equal(
      await page.evaluate(
        () => window.requests.filter((r) => r.method === "DELETE").length,
      ),
      0,
    );
    await page.click('[aria-label="Fechar Launchers"]');
    await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
    await button(page, "Prévia");
    await page.waitForSelector('[data-testid="dashboard-runtime"]');
    const previewWidth = await page.$eval(
      "[role=dialog]",
      (n) => n.getBoundingClientRect().width,
    );
    assert.ok(previewWidth > 1300);
    assert.deepEqual(errors, []);
    console.info(
      "PASS Dashboard admin: actual Layout, full-height catalog/designer, create modal/cancel, metadata nested dialog, save DRAFT, launcher edit/toggle/delete confirmation preserving presets, full-size Preview.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
