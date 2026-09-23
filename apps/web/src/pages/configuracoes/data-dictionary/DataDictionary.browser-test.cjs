// Run from apps/web: node src/pages/configuracoes/data-dictionary/DataDictionary.browser-test.cjs
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const puppeteer = require("../../../../../api/node_modules/puppeteer");

const harness = `
import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Editor from "./DataDictionaryEntityEditor";
import ImportModal from "./IntrospectionImportModal";
const field = { id: 1, entityId: 1, columnName: "secret", label: "Segredo", description: "Protegido", databaseType: "text", logicalType: "TEXT", nullable: false, primaryKey: false, visible: false, searchable: false, filterable: false, sortable: false, displayOrder: 0, sensitive: true, schemaMetadata: { label: "Segredo", description: "Protegido" } };
const relation = { id: 3, name: "fk_loja", sourceEntityId: 1, targetEntityId: 2, sourceFieldId: 1, targetFieldId: 2, relationType: "MANY_TO_ONE", active: true, origin: "POSTGRES", sourceEntity: {id: 1, label:"Produto"}, targetEntity:{id:2,label:"Loja"}, sourceField:{id:1,label:"Loja"}, targetField:{id:2,label:"Id"}, fieldPairs:[{sourceColumnName:"loja_id",targetColumnName:"id"},{sourceColumnName:"rede_id",targetColumnName:"rede_id"}] };
const entity = {id:1, label:"Produto", description:"Cadastro", source:"PDT_CONNECT", schemaName:"public", objectName:"produto", objectType:"VIEW", prismaModel:null, active:true, fields:[field], sourceRelations:[relation],targetRelations:[]};
window.requests = []; window.reloads = 0; window.imported = 0; window.previewDelay=100; window.previewAborted=false;
window.fetch = async (url, init = {}) => {
 const path=String(url); window.requests.push({path, method:init.method || "GET", body:init.body ? JSON.parse(init.body):null});
 let result = entity;
 if(path.includes("/schemas")) result=["public"];
 if(path.includes("/objects")) result=[{schemaName:"public",objectName:"produto",objectType:"TABLE"}];
 if(path.includes("/preview")) { await new Promise(r=>setTimeout(r,window.previewDelay)); window.previewAborted=init.signal?.aborted; result={source:"VRMASTER",schemaName:"public",objectName:"produto",objectType:"TABLE",suggestedLabel:"Produto",fields:[{...field,suggestedLabel:"Segredo"}],relations:[{name:"fk_produto_loja",sourceSchemaName:"public",sourceObjectName:"produto",targetSchemaName:"public",targetObjectName:"loja",fieldPairs:relation.fieldPairs,relationType:"MANY_TO_ONE"}]}; }
 return new Response(JSON.stringify(result),{status:200,headers:{"Content-Type":"application/json"}});
};
function Harness(){const [open,setOpen]=React.useState(false);return <><button onClick={()=>setOpen(true)}>Abrir importação</button><Editor entity={entity} entities={[entity]} token="test" canMaintain onReload={async()=>{window.reloads++;}}/><ImportModal open={open} token="test" onClose={()=>setOpen(false)} onImported={()=>{window.imported++;setOpen(false);}}/></>}
createRoot(document.getElementById("root")).render(<MemoryRouter><Harness/></MemoryRouter>);
`;

async function main() {
  const bundle = buildSync({ stdin: { contents: harness, resolveDir: __dirname, sourcefile: "dictionary-harness.tsx", loader: "tsx" }, bundle: true, platform: "browser", format: "iife", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' }, write: false, logLevel: "warning" });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 768 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const click = async (text) => page.evaluate((label) => {
      const button = [...document.querySelectorAll("button")].find((node) => node.textContent.trim() === label);
      if (!button || button.disabled) throw new Error("Button unavailable: " + label);
      button.click();
    }, text);
    await page.waitForSelector('[aria-label="Editar campo Segredo"]');
    assert.equal(await page.$("[role=dialog]"), null);
    // Extra PDT views not represented by Prisma must retain manual structure refresh.
    await click("Atualizar estrutura");
    await page.waitForFunction(() => window.requests.some(r=>r.path.endsWith("/entities/1/refresh") && r.method==="POST"));
    await click("Editar entidade");
    await page.waitForSelector('[role=dialog] input');
    await page.$eval('[role=dialog] input:not([type=checkbox])', (input) => { const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set; setter.call(input,"Produto atualizado"); input.dispatchEvent(new Event("input",{bubbles:true})); });
    await click("Salvar");
    await page.waitForFunction(() => window.requests.some(r=>r.method==="PATCH" && r.body.label==="Produto atualizado"));
    await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
    await page.click('[aria-label="Editar campo Segredo"]');
    await page.waitForSelector('[role=dialog]');
    assert.equal(await page.$eval('[role=dialog] input:not([type=checkbox])', (node) => node.disabled), true);
    assert.equal(await page.$eval('[role=dialog] textarea', (node) => node.disabled), true);
    assert.deepEqual(await page.$eval('[role=dialog] input[type=checkbox]', (node) => [node.disabled,node.checked]), [true,false]);
    assert.deepEqual(await page.$$eval('[role=dialog] input[type=checkbox]', (nodes) => nodes.map(node => [node.disabled,node.checked])), Array(4).fill([true,false]));
    await click("Salvar campo");
    await page.waitForFunction(() => window.requests.some(r=>r.path.endsWith("/fields/1")));
    const payload=await page.evaluate(()=>window.requests.find(r=>r.path.endsWith("/fields/1")).body);
    assert.equal(payload.visible,false); assert.ok(!("label" in payload)); assert.ok(!("description" in payload));
    assert.equal(payload.searchable,false); assert.equal(payload.filterable,false); assert.equal(payload.sortable,false);
    await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
    await click("Relações (1)");
    assert.equal(await page.$('[aria-label="Editar relação fk_loja"]'),null);
    assert.ok((await page.$eval("body",node=>node.textContent)).includes("loja_id, rede_id"));
    await page.click('[aria-label="Desativar relação fk_loja"]');
    await page.waitForFunction(()=>window.requests.some(r=>r.path.endsWith("/relations/3") && r.body.active===false));
    await click("Abrir importação");
    await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Ler estrutura"&&!b.disabled));
    await page.evaluate(()=>{window.previewDelay=500;});
    await click("Ler estrutura");
    await click("Cancelar");
    await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
    await click("Abrir importação");
    await page.waitForFunction(()=>window.previewAborted);
    assert.ok(!(await page.$eval('[role=dialog]',node=>node.textContent)).includes("fk_produto_loja"));
    await page.evaluate(()=>{window.previewDelay=100;});
    await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Ler estrutura"&&!b.disabled));
    await click("Ler estrutura");
    await page.waitForFunction(()=>document.body.textContent.includes("fk_produto_loja"));
    assert.ok((await page.$eval('[role=dialog]',node=>node.textContent)).includes("Relações detectadas (1)"));
    await click("Confirmar importação");
    await page.waitForFunction(()=>window.imported===1);
    const imported=await page.evaluate(()=>window.requests.find(r=>r.path.endsWith("/entities/import")).body);
    assert.equal(imported.source,"VRMASTER"); assert.equal(imported.objectName,"produto");
    assert.deepEqual(errors,[]);
    console.info("PASS dictionary: modal save, schema metadata protection, sensitive visibility, composite derived relation, FK preview and import.");
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
