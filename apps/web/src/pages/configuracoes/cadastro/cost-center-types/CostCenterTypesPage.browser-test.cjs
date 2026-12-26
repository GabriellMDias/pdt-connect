const assert = require('node:assert/strict');
const { test } = require('node:test');
const { build } = require('esbuild');
const puppeteer = require('puppeteer');
const { dashboardTestDocument } = require('../../../../features/dashboard-builder/browser-test-support.cjs');

test('manual allocation retries preserve the creation key or the original VR type until the form closes', async () => {
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import Page from './CostCenterTypesPage';
        createRoot(document.getElementById('root')).render(<Page />);`,
      resolveDir: __dirname,
      loader: 'tsx',
    },
    bundle: true, write: false, platform: 'browser', jsx: 'automatic', loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"development"' },
    plugins: [{
      name: 'allocation-shell',
      setup(builder) {
        const modules = {
          Layout: 'export default ({ children }) => <main>{children}</main>',
          useAuth: 'export const useAuth = () => ({ token: "synthetic" })',
          tableExport: 'export const exportToPDF = () => {}, exportToXLSX = () => {}',
        };
        builder.onResolve({ filter: /\/(Layout|useAuth|tableExport)$/ }, args => ({
          path: args.path.split('/').pop(), namespace: 'shell',
        }));
        builder.onLoad({ filter: /.*/, namespace: 'shell' }, args => ({
          contents: modules[args.path], resolveDir: __dirname, loader: 'tsx',
        }));
      },
    }],
  });
  const html = await dashboardTestDocument();
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    const posts = [];
    const patches = [];
    const otherKeys = [];
    const rows = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewport({ width: 1500, height: 1050 });
    await page.setRequestInterception(true);
    // A synthetic HTTP origin exercises an intranet without crypto.randomUUID().
    const origin = 'http://rateio.test';
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin) return request.abort();
      if (url.pathname === '/') return request.respond({ contentType: 'text/html', body: html });
      const respond = (body, status = 200) => request.respond({
        status, contentType: 'application/json', body: JSON.stringify(body),
      });
      const key = request.headers()['idempotency-key'];
      const route = request.method() + ' ' + url.pathname;
      if (route === 'POST /api/cost-centers/create-cost-center-type') {
        const body = JSON.parse(request.postData());
        posts.push({ key, body });
        if (posts.length < 3) return respond({ message: 'Falha simulada ' + posts.length }, 500);
        if (posts.length === 3) return respond({ message: 'Dados alterados' }, 409);
        rows.push({ ...body, id: 123, id_costcentertype_vr: 321 });
        return respond(rows[0], 201);
      }
      if (key !== undefined) otherKeys.push(route);
      if (route === 'PATCH /api/cost-centers/update-cost-center-type/123') {
        const patch = JSON.parse(request.postData());
        patches.push(patch);
        if (patch.expectedVrTypeId !== rows[0].id_costcentertype_vr) {
          return respond({ message: 'Vínculo VR alterado ' + patches.length }, 409);
        }
        return respond(rows[0]);
      }
      if (route === 'GET /api/cost-centers/find-all-cost-center-types') return respond(rows);
      if (route === 'GET /api/cost-centers') return respond([{ id: 91, description: 'Centro' }]);
      if (route === 'GET /api/stores/options') return respond([
        { id: 92, description: 'Loja', storeName: 'Outro nome' },
        { id: 93, description: '   ', storeName: 'Filial' },
        { id: 94, description: null, storeName: ' ' },
      ]);
      return request.abort();
    });
    await page.goto(origin);
    assert.equal(await page.evaluate(() => typeof crypto.randomUUID), 'undefined');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const submit = 'form button[type="submit"]:enabled';
    const description = 'input[placeholder="Descricao do tipo de centro de custo"]';
    const centerCode = 'td:nth-child(1) input[placeholder="ID"]';
    const storeCode = 'td:nth-child(2) input[placeholder="ID"]';
    async function openCreate() {
      await page.waitForSelector('button[title="Incluir"]');
      await page.click('button[title="Incluir"]');
      await page.waitForSelector(description);
      await page.type(description, 'Rateio sintético');
      await page.click('button[title="Adicionar linha"]');
      await page.waitForSelector(centerCode, { visible: true });
      await page.type(centerCode, '91');
      await page.type(storeCode, '92');
      await page.waitForSelector(submit);
    }
    async function rejected(message) {
      await page.click(submit);
      await page.waitForFunction(text => document.body.textContent.includes(text), {}, message);
      await page.waitForSelector(submit);
    }
    async function reopenAfterRefresh() {
      await page.reload();
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.waitForSelector('#row-123');
      await page.click('#row-123', { clickCount: 2 });
      await page.waitForSelector(submit);
    }

    await openCreate();
    for (const [code, label] of [['93', 'Filial'], ['94', '-'], ['92', 'Loja']]) {
      await page.click(storeCode, { clickCount: 3 });
      await page.keyboard.press('Backspace');
      await page.type(storeCode, code);
      await page.waitForFunction(expected => document.querySelector('input[placeholder="Loja"]').value === expected, {}, label);
    }
    await rejected('Falha simulada 1');
    const v4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;
    assert.match(posts[0].key, v4);
    assert.deepEqual(posts[0].body, {
      description: 'Rateio sintético', activeStatus: true, verified: false,
      useParticipationStore: false, useParticipationCostCenter: true,
      costCenterTypeItems: [{ costCenterId: 91, storeId: 92, percentage: 100, participation: true }],
    });
    await rejected('Falha simulada 2');
    assert.deepEqual(posts[1], posts[0]);
    await page.type(description, ' modificado');
    await rejected('Dados alterados');
    assert.equal(posts[2].key, posts[0].key);
    assert.notEqual(posts[2].body.description, posts[0].body.description);
    await page.click('button[title="Voltar"]');

    await openCreate();
    await page.click(submit);
    await page.waitForSelector('#row-123');
    assert.match(posts[3].key, v4);
    assert.notEqual(posts[3].key, posts[0].key);
    assert.deepEqual(posts[3].body, posts[0].body);
    assert.ok(posts.every(({ body }) => !('expectedVrTypeId' in body)));

    await page.click('#row-123', { clickCount: 2 });
    await page.waitForSelector(submit);
    // The server now links the same local record to a different VR type.
    rows[0].id_costcentertype_vr = 654;
    await rejected('Vínculo VR alterado 1');
    assert.deepEqual(patches[0], {
      expectedVrTypeId: 321, activeStatus: true,
      useParticipationStore: false, useParticipationCostCenter: true,
      costCenterTypeItems: posts[0].body.costCenterTypeItems,
    });
    await rejected('Vínculo VR alterado 2');
    assert.deepEqual(patches[1], patches[0]);

    await reopenAfterRefresh();
    await page.click(submit);
    await page.waitForSelector('#row-123');
    assert.equal(patches.length, 3);
    assert.deepEqual(patches[2], { ...patches[0], expectedVrTypeId: 654 });

    delete rows[0].id_costcentertype_vr;
    await reopenAfterRefresh();
    await rejected('Não foi possível identificar o vínculo VR');
    assert.equal(patches.length, 3);
    await page.click('button[title="Voltar"]');
    assert.deepEqual(otherKeys, []);

    await page.evaluate(() => {
      crypto.getRandomValues = () => { throw new Error('Synthetic entropy failure'); };
    });
    await openCreate();
    await rejected('Não foi possível gerar a chave do cadastro');
    assert.equal(posts.length, 4);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
