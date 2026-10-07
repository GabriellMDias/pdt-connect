const assert = require('node:assert/strict');
const { build } = require('esbuild');
const puppeteer = require('../../../../api/node_modules/puppeteer');

const IA = 'https://ia.example.test';
const PDT = 'https://pdt.example.test';
const REDIRECT = `${IA}/api/identity/pdt/callback`;

// IA-MNS simulado: pede a prova ao PDT e guarda a resposta recebida.
const iaFrame = `<!doctype html><script>
window.answers = []; window.themes = [];
addEventListener('message', event => { if (event.origin !== ${JSON.stringify(PDT)}) return; if (event.data.type === 'ia-mns:host-theme') window.themes.push(event.data.theme); else window.answers.push(event.data); });
window.ask = (state) => parent.postMessage({ v: 1, type: 'ia-mns:auth-request', requestId: 'r-' + state, provider: 'pdt', state, code_challenge: 'c'.repeat(43) }, ${JSON.stringify(PDT)});
</script>`;

const harness = `
import {createRoot} from 'react-dom/client';
import {AuthContext} from '../../context/AuthContext';
import IaMnsPage from './IaMnsPage';
window.calls=[];
window.fetch=async(url,options={})=>{
  window.calls.push({url,options});
  if(url==='/api/ia-mns/host') return window.hostDown
    ? new Response(JSON.stringify({message:'O IA-MNS ainda não foi configurado nos parâmetros do PDT Connect.'}),{status:503})
    : new Response(JSON.stringify({origin:${JSON.stringify(IA)},embedUrl:${JSON.stringify(`${IA}/embed/pdt`)},clientId:'ia-mns',redirectUri:${JSON.stringify(REDIRECT)}}));
  if(url==='/api/auth/integrations/authorize'){
    if(window.expired) return new Response('{}',{status:401});
    const body=JSON.parse(options.body);
    return new Response(JSON.stringify({redirectUrl:${JSON.stringify(REDIRECT)}+'?code='+'k'.repeat(43)+'&state='+body.state+'&iss='+encodeURIComponent('https://pdt.example.test')}));
  }
  return new Response('{}',{status:404});
};
createRoot(document.getElementById('root')).render(
  <AuthContext.Provider value={{isAuthenticated:true,token:'pdt-jwt',user:{name:'Pessoa'},permissions:['ia-mns:acessar'],userId:7}}>
    <IaMnsPage/>
  </AuthContext.Provider>);
`;

// O Layout real depende de menus e notificações; aqui só a tela importa.
const layoutStub = {
  name: 'layout-stub',
  setup(builder) {
    builder.onResolve({ filter: /components\/Layout$/ }, () => ({ path: 'layout-stub', namespace: 'stub' }));
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
      contents: 'export default function Layout({children,title}){return <section aria-label={title} style={{height:"600px"}}>{children}</section>}',
      loader: 'tsx',
      resolveDir: __dirname,
    }));
  },
};

async function main() {
  const result = await build({
    stdin: { contents: harness, resolveDir: __dirname, sourcefile: 'ia-mns-harness.tsx', loader: 'tsx' },
    bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', plugins: [layoutStub],
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await puppeteer.launch({ headless: true });
  try {
    async function pageFor(settings) {
      const page = await browser.newPage();
      page.on('pageerror', error => console.error(error));
      await page.setRequestInterception(true);
      page.on('request', req => {
        if (req.url().startsWith(`${IA}/embed/pdt`)) req.respond({ status: 200, contentType: 'text/html', body: iaFrame });
        else if (req.url().startsWith(`${PDT}/`)) req.respond({ status: 200, contentType: 'text/html', body: '<div id="root"></div>' });
        else req.abort();
      });
      await page.goto(`${PDT}/ia-mns`);
      await page.evaluate(settings => Object.assign(window, settings), settings);
      await page.addScriptTag({ content: result.outputFiles[0].text });
      return page;
    }
    const frameOf = async page => {
      await page.waitForSelector('iframe[title="IA-MNS"]');
      const handle = await page.$('iframe[title="IA-MNS"]');
      const frame = await handle.contentFrame();
      await frame.waitForFunction(() => typeof window.ask === 'function');
      return { frame, handle };
    };
    const authorizeCalls = page => page.evaluate(() => window.calls.filter(call => call.url === '/api/auth/integrations/authorize'));

    const page = await pageFor({});
    const { frame, handle } = await frameOf(page);
    assert.equal(await handle.evaluate(node => node.src), `${IA}/embed/pdt?theme=light`);
    // O tema do PDT vai ao IA-MNS ao carregar e a cada troca.
    await frame.waitForFunction(() => window.themes.length === 1);
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await frame.waitForFunction(() => window.themes.length === 2);
    assert.deepEqual(await frame.evaluate(() => window.themes), ['light', 'dark']);
    assert.equal(await handle.evaluate(node => node.referrerPolicy), 'no-referrer');
    const state = 's'.repeat(43);
    await frame.evaluate(state => window.ask(state), state);
    await frame.waitForFunction(() => window.answers.length === 1);
    const [answer] = await frame.evaluate(() => window.answers);
    assert.deepEqual(answer, { v: 1, type: 'ia-mns:auth-response', requestId: `r-${state}`, code: 'k'.repeat(43), state, iss: PDT });
    const [call] = await authorizeCalls(page);
    assert.equal(call.options.headers.Authorization, 'Bearer pdt-jwt');
    assert.deepEqual(JSON.parse(call.options.body), {
      client_id: 'ia-mns', redirect_uri: REDIRECT, state, code_challenge: 'c'.repeat(43), code_challenge_method: 'S256',
    });

    // Mensagens que não vêm do próprio iframe na origem do IA-MNS são ignoradas.
    await page.evaluate(() => window.postMessage({ v: 1, type: 'ia-mns:auth-request', requestId: 'x', provider: 'pdt', state: 'z'.repeat(43), code_challenge: 'c'.repeat(43) }, '*'));
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.equal((await authorizeCalls(page)).length, 1);
    await page.close();

    const expired = await pageFor({ expired: true });
    const ended = await frameOf(expired);
    await ended.frame.evaluate(state => window.ask(state), 'e'.repeat(43));
    await ended.frame.waitForFunction(() => window.answers.length === 1);
    assert.deepEqual(await ended.frame.evaluate(() => window.answers[0]), {
      v: 1, type: 'ia-mns:auth-error', requestId: `r-${'e'.repeat(43)}`, error: 'pdt_login_required',
    });
    await expired.close();

    const down = await pageFor({ hostDown: true });
    await down.waitForSelector('[role=alert]');
    assert.match(await down.$eval('[role=alert]', node => node.textContent), /não foi configurado/);
    assert.equal(await down.$('iframe'), null);
    await down.close();
    console.log('PASS: iframe do IA-MNS com o tema do PDT, código PDT para o fluxo pendente, origem estranha ignorada, sessão PDT expirada e IA-MNS não configurado');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
