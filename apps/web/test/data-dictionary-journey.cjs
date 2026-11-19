// Feature journey: real PDT React/MUI/CSS, real API and PostgreSQL. No transport mocks.
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { clickText, withApiBrowser } = require('./api-browser-journey.cjs');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');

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
  await withApiBrowser({ app, markup, bundle: bundle.outputFiles[0].text, name: 'dictionary-journey' }, async (page) => {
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
    console.log('Browser journey passed: real login, preview without writes, import, curation and structure refresh.');
  });
}
module.exports = { runDictionaryJourney };
