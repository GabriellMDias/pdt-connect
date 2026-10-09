const assert = require('node:assert/strict');
const { build } = require('esbuild');
const puppeteer = require('../../../../../api/node_modules/puppeteer');

const harness = `
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {AuthContext} from '../../../context/AuthContext';
import OkrCompradoresPage from './OkrCompradoresPage';
window.calls=[];
window.fetch=async(url,options={})=>{
  window.calls.push({url,options});
  let result=[];
  if(url.startsWith('/api/stores/options')) result=[{id:1,description:'Loja 1',storeName:'Loja 1',activeStatus:true,cnpj:'test'}];
  else if(url.includes('/compradores')) result=[{id:8,nome:'Kaua'}];
  else if(url.includes('/mercadologicos')) result=[{id:10,descricao:'Mercearia'}];
  else if(url.includes('/resumo')) result=[{mercadologicoId:10,mercadologico:'Mercearia',faturamento:1000,lucro:200,margemSobreVenda:20,weeklyTarget:25,monthlyTarget:30,target:25,targetPeriod:'WEEKLY',status:'ABAIXO'}];
  else if(url.includes('/estoque/cobertura/detalhe')) result=[{storeId:1,loja:'Loja 1',skuCount:2,stockValue:100}];
  else if(url.includes('/estoque/cobertura')) result=[{band:'ATE_30',label:'Até 30 dias',skuCount:2,stockValue:100}];
  else if(url.includes('/estoque')) result=[{skuCount:2,stockValue:100}];
  else if(url.includes('/metas')) result=options.method==='POST'?{saved:true}:[{mercadologico1:10,periodType:'WEEKLY',marginOnSale:25}];
  return new Response(JSON.stringify(result),{status:200});
};
const editor=window.editor;
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{isAuthenticated:true,token:'test-token',userId:editor?2:9,user:{name:'Pessoa'},permissions:[{code:'okr-compradores:consultar',global:true,stores:[],useStorePermission:true},...(editor?['okr-compradores:editar-metas']:[])]}}><OkrCompradoresPage/></AuthContext.Provider></BrowserRouter>);
`;
const layoutStub = { name: 'layout-stub', setup(builder) {
  builder.onResolve({ filter: /components\/Layout$/ }, () => ({ path: 'layout', namespace: 'stub' }));
  builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export default function Layout({children}){return <main>{children}</main>}', loader: 'tsx', resolveDir: __dirname }));
} };

async function main() {
  const bundle = await build({ stdin: { contents: harness, resolveDir: __dirname, loader: 'tsx' }, bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', plugins: [layoutStub], define: { 'process.env.NODE_ENV': '"production"' } });
  const browser = await puppeteer.launch({ headless: true });
  try {
    async function pageFor(editor) {
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on('request', req => req.respond({ status: 200, contentType: 'text/html', body: '<div id="root"></div>' }));
      await page.goto('https://pdt.test/adm/okr-compradores?storeIds=1&initialDate=2026-09-28&finalDate=2026-10-04');
      await page.evaluate(editor => { window.editor = editor; }, editor);
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('select option[value="8"]');
      await page.waitForFunction(() => [...document.querySelectorAll('input[type="date"]')].some(input => input.value === '2026-10-04'));
      return page;
    }
    async function clickText(page, text) {
      await page.evaluate(text => {
        const button = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text);
        if (!button) throw new Error('Missing button: ' + text);
        button.click();
      }, text);
    }
    const page = await pageFor(true);
    await page.select('select:not(#okr-period-type)', '8');
    await clickText(page, 'Consultar');
    await page.waitForFunction(() => document.body.textContent.includes('Abaixo da meta'));
    const summary = await page.evaluate(() => window.calls.find(call => call.url.includes('/resumo')));
    const query = new URL(summary.url, 'https://pdt.test').searchParams;
    assert.equal(query.get('storeId'), '1');
    assert.equal(query.get('buyerId'), '8');
    assert.equal(query.get('periodType'), 'WEEKLY');
    assert.equal(summary.options.headers.Authorization, 'Bearer test-token');
    await clickText(page, '25,0%');
    await page.waitForSelector('#okr-inline-target');
    await page.$eval('#okr-inline-target', input => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '27');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await clickText(page, 'Salvar');
    await page.waitForFunction(() => window.calls.some(call => call.options.method === 'POST'));
    const saved = await page.evaluate(() => JSON.parse(window.calls.find(call => call.options.method === 'POST').options.body));
    assert.deepEqual(saved, { mercadologico1: 10, periodType: 'WEEKLY', referenceDate: '2026-10-04', marginOnSale: 27 });
    await page.waitForFunction(() => !document.querySelector('#okr-inline-target'));
    await page.waitForFunction(() => [...document.querySelectorAll('[role="button"]')].some(item => item.textContent.startsWith('Estoque')));
    await page.evaluate(() => [...document.querySelectorAll('[role="button"]')].find(item => item.textContent.startsWith('Estoque')).click());
    await page.waitForSelector('[aria-label="Análise de cobertura de estoque"]');
    await page.evaluate(() => [...document.querySelectorAll('[aria-label="Análise de cobertura de estoque"] button')].find(button => button.textContent.includes('Até 30 dias')).click());
    await page.waitForFunction(() => window.calls.some(call => call.url.includes('/cobertura/detalhe')));
    const detail = await page.evaluate(() => window.calls.find(call => call.url.includes('/cobertura/detalhe')).url);
    assert.equal(new URL(detail, 'https://pdt.test').searchParams.get('buyerId'), '8');
    const buyer = await pageFor(false);
    assert.equal(await buyer.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Editar metas')), false);
    console.log('PASS: OKR React with shared store/date controls, authenticated filters, weekly target write, coverage buyer filter and buyer read-only UI');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
