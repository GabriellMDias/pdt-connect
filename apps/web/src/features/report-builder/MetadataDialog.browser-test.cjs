// Real React, MUI dialog and PDT CSS/controls; deferred dictionary transport.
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
import Metadata from './components/MetadataDialog';
import {dataDictionaryApi as api} from '../../pages/configuracoes/data-dictionary/api';
window.saved=[];window.dictionary=[];window.entityLists=[];window.closed=0;
window.fetch=async()=>new Response('[]',{headers:{'Content-Type':'application/json'}});
const entities=[{id:1,label:'Lojas',source:'PDT_CONNECT',active:true},{id:2,label:'Produtos',source:'PDT_CONNECT',active:true}];
api.listEntities=async(token,filter,signal)=>{window.entityLists.push(signal);return entities;};
api.getEntity=(token,id,signal)=>new Promise(resolve=>window.dictionary.push({id,signal,resolve:()=>resolve({...entities.find(e=>e.id===id),fields:[{id:id*10+1,label:id===1?'Código da loja':'Código do produto',visible:true},{id:id*10+2,label:id===1?'Nome da loja':'Nome do produto',visible:true},{id:id*10+3,label:'Campo sensível',visible:true,sensitive:true}]})}));
const fields=[{name:'total',label:'Total',type:'DECIMAL',visible:true}];
const groups=[{id:'store',name:'Store',enabled:true,fieldName:'total'}];
function App(){const [fixture,setFixture]=useState(null);window.openMetadata=(kind,value,reservedNames=[])=>setFixture({kind,value,reservedNames,key:Math.random()});return <div className='p-4'><button onClick={()=>window.openMetadata('parameter',undefined)}>Abrir metadados</button>{fixture&&<Metadata key={fixture.key} open kind={fixture.kind} value={fixture.value} token='test' fields={fields} groups={groups} reservedNames={fixture.reservedNames} onSave={value=>{window.saved.push(value);setFixture(null)}} onClose={()=>{window.closed++;setFixture(null)}}/>}</div>}
createRoot(document.getElementById('root')).render(<MemoryRouter><App/></MemoryRouter>);
`;

async function clickText(page, text) {
  const button = await page.evaluateHandle(
    (label) =>
      [...document.querySelectorAll("button")].find(
        (node) => node.textContent.trim() === label && !node.disabled,
      ),
    text,
  );
  assert.ok(button.asElement(), `Enabled button missing: ${text}`);
  await button.asElement().click();
  await button.dispose();
}

async function input(page, label, value) {
  const selector = `[aria-label="${label}"]`;
  await page.focus(selector);
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  if (value) await page.type(selector, value);
}

async function open(page, kind, value, names = []) {
  await page.evaluate(
    (kind, value, names) => window.openMetadata(kind, value, names),
    kind,
    value,
    names,
  );
  await page.waitForSelector('[role="dialog"] [aria-label="Nome"]');
}

async function closed(page) {
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
}

async function main() {
  const bundle = await build({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "metadata-harness.tsx",
      loader: "tsx",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    jsx: "automatic",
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
    await page.setContent(
      await dashboardTestDocument("#root{min-height:100vh;margin:0}"),
    );
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForFunction(() => typeof window.openMetadata === "function");

    await open(page, "parameter", {
      id: "enabled",
      name: "enabled",
      label: "Ativo",
      type: "boolean",
      source: "MANUAL",
      defaultValue: false,
      sampleValue: false,
    });
    assert.equal(
      await page.$eval('[aria-label="Valor padrão"]', (node) => node.value),
      "false",
    );
    await input(page, "Nome", "1invalid");
    await clickText(page, "Salvar");
    await page.waitForSelector('[role="alert"]');
    assert.equal(await page.evaluate(() => window.saved.length), 0);
    assert.match(
      await page.$eval('[role="alert"]', (node) => node.textContent),
      /começar com letra/,
    );
    await input(page, "Nome", "enabled");
    await page.select('[aria-label="Valor de teste"]', "true");
    await clickText(page, "Salvar");
    await closed(page);
    assert.deepEqual(
      await page.evaluate(() => ({
        defaultValue: window.saved[0].defaultValue,
        sampleValue: window.saved[0].sampleValue,
      })),
      { defaultValue: false, sampleValue: true },
    );

    await open(page, "parameter", {
      id: "choices",
      name: "choices",
      label: "Escolhas",
      type: "multiSelect",
      source: "MANUAL",
      defaultValue: ["A,B", 7, false],
      sampleValue: [],
    });
    assert.equal(
      await page.$eval('[aria-label="Valor padrão"]', (node) => node.value),
      '["A,B",7,false]',
    );
    await input(page, "Valor de teste", '[false,"A,B"]');
    await clickText(page, "Salvar");
    await closed(page);
    const multiple = await page.evaluate(() => window.saved[1]);
    assert.deepEqual(multiple.defaultValue, ["A,B", 7, false]);
    assert.deepEqual(multiple.sampleValue, [false, "A,B"]);
    await open(page, "parameter", multiple);
    assert.equal(
      await page.$eval('[aria-label="Valor de teste"]', (node) => node.value),
      '[false,"A,B"]',
    );
    await clickText(page, "Cancelar");
    await closed(page);

    await open(page, "parameter", {
      name: "period",
      type: "dateRange",
      defaultValue: { start: "2026-09-22", end: "2026-09-01" },
    });
    await clickText(page, "Salvar");
    assert.match(
      await page.$eval('[role="alert"]', (node) => node.textContent),
      /data final/,
    );
    await clickText(page, "Cancelar");
    await closed(page);

    await open(page, "variable", {
      name: "Sum",
      calculation: "sum",
      resetType: "report",
    });
    await clickText(page, "Salvar");
    assert.match(
      await page.$eval('[role="alert"]', (node) => node.textContent),
      /campo válido/,
    );
    await page.select('[aria-label="Campo"]', "total");
    await page.select('[aria-label="Reiniciar cálculo"]', "group");
    await clickText(page, "Salvar");
    assert.match(
      await page.$eval('[role="alert"]', (node) => node.textContent),
      /grupo ativo/,
    );
    await page.select('[aria-label="Grupo"]', "Store");
    await clickText(page, "Salvar");
    await closed(page);
    assert.equal(
      await page.evaluate(() => window.saved[2].resetGroupName),
      "Store",
    );

    await open(page, "parameter", {
      name: "store",
      type: "select",
      source: "DATA_DICTIONARY",
      dictionaryEntityId: 1,
      valueFieldId: 11,
      displayFieldId: 12,
    });
    await page.waitForFunction(
      () =>
        window.dictionary.length === 1 &&
        !document.querySelector('[aria-label="Entidade do dicionário"]')
          .disabled,
    );
    await page.select('[aria-label="Entidade do dicionário"]', "2");
    await page.waitForFunction(() => window.dictionary.length === 2);
    assert.equal(
      await page.evaluate(() => window.dictionary[0].signal.aborted),
      true,
      "Changing entity aborts the previous lookup",
    );
    await page.evaluate(() => window.dictionary[1].resolve());
    await page.waitForFunction(() =>
      document.querySelector(
        '[aria-label="Campo de valor"] option[value="21"]',
      ),
    );
    await page.evaluate(() => window.dictionary[0].resolve());
    assert.equal(
      await page.$('[aria-label="Campo de valor"] option[value="11"]'),
      null,
      "Late response must not restore previous entity fields",
    );
    assert.equal(
      await page.$('[aria-label="Campo de valor"] option[value="23"]'),
      null,
      "Sensitive fields are unavailable",
    );
    assert.equal(
      await page.$eval('[aria-label="Campo de valor"]', (node) => node.value),
      "",
      "Entity change clears the value field",
    );
    assert.equal(
      await page.$eval(
        '[aria-label="Campo de exibição"]',
        (node) => node.value,
      ),
      "",
      "Entity change clears the display field",
    );
    await clickText(page, "Salvar");
    assert.match(
      await page.$eval('[role="alert"]', (node) => node.textContent),
      /campo de valor/,
    );
    await page.select('[aria-label="Campo de valor"]', "21");
    await page.select('[aria-label="Campo de exibição"]', "22");
    await clickText(page, "Salvar");
    await closed(page);
    assert.deepEqual(
      await page.evaluate(() => ({
        entity: window.saved[3].dictionaryEntityId,
        value: window.saved[3].valueFieldId,
        display: window.saved[3].displayFieldId,
      })),
      { entity: 2, value: 21, display: 22 },
    );

    await open(page, "parameter", {
      name: "store",
      type: "select",
      source: "DATA_DICTIONARY",
      dictionaryEntityId: 1,
    });
    await page.waitForFunction(() => window.dictionary.length === 3);
    await page.keyboard.press("Escape");
    await closed(page);
    assert.equal(
      await page.evaluate(() => window.dictionary[2].signal.aborted),
      true,
      "Closing aborts the pending lookup",
    );
    assert.equal(
      await page.evaluate(() => window.entityLists.at(-1).aborted),
      true,
      "Closing aborts entity-list requests",
    );
    await page.evaluate(() => window.dictionary[2].resolve());
    assert.equal(await page.$('[role="dialog"]'), null);
    assert.equal(
      await page.evaluate(() => window.saved.length),
      4,
      "Validation failures and cancellation never save",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS MetadataDialog: typed false, multi-select round trip, identifier/date/field/group validation, dictionary race/cancellation/reset, sensitive fields, shared modal Escape.",
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
