// Run from apps/web: node src/pages/configuracoes/data-dictionary/DataDictionaryPage.browser-test.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");
const postcss = require("postcss");
const tailwind = require("@tailwindcss/postcss");
const puppeteer = require("../../../../../api/node_modules/puppeteer");

const harness = `
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Page from "./DataDictionaryPage";
const entity={id:1,label:"Produto",source:"PDT_CONNECT",schemaName:"public",objectName:"produto",objectType:"TABLE",active:true,fields:[],sourceRelations:[],targetRelations:[]};
const other={...entity,id:2,label:"Loja",objectName:"loja"};
window.requests=[]; window.statusState="error"; window.statusDelay=0; window.statusFail=false; window.abortedStatus=0; window.abortedDetail=0; window.canMaintain=true;
window.fetch=async (url,init={})=>{
 const path=String(url); window.requests.push({path,method:init.method||"GET"});
 let result=entity; let code=200;
 if(path.endsWith("/entities")) result=[entity,other];
 if(path.endsWith("/entities/2")) { await new Promise(r=>setTimeout(r,250)); if(init.signal?.aborted) window.abortedDetail++; result=other; }
 if(path.endsWith("/sync/status")) {
  result={state:window.statusState,lastStartedAt:null,lastFinishedAt:null,...(window.statusState==="error"?{error:"Falha de bootstrap. Verifique o banco e tente novamente."}:{})};
  code=window.statusFail?503:200;
  await new Promise(r=>setTimeout(r,window.statusDelay));
  if(init.signal?.aborted) window.abortedStatus++;
 }
 if(path.endsWith("/sync/pdt-connect")){window.statusState="success"; result={state:"success",lastStartedAt:null,lastFinishedAt:null};}
 return new Response(JSON.stringify(result),{status:code,headers:{"Content-Type":"application/json"}});
};
const root=createRoot(document.getElementById("root")); let mount=0;
window.mountDictionary=()=>root.render(<MemoryRouter key={++mount}><Page/></MemoryRouter>);
window.unmountDictionary=()=>root.render(null);
window.mountDictionary();
`;

async function main() {
  const bundle = await build({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: "page-harness.tsx", loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' }, write: false, logLevel: "warning",
    plugins: [{ name: "app-shell-fixture", setup(builder) {
      builder.onResolve({filter: /components\/Layout$/}, () => ({path:"layout",namespace:"fixture"}));
      builder.onResolve({filter: /hooks\/useAuth$/}, () => ({path:"auth",namespace:"fixture"}));
      builder.onLoad({filter: /.*/,namespace:"fixture"}, (args) => ({loader:"tsx",resolveDir:__dirname,contents:args.path==="auth"
        ? 'export const useAuth=()=>({token:"test",userId:window.canMaintain?0:1,permissions:[]});'
        : 'import React from "react"; export default function Layout({title,children}){return <div className="h-screen flex flex-col text-white"><h1 className="h-12 shrink-0 text-black">{title}</h1><div className="min-h-0 flex-1 overflow-auto p-2">{children}</div></div>;}' }));
    }}],
  });
  const cssFile=path.resolve(__dirname,"../../../index.css");
  const css=await postcss([tailwind({base:path.resolve(__dirname,"../../../..")})]).process(readFileSync(cssFile,"utf8"),{from:cssFile});
  const browser=await puppeteer.launch({headless:true});
  try {
    const page=await browser.newPage();
    await page.setViewport({width:1366,height:768});
    const errors=[]; page.on("pageerror",error=>errors.push(error.message));
    await page.setContent('<div id="root"></div>');
    await page.addStyleTag({content:css.css});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const click=async(label)=>page.evaluate(text=>{
      const button=[...document.querySelectorAll("button")].find(node=>node.textContent.trim()===text);
      if(!button||button.disabled) throw new Error("Button unavailable: "+text);
      button.click();
    },label);
    await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes("Falha de bootstrap"));
    assert.equal(await page.$$eval("h1",nodes=>nodes.length),1);
    const dimensions=await page.$eval('[data-testid="dictionary-workspace"]',node=>({bottom:node.getBoundingClientRect().bottom, height:node.getBoundingClientRect().height, color:getComputedStyle(node).color, viewport:innerHeight}));
    assert.ok(dimensions.height>600); assert.ok(dimensions.bottom<=dimensions.viewport); assert.notEqual(dimensions.color,"rgb(255, 255, 255)");
    await click("Tentar sincronizar PDT");
    await page.waitForFunction(()=>!document.querySelector('[role="alert"]')&&window.requests.filter(r=>r.path.endsWith("/entities")).length>=2);

    // A slow initial status response must not replace the result of an explicit retry.
    await page.evaluate(()=>{window.statusState="error";window.statusDelay=400;window.requests=[];window.mountDictionary();});
    await page.waitForFunction(()=>window.requests.some(r=>r.path.endsWith("/sync/status")));
    await click("Sincronizar PDT");
    await page.waitForFunction(()=>window.abortedStatus>0);
    await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Sincronizar PDT"&&!b.disabled));
    assert.equal(await page.$('[role="alert"]'),null);

    // Poll while the bootstrap is running; refresh the catalog once it finishes.
    await page.evaluate(()=>{window.statusState="running";window.statusDelay=0;window.requests=[];window.mountDictionary();});
    await page.waitForFunction(()=>document.body.textContent.includes("Sincronizando PDT_CONNECT..."));
    assert.equal(await page.$$eval("button",nodes=>nodes.find(n=>n.textContent.trim()==="Sincronizando...").disabled),true);
    await page.evaluate(()=>{window.statusState="success";});
    await page.waitForFunction(()=>window.requests.filter(r=>r.path.endsWith("/entities")).length>=2);
    await page.waitForFunction(()=>!document.body.textContent.includes("Sincronizando PDT_CONNECT..."));

    // Switching entities aborts the obsolete detail request, even if a server still responds.
    await page.waitForSelector('main h2');
    await page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes("Loja")).click());
    await page.waitForFunction(()=>window.requests.some(r=>r.path.endsWith("/entities/2")));
    await page.evaluate(()=>[...document.querySelectorAll('aside button')].find(b=>b.textContent.includes("Produto")).click());
    await page.waitForFunction(()=>window.abortedDetail>0);
    assert.equal(await page.$eval("main h2",n=>n.textContent),"Produto");

    // Failed status reads remain actionable without blocking catalog access.
    await page.evaluate(()=>{window.statusFail=true;window.mountDictionary();});
    await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes("Não foi possível consultar"));
    await page.evaluate(()=>{window.statusFail=false;});
    await click("Atualizar");
    await page.waitForFunction(()=>!document.querySelector('[role="alert"]'));

    await page.evaluate(()=>{window.canMaintain=false;window.statusState="error";window.mountDictionary();});
    await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes("Falha de bootstrap"));
    assert.ok(!(await page.$eval("body",n=>n.textContent)).includes("Editar entidade"));
    assert.ok(!(await page.$eval("body",n=>n.textContent)).includes("Tentar sincronizar PDT"));
    assert.deepEqual(errors,[]);
    await page.evaluate(()=>window.unmountDictionary());
    console.info("PASS dictionary workspace: bootstrap failure, retry, status polling, stale cancellation, read-only permissions, available height and legible foreground.");
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
