const assert = require('node:assert/strict');
const { build } = require('esbuild');
const puppeteer = require('../../../api/node_modules/puppeteer');

const harness = `
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '../context/AuthContext';
import IntegrationAuthorizePage from './IntegrationAuthorizePage';
import LoginPage from './LoginPage';
window.calls=[];
window.fetch=async(url,options={})=>{
  window.calls.push({url,options});
  if(url.startsWith('/api/auth/integrations/request')) return new Response(JSON.stringify(window.invalid?{message:'invalid'}:{clientName:'IA-MNS'}),{status:window.invalid?400:200});
  await new Promise(resolve=>setTimeout(resolve,100));
  if(window.failAuthorize) return new Response('{}',{status:401});
  return new Response(JSON.stringify({redirectUrl:'https://ia.example.test/callback?code=opaque-code&state=expected-state'}));
};
function App(){
  const [logged,setLogged]=useState(window.logged);
  return <AuthContext.Provider value={{isAuthenticated:logged,token:logged?'pdt-jwt':null,user:{name:'Pessoa'},loginUser:async(identifier,password)=>{window.loginInput={identifier,password};setLogged(true)}}}>
    <MemoryRouter initialEntries={window.legacy?['/']:['/integrations/authorize?client_id=ia-mns&redirect_uri=https%3A%2F%2Fia.example.test%2Fcallback&state=expected-state&code_challenge=challenge&code_challenge_method=S256']}>
      {window.legacy?<LoginPage/>:<IntegrationAuthorizePage/>}
    </MemoryRouter>
  </AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;

async function main() {
  const result = await build({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: 'integration-harness.tsx', loader: 'tsx' },
    bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    async function pageFor(settings) {
      const page = await browser.newPage();
      page.on('pageerror', error => console.error(error));
      await page.setRequestInterception(true);
      page.on('request', req => {
        if (req.url().startsWith('https://ia.example.test/callback')) req.respond({ status: 200, contentType: 'text/html', body: 'Callback simulado' });
        else if (req.url().startsWith('https://pdt.example.test/')) req.respond({ status: 200, contentType: 'text/html', body: '<div id="root"></div>' });
        else req.abort();
      });
      await page.goto(settings.legacy ? 'https://pdt.example.test/' : 'https://pdt.example.test/integrations/authorize?client_id=ia-mns');
      await page.evaluate(settings => Object.assign(window, settings), settings);
      await page.addScriptTag({ content: result.outputFiles[0].text });
      return page;
    }

    const invalid = await pageFor({ invalid: true, logged: false });
    await invalid.waitForSelector('[role=alert]');
    assert.equal(await invalid.$('input[type=password]'), null, 'Pedido inválido não deve solicitar senha');
    assert.equal(await invalid.$('button'), null, 'Pedido inválido não permite autorizar');
    await invalid.close();

    const login = await pageFor({ logged: false });
    await login.waitForSelector('input[type=password]');
    assert.match(await login.$eval('#root', node => node.textContent), /Entrar em IA-MNS/);
    await login.type('input[type=text]', 'pessoa.vr');
    await login.type('input[type=password]', 'valid-password');
    await login.click('button[type=submit]');
    await login.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Continuar'));
    assert.equal(await login.$('input[type=password]'), null);
    assert.deepEqual(await login.evaluate(() => window.loginInput), { identifier: 'pessoa.vr', password: 'valid-password' });
    const navigating = login.waitForNavigation();
    await login.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Continuar').click());
    await login.waitForFunction(() => document.querySelector('button').disabled);
    const call = await login.evaluate(() => window.calls.find(call => call.url === '/api/auth/integrations/authorize'));
    assert.equal(call.options.headers.Authorization, 'Bearer pdt-jwt');
    assert.equal(JSON.parse(call.options.body).client_id, 'ia-mns');
    assert.ok(!call.options.body.includes('valid-password'));
    await navigating;
    assert.equal(login.url(), 'https://ia.example.test/callback?code=opaque-code&state=expected-state');
    await login.close();

    const existing = await pageFor({ logged: true, failAuthorize: true });
    await existing.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'Continuar'));
    assert.equal(await existing.$('input[type=password]'), null);
    await existing.click('button');
    await existing.waitForSelector('[role=alert]');
    assert.match(await existing.$eval('[role=alert]', node => node.textContent), /Sessão inválida/);
    assert.equal(await existing.$eval('button', button => button.textContent), 'Entrar novamente');
    assert.equal(await existing.$eval('button', button => button.disabled), false);
    const previousUrl = existing.url();
    await existing.evaluate(() => localStorage.setItem('accessToken', 'expired-pdt-jwt'));
    const reloading = existing.waitForNavigation();
    await existing.click('button');
    await reloading;
    assert.equal(existing.url(), previousUrl);
    assert.equal(await existing.evaluate(() => localStorage.getItem('accessToken')), null);
    await existing.close();

    const legacy = await pageFor({ logged: false, legacy: true });
    await legacy.waitForSelector('input[type=password]');
    assert.ok(!(await legacy.$eval('#root', node => node.textContent)).includes('IA-MNS'));
    await legacy.close();
    console.log('PASS: pedido inválido, login PDT, confirmação, código no callback, sessão existente, erro e login legado');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
