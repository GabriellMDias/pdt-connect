// Real Designer, React StrictMode, react-rnd, MUI portals and application CSS.
// Transport is fully mocked; no service, credentials or persistent data are used.
const assert = require("node:assert/strict");
const { mkdtempSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { build } = require("esbuild");
const puppeteer = require("../../../../api/node_modules/puppeteer");
const {
  dashboardTestDocument,
} = require("../dashboard-builder/browser-test-support.cjs");

const harness = `
import React,{StrictMode,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {AuthContext} from '../../context/AuthContext';
import {NotificationsContext} from '../../context/NotificationsContext';
import Designer from './ReportDesignerPage';
import {reportBuilderApi as api} from './api';
import {createComponent} from './designer-utils';
window.requests=[];window.pending={};window.fetch=async()=>new Response('[]',{headers:{'Content-Type':'application/json'}});
const pageConfig={size:'A4',orientation:'portrait',widthPx:794,heightPx:1123,marginTop:40,marginRight:40,marginBottom:40,marginLeft:40,gridSize:8,showGrid:true,snapToGrid:true,showGuides:true,showRulers:false};
const make=(id,text,x,y,type='staticText')=>{const c=createComponent(type,x,y);return {...c,id,width:100,height:32,props:{...c.props,content:type==='staticText'?text:'',...(type==='fieldText'?{expression:text}:{})}}};
const report={id:'sales',key:'sales',name:'Vendas',dataSource:'PDT_CONNECT',active:true,controlAccess:false};
let draft={report,version:{id:'draft-1',version:1,status:'DRAFT',revision:0,sqlText:'select amount from sales',pageConfig,
layout:{schemaVersion:1,pageConfig,bands:[{id:'detail',type:'detail',height:360,enabled:true,components:[make('a','Alpha',32,32),make('b','Beta',200,32),make('field','$F{amount}',32,112,'fieldText')]}],componentGroups:[]},
parameters:[],fields:[{name:'amount',label:'Valor',type:'DECIMAL',visible:true}],variables:[],groups:[]}};
api.draft=async()=>{window.requests.push({action:'draft'});return structuredClone(draft)};
api.save=async(_,id,body)=>{window.requests.push({action:'save',body:structuredClone(body)});return new Promise(resolve=>window.pending.save=()=>{draft={report,version:{...draft.version,...body,revision:body.revision+1}};resolve(structuredClone(draft))})};
api.publish=async(_,id,body)=>{window.requests.push({action:'publish',body:structuredClone(body)});return new Promise(resolve=>window.pending.publish=()=>{draft={report,version:{...draft.version,id:'draft-2',version:2,revision:0}};resolve({})})};
const notifications={items:[],unreadCount:0,lastEventAt:0,loading:false,error:null,fetchPage:async()=>({items:[],totalPages:1,page:1}),markAllRead:async()=>{}};
function App(){const [auth,setAuth]=useState({userId:0,permissions:[]});window.setAuth=setAuth;return <AuthContext.Provider value={{token:'test',...auth,user:null,isAuthenticated:true,logout:()=>{}}}><NotificationsContext.Provider value={notifications}><MemoryRouter initialEntries={['/reports/sales/designer']}><Routes><Route path='/reports/:id/designer' element={<Designer/>}/></Routes></MemoryRouter></NotificationsContext.Provider></AuthContext.Provider>}
createRoot(document.getElementById('root')).render(<StrictMode><App/></StrictMode>);
`;

async function component(page, label) {
  const handle = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll(".react-draggable")].find(
        (node) => node.textContent.trim() === text,
      ),
    label,
  );
  assert.ok(handle.asElement(), `Component missing: ${label}`);
  return handle.asElement();
}
async function clickComponent(page, label, options) {
  const handle = await component(page, label);
  await handle.click(options);
  await handle.dispose();
}
async function position(page, label) {
  const handle = await component(page, label);
  const value = await handle.evaluate((node) => {
    const matrix = new DOMMatrix(getComputedStyle(node).transform);
    return { x: matrix.m41, y: matrix.m42 };
  });
  await handle.dispose();
  return value;
}
async function button(page, label) {
  const handle = await page.evaluateHandle(
    (text) =>
      [...document.querySelectorAll("button,[role=menuitem]")].find(
        (node) =>
          node.textContent.trim() === text &&
          !node.disabled &&
          node.getAttribute("aria-disabled") !== "true",
      ),
    label,
  );
  assert.ok(handle.asElement(), `Enabled action missing: ${label}`);
  await handle.asElement().click();
  await handle.dispose();
}
async function shortcut(page, key, shift = false) {
  await page.keyboard.down("Control");
  if (shift) await page.keyboard.down("Shift");
  await page.keyboard.press(key);
  if (shift) await page.keyboard.up("Shift");
  await page.keyboard.up("Control");
}
async function layout(page) {
  return page.evaluate(() => {
    const paper = [...document.querySelectorAll("div")].find((node) =>
      node.style.transform.startsWith("scale("),
    );
    const wrapper = paper.parentElement;
    const viewport = wrapper.parentElement;
    return {
      width: paper.offsetWidth,
      height: paper.offsetHeight,
      paperWidth: paper.getBoundingClientRect().width,
      wrapperHeight: wrapper.getBoundingClientRect().height,
      viewportBottom: viewport.getBoundingClientRect().bottom,
      pageHeight: document.documentElement.scrollHeight,
      windowHeight: window.innerHeight,
      scrollHeight: viewport.scrollHeight,
      clientHeight: viewport.clientHeight,
    };
  });
}

async function main() {
  const bundle = await build({
    stdin: {
      contents: harness,
      resolveDir: __dirname,
      sourcefile: "designer-harness.tsx",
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
        name: "offline-monaco",
        setup(builder) {
          builder.onResolve({ filter: /^@monaco-editor\/react$/ }, () => ({
            path: "monaco",
            namespace: "test",
          }));
          builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents:
              "import React from 'react';export default function Editor(){return React.createElement('textarea',{'aria-label':'SQL'})}",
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
    const consoleErrors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("dialog", async (dialog) => {
      errors.push(`Native dialog: ${dialog.message()}`);
      await dialog.dismiss();
    });
    const html = await dashboardTestDocument("#root{height:100vh;margin:0}");
    await page.setRequestInterception(true);
    page.on("request", (request) =>
      request.url() === "http://localhost/designer-test"
        ? request.respond({ status: 200, contentType: "text/html", body: html })
        : request.url() === "http://localhost/favicon.ico"
          ? request.respond({ status: 204 })
          : request.url().startsWith("data:")
            ? request.continue()
            : request.abort(),
    );
    await page.goto("http://localhost/designer-test");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    try {
      await page.waitForSelector(".react-draggable");
    } catch (error) {
      console.error({
        errors,
        consoleErrors,
        body: await page.evaluate(() =>
          document.body.textContent.slice(0, 3000),
        ),
      });
      throw error;
    }
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((request) => request.action === "draft")
            .length,
      ),
      2,
      "Exercise StrictMode mount/effect replay",
    );

    const initialLayout = await layout(page);
    assert.equal(initialLayout.width, 794);
    assert.equal(initialLayout.height, 1123);
    assert.ok(Math.abs(initialLayout.paperWidth - 794 * 0.85) < 1);
    assert.ok(
      Math.abs(initialLayout.wrapperHeight - (1123 * 0.85 + 24)) < 1,
      "Scrollable wrapper scales with paper height",
    );
    assert.ok(
      initialLayout.viewportBottom <= 900,
      "Canvas fits the app viewport",
    );
    assert.ok(
      initialLayout.pageHeight <= 900,
      "No outer-page scrolling caused by a minimum Designer height",
    );
    const paletteColors = await page.$eval("aside", (node) => ({
      color: getComputedStyle(node).color,
      background: getComputedStyle(node).backgroundColor,
    }));
    assert.notEqual(
      paletteColors.color,
      paletteColors.background,
      "Palette must not inherit white text on its white surface",
    );
    const screenshotPath = join(
      mkdtempSync(join(tmpdir(), "pdt-report-designer-")),
      "designer.png",
    );
    await page.screenshot({ path: screenshotPath });
    console.log(`Designer screenshot: ${screenshotPath}`);

    await clickComponent(page, "Alpha");
    await page.keyboard.press("ArrowRight");
    assert.deepEqual(await position(page, "Alpha"), { x: 33, y: 32 });
    await shortcut(page, "KeyZ");
    assert.deepEqual(await position(page, "Alpha"), { x: 32, y: 32 });
    assert.equal(
      await page.$eval('[title="Desfazer (Ctrl+Z)"]', (node) => node.disabled),
      true,
      "StrictMode must not duplicate undo entries",
    );
    await shortcut(page, "KeyZ", true);
    assert.deepEqual(await position(page, "Alpha"), { x: 33, y: 32 });
    await shortcut(page, "KeyZ");

    await clickComponent(page, "Beta", { button: "right" });
    await page.waitForSelector('[role="menu"]');
    await button(page, "Duplicate");
    await page.waitForFunction(
      () => document.querySelectorAll(".react-draggable").length === 4,
    );
    assert.equal(
      await page.$$eval(
        ".react-draggable",
        (nodes) => nodes.filter((node) => node.textContent === "Beta").length,
      ),
      2,
      "Context action must target right-clicked component",
    );
    await shortcut(page, "KeyZ");
    await page.waitForFunction(
      () => document.querySelectorAll(".react-draggable").length === 3,
    );

    await clickComponent(page, "Alpha");
    await page.keyboard.down("Control");
    await clickComponent(page, "Beta");
    await page.keyboard.up("Control");
    assert.ok(
      await page.evaluate(() =>
        document
          .querySelector("footer")
          .textContent.includes("2 selecionado(s)"),
      ),
    );
    const alpha = await component(page, "Alpha");
    const alphaBox = await alpha.boundingBox();
    await page.mouse.move(
      alphaBox.x + alphaBox.width / 2,
      alphaBox.y + alphaBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      alphaBox.x + alphaBox.width / 2 + 34,
      alphaBox.y + alphaBox.height / 2 + 20,
      { steps: 6 },
    );
    // Wait for the last move to render before releasing the drag. Aim inside
    // the target grid cell so coordinate rounding cannot change the snap.
    await page.waitForFunction((node) => {
      const { m41, m42 } = new DOMMatrix(getComputedStyle(node).transform);
      return Math.abs(m41 - 72) < 2 && Math.abs(m42 - 56) < 2;
    }, {}, alpha);
    await page.mouse.up();
    await alpha.dispose();
    assert.deepEqual(await position(page, "Alpha"), { x: 72, y: 56 });
    assert.deepEqual(
      await position(page, "Beta"),
      { x: 240, y: 56 },
      "Dragging one member moves the full multi-selection at 85% zoom",
    );
    await shortcut(page, "KeyZ");
    assert.deepEqual(await position(page, "Alpha"), { x: 32, y: 32 });
    assert.deepEqual(await position(page, "Beta"), { x: 200, y: 32 });

    // Force a context event at the viewport edge and verify the actual portal geometry.
    await page.evaluate(() =>
      document.querySelector(".react-draggable").dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          clientX: innerWidth - 2,
          clientY: innerHeight - 2,
        }),
      ),
    );
    await page.waitForSelector('[role="menu"]');
    await page.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector('[role="menu"]').closest(".MuiPaper-root"),
        ).transform === "none",
    );
    const menu = await page.$eval('[role="menu"]', (node) => {
      const rect = node.closest(".MuiPaper-root").getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        right: rect.right,
        bottom: rect.bottom,
        parent: node.closest("#root"),
      };
    });
    assert.equal(
      menu.parent,
      null,
      "Context menu is portalled outside the clipped Designer",
    );
    assert.ok(
      menu.x >= 7 && menu.y >= 7 && menu.right <= 1359 && menu.bottom <= 893,
      JSON.stringify(menu),
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector('[role="menu"]'));

    for (let index = 0; index < 5; index += 1)
      await page.click('[title="Zoom out"]');
    const zoomed = await layout(page);
    assert.equal(zoomed.width, 794);
    assert.equal(zoomed.height, 1123);
    assert.ok(Math.abs(zoomed.paperWidth - 794 * 0.35) < 1);
    assert.ok(Math.abs(zoomed.wrapperHeight - (1123 * 0.35 + 24)) < 1);
    assert.equal(
      zoomed.scrollHeight,
      zoomed.clientHeight,
      "Zooming out must remove the unscaled blank scrollbar area",
    );
    for (let index = 0; index < 5; index += 1)
      await page.click('[title="Zoom in"]');

    await clickComponent(page, "$F{amount}");
    await page.waitForSelector("aside textarea");
    assert.equal(
      await page.$eval("aside textarea", (node) => node.value),
      "$F{amount}",
    );
    await page.focus("aside textarea");
    await shortcut(page, "KeyA");
    await page.type("aside textarea", "$F{total}");
    assert.ok(await component(page, "$F{total}"));
    await shortcut(page, "KeyS");
    await page.waitForFunction(
      () =>
        window.requests.filter((request) => request.action === "save")
          .length === 1,
    );
    await shortcut(page, "KeyS");
    // The shortcut queues save after blur. Let it run while the first save is held.
    await page.evaluate(
      () => new Promise((resolve) => window.setTimeout(resolve, 0)),
    );
    await page.keyboard.press("ArrowRight");
    assert.deepEqual(
      await position(page, "$F{total}"),
      { x: 33, y: 112 },
      "Edits remain available while a save request is pending",
    );
    await page.waitForFunction(() =>
      document.body.textContent.includes("alterações não salvas"),
    );
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((request) => request.action === "save").length,
      ),
      1,
      "Concurrent save shortcuts share one request",
    );
    await page.evaluate(() => window.pending.save());
    await page.waitForFunction(() =>
      [...document.querySelectorAll("button")].some(
        (node) => node.textContent.trim() === "Salvar" && !node.disabled,
      ),
    );
    assert.ok(
      await page.evaluate(() =>
        document.body.textContent.includes("alterações não salvas"),
      ),
      "A save response must not clear newer unsaved edits",
    );
    const firstSave = await page.evaluate(
      () => window.requests.find((request) => request.action === "save").body,
    );
    assert.equal(firstSave.versionId, "draft-1");
    assert.equal(firstSave.revision, 0);
    assert.equal(
      firstSave.layout.bands[0].components[2].props.expression,
      "$F{total}",
    );
    assert.equal(firstSave.layout.bands[0].components[2].x, 32);

    await button(page, "Publicar");
    await page.waitForFunction(
      () =>
        window.requests.filter((request) => request.action === "save")
          .length === 2,
    );
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((request) => request.action === "publish")
            .length,
      ),
      0,
      "Publication waits for the dirty document save",
    );
    await page.keyboard.press("ArrowRight");
    assert.deepEqual(
      await position(page, "$F{total}"),
      { x: 33, y: 112 },
      "Publishing freezes geometry edits",
    );
    await page.evaluate(() => window.pending.save());
    await page.waitForFunction(() =>
      window.requests.some((request) => request.action === "publish"),
    );
    const publication = await page.evaluate(
      () =>
        window.requests.find((request) => request.action === "publish").body,
    );
    assert.deepEqual(publication, { versionId: "draft-1", revision: 2 });
    await shortcut(page, "KeyS");
    assert.equal(
      await page.evaluate(
        () =>
          window.requests.filter((request) => request.action === "save").length,
      ),
      2,
      "Saving is blocked during publication",
    );
    await page.evaluate(() => window.pending.publish());
    await page.waitForFunction(() =>
      document.body.textContent.includes("DRAFT v2"),
    );
    assert.equal(
      await page.$eval('[title="Desfazer (Ctrl+Z)"]', (node) => node.disabled),
      true,
      "New draft starts a fresh history",
    );
    assert.equal(
      await page.evaluate(() =>
        document.body.textContent.includes("alterações não salvas"),
      ),
      false,
    );
    await page.evaluate(() =>
      window.setAuth({ userId: 8, permissions: ["reports:manter"] }),
    );
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll("button")].some(
          (node) => node.textContent.trim() === "Publicar",
        ),
    );
    await page.evaluate(() =>
      window.setAuth({
        userId: 8,
        permissions: ["reports:manter", "reports:publicar"],
      }),
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll("button")].some(
        (node) => node.textContent.trim() === "Publicar",
      ),
    );
    await clickComponent(page, "Alpha");
    await page.keyboard.press("ArrowRight");
    await page.click('[title="Voltar"]');
    await page.waitForSelector('[role="dialog"]');
    assert.ok(
      await page.evaluate(() =>
        document.body.textContent.includes(
          "As alterações não salvas serão descartadas.",
        ),
      ),
    );
    await button(page, "Continuar editando");
    await page.waitForFunction(
      () => !document.querySelector('[role="dialog"]'),
    );
    assert.ok(
      await page.evaluate(() =>
        document.body.textContent.includes("alterações não salvas"),
      ),
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(consoleErrors, []);
    console.log(
      "PASS Designer: StrictMode undo/redo, selection-aware context actions, portal viewport containment, real multi-drag at zoom, scaled scroll geometry, expression editing, concurrent save preservation and versioned publication.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
