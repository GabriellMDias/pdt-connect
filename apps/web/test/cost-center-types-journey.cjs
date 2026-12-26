const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');
const { clickText, withApiBrowser } = require('./api-browser-journey.cjs');

const createPath = '/api/cost-centers/create-cost-center-type';
const listPath = '/api/cost-centers/find-all-cost-center-types';
const description = 'Rateio sintético';
const descriptionField = 'input[placeholder="Descricao do tipo de centro de custo"]';
const centerField = 'td:nth-child(1) input[placeholder="ID"]';
const storeField = 'td:nth-child(2) input[placeholder="ID"]';

async function bundleJourney(login) {
  const result = await build({
    stdin: {
      resolveDir: __dirname, loader: 'tsx',
      contents: `
        import { createRoot } from 'react-dom/client';
        import { BrowserRouter } from 'react-router-dom';
        import { AuthProvider } from '../src/context/AuthProvider';
        import { useAuth } from '../src/hooks/useAuth';
        import { fetchMyNotifications } from '../src/services/notifications';
        import Page from '../src/pages/configuracoes/cadastro/cost-center-types/CostCenterTypesPage';
        // Exercise the inbox client without mounting the shell's long-lived EventSource.
        window.readInbox = () => fetchMyNotifications(localStorage.getItem('accessToken'));
        function Entry() {
          const { isAuthenticated, loginUser } = useAuth();
          if (isAuthenticated) return <Page />;
          return <button onClick={() => loginUser(JOURNEY_LOGIN.email, JOURNEY_LOGIN.password)}>Entrar</button>;
        }
        createRoot(document.getElementById('root')).render(
          <BrowserRouter><AuthProvider><Entry /></AuthProvider></BrowserRouter>
        );`,
    },
    bundle: true, platform: 'browser', jsx: 'automatic', write: false,
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}', JOURNEY_LOGIN: JSON.stringify(login) },
    plugins: [{
      name: 'isolate-application-chrome',
      setup(builder) {
        builder.onResolve({ filter: /\/components\/Layout$/ }, () => ({ path: 'layout', namespace: 'allocation' }));
        builder.onLoad({ filter: /^layout$/, namespace: 'allocation' }, () => ({
          loader: 'jsx', resolveDir: __dirname,
          contents: 'export default ({ children }) => <main className="h-screen overflow-auto p-2">{children}</main>',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

async function runCostCenterTypesJourney({ app, users, password, afterFailure }) {
  const bundle = await bundleJourney({ email: users.full.email, password });
  const markup = await dashboardTestDocument('#root{height:100vh;margin:0}body{color:#171717}');
  await withApiBrowser({ app, markup, bundle, name: 'cost-center-types-journey' }, async page => {
    const posts = [];
    const otherKeys = [];
    const responses = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      const key = request.headers()['idempotency-key'];
      if (request.method() === 'POST' && path === createPath) {
        posts.push({ key, body: request.postData() });
      } else if (key !== undefined) otherKeys.push(path);
    });
    page.on('response', response => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/api/')) responses.push({ path, status: response.status() });
    });
    async function submit(status) {
      const [reply] = await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === createPath && r.request().method() === 'POST'),
        clickText(page, 'Cadastrar'),
      ]);
      assert.equal(reply.status(), status);
      return reply.json();
    }

    await page.waitForSelector('button');
    await clickText(page, 'Entrar');
    await page.locator('button[title="Incluir"]').click();
    await page.waitForSelector(descriptionField);
    await page.type(descriptionField, description);
    await clickText(page, 'Adicionar item');
    await page.waitForSelector(centerField, { visible: true });
    await page.type(centerField, '9101');
    await page.type(storeField, '9201');
    await page.waitForFunction(() =>
      document.querySelector('input[placeholder="Centro de custo"]').value === 'Synthetic center 9101' &&
      document.querySelector('input[placeholder="Loja"]').value === 'Synthetic store 9201');

    const error = await submit(500);
    assert.match(error.message, /rateio foi salvo.*reenvie os mesmos dados sem fechar o formulário/i);
    await page.waitForFunction(message => document.body.innerText.includes(message), {}, error.message);
    await page.waitForSelector('form button[title="Cadastrar"]:enabled');
    assert.equal(await page.$eval(descriptionField, input => input.value), description);
    assert.equal(await page.$eval(centerField, input => input.value), '9101');
    assert.equal(await page.$eval(storeField, input => input.value), '9201');
    assert.equal(posts.length, 1);
    const { key, body } = posts[0];
    assert.match(key, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i);
    assert.deepEqual(JSON.parse(body).costCenterTypeItems, [
      { costCenterId: 9101, storeId: 9201, percentage: 100, participation: true },
    ]);
    const pendingInbox = await page.evaluate(() => window.readInbox());
    assert.equal(pendingInbox.total, 0);
    assert.deepEqual(pendingInbox.items, []);
    const id = await afterFailure(key);

    const saved = await submit(201);
    assert.equal(saved.id, id);
    assert.deepEqual(posts[1], posts[0]);
    const row = '#row-' + id;
    await page.waitForSelector(row, { visible: true });
    assert.equal(await page.$(descriptionField), null);
    assert.ok(await page.$eval(row, (tr, label) => tr.innerText.includes(label), description));
    await page.reload();
    await page.waitForSelector(row, { visible: true });
    const inbox = await page.evaluate(() => window.readInbox());
    assert.equal(inbox.total, 1);
    assert.equal(inbox.unreadCount, 1);
    assert.equal(inbox.items.length, 1);
    const [entry] = inbox.items;
    assert.equal(entry.userId, users.full.id);
    assert.equal(entry.readAt, null);
    assert.equal(entry.notification.type, 'cost-center-type.created');
    assert.deepEqual(entry.notification.data, { costCenterTypeId: id });
    assert.ok(entry.notification.message.includes(description));
    assert.equal(posts.length, 2);
    assert.deepEqual(otherKeys, []);
    assert.deepEqual(responses.filter(r => r.status >= 400), [{ path: createPath, status: 500 }]);
    for (const route of ['/api/account/me', '/api/permissions/' + users.full.id, '/api/cost-centers', '/api/stores/options', listPath]) {
      assert.ok(responses.some(r => r.path === route && r.status === 200), 'GET ' + route);
    }
  });
}

module.exports = { runCostCenterTypesJourney };
