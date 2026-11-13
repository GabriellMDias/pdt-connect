// Feature journey: real PDT React/MUI/CSS, real API and PostgreSQL. No transport mocks.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { build } = require('esbuild');
const puppeteer = require('../../api/node_modules/puppeteer');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');

async function clickText(page, text) {
  const candidates = await page.$$('button');
  for (const button of candidates) {
    if ((await button.evaluate((b) => b.textContent.trim())) === text && await button.isVisible()) {
      await button.evaluate((b) => b.scrollIntoView({ block: 'center' }));
      await page.waitForFunction((b) => {
        const box = b.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x+box.width/2, box.y+box.height/2);
        return !b.disabled && (hit === b || b.contains(hit));
      }, {}, button);
      await button.click(); return;
    }
  }
  throw new Error(`Button not found: ${text}`);
}
async function labeledControl(page, label, value) {
  const handle = await page.evaluateHandle((text) => {
    const labels = [...document.querySelectorAll('label')];
    const node = labels.find((l) => l.textContent.trim() === text);
    return node?.parentElement?.querySelector('input,select,textarea');
  }, label);
  assert(await handle.asElement(), `Control not found: ${label}`);
  const element = handle.asElement();
  const tag = await element.evaluate((e) => e.tagName);
  if (tag === 'SELECT') await element.select(value);
  else { await element.click({ clickCount: 3 }); await page.keyboard.press('Backspace'); await element.type(value); }
  await handle.dispose();
}

async function runDictionaryJourney({ app, prisma, users, password, fixture }) {
  console.log('Browser fixture: compiling PDT styles and components.');
  const markup = await dashboardTestDocument('#root{min-height:100vh;height:auto;margin:0;padding:16px}');
  const harness = `
    import React, {useState} from 'react';
    import {createRoot} from 'react-dom/client';
    import {MemoryRouter} from 'react-router-dom';
    import {ToastContainer} from 'react-toastify';
    import DefaultButton from '../src/components/inputs/DefaultButton';
    import IntrospectionImportModal from '../src/pages/configuracoes/data-dictionary/IntrospectionImportModal';
    import DataDictionaryEntityEditor from '../src/pages/configuracoes/data-dictionary/DataDictionaryEntityEditor';
    import {dataDictionaryApi} from '../src/pages/configuracoes/data-dictionary/api';
    async function main() {
      const response = await fetch('/api/auth/login', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify({ email: users.writer.email, password })})});
      if (!response.ok) throw Error('Fixture login failed');
      const {accessToken:token}=await response.json();
      function Journey() {
        const [open,setOpen]=useState(false), [entity,setEntity]=useState(null), [entities,setEntities]=useState([]), [error,setError]=useState('');
        async function load(id) {setEntity(await dataDictionaryApi.getEntity(token,id));setEntities(await dataDictionaryApi.listEntities(token));}
        return <><DefaultButton type="button" onClick={()=>setOpen(true)}>Importar</DefaultButton>{error&&<p role="alert">{error}</p>}
          <IntrospectionImportModal open={open} token={token} onClose={()=>setOpen(false)} onImported={id=>{setOpen(false);load(id).catch(e=>setError(e.message));}}/>
          {entity&&<section data-entity-id={entity.id}><DataDictionaryEntityEditor entity={entity} entities={entities} token={token} canMaintain={true} onReload={()=>load(entity.id)}/></section>}
          <ToastContainer/></>;
      }
      createRoot(document.getElementById('root')).render(<MemoryRouter><Journey/></MemoryRouter>);
    }
    main().catch(e=>{document.body.innerHTML='<p role="alert">Fixture failed</p>';console.error(e);});
  `;
  const bundle = await build({ stdin: { contents: harness, resolveDir: __dirname, sourcefile: 'dictionary-journey.tsx', loader: 'tsx' }, bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', write: false, logLevel: 'warning', define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}' } });
  await app.listen(0, '127.0.0.1');
  const apiPort = app.getHttpServer().address().port;
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      const proxy = http.request({ host: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: req.headers }, (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
      proxy.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(proxy); return;
    }
    if (req.url === '/bundle.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(bundle.outputFiles[0].text); return; }
    if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset="utf-8">${markup}<script src="/bundle.js"></script>`); return; }
    res.writeHead(404); res.end();
  });
  let browser, page;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(origin+'/')).status, 200);
    browser = await puppeteer.launch({ headless: true, args: ['--no-proxy-server'] });
    page = await browser.newPage();
    await page.bringToFront();
    page.setDefaultTimeout(30000); await page.setViewport({ width: 1440, height: 1000 });
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    // Forward actual requests through Node: some managed Windows Chromium builds
    // cannot reach loopback sockets. Responses still come from the real HTTP API.
    const transportErrors = [];
    await page.setRequestInterception(true);
    page.on('request', async (req) => {
      if (new URL(req.url()).origin !== origin) { transportErrors.push('Unexpected external request'); await req.abort(); return; }
      try {
        const response = await fetch(req.url(), { method: req.method(), headers: req.headers(),
          body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData() });
        const headers = Object.fromEntries(response.headers);
        for (const key of ['content-encoding', 'content-length', 'transfer-encoding', 'connection']) delete headers[key];
        await req.respond({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
      } catch { transportErrors.push('Fixture HTTP forwarding failed'); if (!req.isInterceptResolutionHandled()) await req.abort(); }
    });
    const pending = new Set();
    page.on('request', (r) => pending.add(r.url()));
    page.on('requestfinished', (r) => pending.delete(r.url()));
    page.on('requestfailed', (r) => pending.delete(r.url()));
    console.log('Browser fixture: loading the real API/client journey.');
    try { await page.goto(origin+'/', { waitUntil: 'domcontentloaded' }); }
    catch (e) { throw new Error(`${e.message}; pending fixture URLs: ${[...pending].join(', ')}; browser errors: ${errors.join(', ')}`); }
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Importar'));
    console.log('Browser fixture: login completed; exercising import and curation.');
    await clickText(page, 'Importar');
    await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] select option')].some((o) => o.value === 'child'));
    await labeledControl(page, 'Tabela ou view', 'child');
    await clickText(page, 'Ler estrutura');
    await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('Relações detectadas (1)'));
    assert.equal(await prisma.dataDictionaryEntity.count({ where: { source: 'VRMASTER' } }), 0, 'Preview must not persist metadata');
    await labeledControl(page, 'Nome da entidade *', 'Importação pelo navegador');
    await clickText(page, 'Confirmar importação');
    await page.waitForSelector('section[data-entity-id]');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    let entity = await prisma.dataDictionaryEntity.findFirstOrThrow({ where: { source: 'VRMASTER', objectName: 'child' }, include: { fields: true } });
    assert.equal(entity.label, 'Importação pelo navegador');
    assert.equal(entity.fields.find((f) => f.columnName === 'password').sensitive, true);
    await clickText(page, 'Editar entidade');
    await page.waitForSelector('[role="dialog"] input');
    await labeledControl(page, 'Nome *', 'Curadoria pelo navegador');
    await clickText(page, 'Salvar');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await page.waitForFunction(() => document.querySelector('section[data-entity-id]')?.textContent.includes('Curadoria pelo navegador'));
    const id = entity.id;
    await fixture.client.query('ALTER TABLE fixture.child ADD COLUMN browser_added TEXT');
    await clickText(page, 'Atualizar estrutura');
    await page.waitForFunction(() => document.querySelector('section[data-entity-id]')?.textContent.includes('browser_added'));
    entity = await prisma.dataDictionaryEntity.findUniqueOrThrow({ where: { id }, include: { fields: true } });
    assert.equal(entity.label, 'Curadoria pelo navegador');
    assert(entity.fields.some((f) => f.columnName === 'browser_added' && f.isPresent));
    assert.deepEqual(errors, []);
    assert.deepEqual(transportErrors, []);
    console.log('Browser journey passed: real login, preview without writes, import, curation and structure refresh.');
  } catch (error) {
    if (page && !page.isClosed()) {
      const target = path.resolve(__dirname, '../../../.temp/dictionary-journey.png');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      await page.screenshot({ path: target, fullPage: true });
    }
    throw error;
  } finally {
    try { await browser?.close(); }
    finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  }
}
module.exports = { runDictionaryJourney };
