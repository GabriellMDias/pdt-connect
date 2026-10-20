const assert = require('node:assert/strict');
const path = require('node:path');
const { buildSync } = require('esbuild');
const puppeteer = require('../../../../../../../api/node_modules/puppeteer');
const { dashboardTestDocument } = require('../../../../../features/dashboard-builder/browser-test-support.cjs');

const harness = `
  import React, { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import Form from './DailyResultLineConfigForm';
  const metadata = [
    {id:6, accounts:[{id:3400,description:'Receita permitida'},{id:3435,description:'Receita excluida A'},{id:3430,description:'Receita excluida B'}]},
    {id:7, accounts:[{id:3300,description:'Outra receita'},{id:3435,description:'Receita excluida A'}]},
  ];
  window.saves = [];
  function Harness() {
    const [initial,setInitial] = useState({
      id:1,lineId:'recCom',label:'RECEITAS COMERCIAIS',order:8,sourceType:'DIRECT_FIELD',format:'money',
      active:true,visible:true,sourceConfig:{sourceField:'recCom',distributionStrategy:'PDT_RESULT_WITH_DIFFERENCE_APPORTIONMENT',vrDreTerms:[{vrDreId:6,multiplier:1}]},
    });
    window.reopen = () => setInitial(previous => structuredClone(previous));
    return <Form initial={initial} lineOptions={[]} dreOptions={[{value:6,label:'6 - OUTRAS RECEITAS OPERACIONAIS'},{value:7,label:'7 - OUTRA LINHA'}]}
      vrMasterDreOptions={metadata} maySubmit submitting={false} onCancel={()=>{}}
      onSubmit={async payload => {window.saves.push(payload);setInitial(previous=>({...previous,...payload}));}}/>;
  }
  createRoot(document.getElementById('root')).render(<Harness/>);
`;

async function selectField(page, label, value, index = 0) {
  const handle = await page.evaluateHandle((label, index) =>
    [...document.querySelectorAll('label')].filter(element => element.querySelector('span')?.textContent === label)[index]?.querySelector('select'), label, index);
  assert.ok(handle.asElement(), `Missing select ${label}`);
  await handle.asElement().select(value);
  await handle.dispose();
}

async function main() {
  const bundle = buildSync({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: 'dre-config-harness.tsx', loader: 'tsx' },
    bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic',
    loader: { '.svg': 'text', '.png': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"development"' }, write: false, logLevel: 'warning',
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewport({ width: 1440, height: 1100 });
    await page.setContent(await dashboardTestDocument('#root{height:auto;margin:16px;color:black}html.dark body{background:#0b1018}'));
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const selector = '[aria-label="Contas contabeis a desconsiderar no VRMaster"]';
    await page.waitForFunction(() => document.querySelector('input')?.value === 'recCom');
    assert.equal(await page.$eval(selector, element => element.textContent.trim()), 'Nenhuma conta desconsiderada');
    await page.click(selector);
    await page.waitForSelector('[role="option"]');
    assert.equal(await page.$$eval('[role="option"]', rows => rows.length), 3);
    assert.equal(await page.$$eval('[role="option"]', rows => rows.some(row => row.textContent.includes('3300'))), false);
    await page.type('[placeholder="Buscar..."]', '3435');
    await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length === 1);
    await page.click('[role="option"]');
    await page.click('[placeholder="Buscar..."]', { clickCount: 3 });
    await page.type('[placeholder="Buscar..."]', 'excluida B');
    await page.waitForFunction(() => document.querySelector('[role="option"]')?.textContent.includes('3430'));
    await page.click('[role="option"]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
    await page.click('button[type="submit"]');
    await page.waitForFunction(() => window.saves.length === 1);
    const saved = await page.evaluate(() => window.saves[0]);
    assert.deepEqual(saved.sourceConfig.vrExcludedAccountIds, [3435,3430]);
    assert.deepEqual(saved.sourceConfig.vrDreTerms, [{ vrDreId: 6, multiplier: 1 }]);
    await page.evaluate(() => window.reopen());
    await page.waitForFunction(() => document.body.textContent.includes('Contas desconsideradas: 3435, 3430'));

    // Exceptions survive changes to the links and remain removable.
    await selectField(page, 'DRE VRMaster', '7');
    await page.click(selector);
    await page.waitForSelector('[placeholder="Buscar..."]');
    await page.click('[placeholder="Buscar..."]', { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.waitForSelector('[role="option"]');
    assert.equal(await page.$$eval('[role="option"]', rows => rows.filter(row => row.textContent.includes('3435')).length), 1);
    assert.ok(await page.$$eval('[role="option"]', rows => rows.some(row => row.textContent.includes('3430 - Conta fora'))));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
    await selectField(page, 'DRE VRMaster', '6');

    if (process.env.PDT_DRE_CONFIG_TEST_SCREENSHOT) {
      const screenshot = path.parse(path.resolve(process.env.PDT_DRE_CONFIG_TEST_SCREENSHOT));
      await page.screenshot({ path: path.format(screenshot), fullPage: true });
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.screenshot({ path: path.join(screenshot.dir, screenshot.name + '-dark.png'), fullPage: true });
    }
    await page.setViewport({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile form overflows horizontally');
    if (process.env.PDT_DRE_CONFIG_TEST_SCREENSHOT) {
      const screenshot = path.parse(path.resolve(process.env.PDT_DRE_CONFIG_TEST_SCREENSHOT));
      await page.screenshot({ path: path.join(screenshot.dir, screenshot.name + '-mobile.png'), fullPage: true });
    }
    await page.setViewport({ width: 1440, height: 1100 });

    await page.click(selector);
    await page.waitForSelector('[role="listbox"]');
    await page.click('[aria-label="Limpar seleção"]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="listbox"]'));
    await page.click('button[type="submit"]');
    await page.waitForFunction(() => window.saves.length === 2);
    assert.deepEqual(await page.evaluate(() => window.saves[1].sourceConfig.vrExcludedAccountIds), []);
    assert.deepEqual(errors, []);
    console.log('DRE configuration: code/description search, scoped accounts, save/reopen, link changes, clear, desktop/mobile passed.');
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
