const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('esbuild');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');
const { clickText, withApiBrowser } = require('./api-browser-journey.cjs');

const statusPath = '/api/dre/monthly-result-consolidations';
const previewPath = '/api/dre/consolidation/dry-run';
const confirmPath = '/api/dre/consolidation/confirm';
const reversePath = statusPath + '/reverse';
const actions = 'button[aria-label="Ações"]';
const simulate = 'button[aria-label="Simular consolidacao das linhas diretas"]';
const reverse = 'button[aria-label="Estornar"]';

async function bundleJourney(login) {
  const pageComponent = path.resolve(__dirname, '../src/pages/administrativo/resultado-diario/ResultadoDiarioPage.tsx');
  const result = await build({
    entryPoints: [path.join(__dirname, 'daily-result-journey.fixture.tsx')],
    bundle: true,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    write: false,
    logLevel: 'warning',
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}', JOURNEY_LOGIN: JSON.stringify(login) },
    plugins: [{
      name: 'isolate-application-chrome',
      setup(build) {
        build.onResolve({ filter: /\/components\/Layout$/ }, args => {
          if (args.importer === pageComponent) return { path: 'layout', namespace: 'daily-result-journey' };
        });
        build.onLoad({ filter: /^layout$/, namespace: 'daily-result-journey' }, () => ({
          loader: 'jsx',
          resolveDir: __dirname,
          contents: 'export default function Layout({ children, title }) { return <main className="h-screen overflow-auto p-2"><h1>{title}</h1>{children}</main>; }',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

async function throughHttp(page, method, route, perform, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === route && response.request().method() === method),
    perform(),
  ]);
  assert.equal(response.status(), status, method + ' ' + route);
}

function statusBadge(page, text) {
  return page.waitForFunction(label => [...document.querySelectorAll('[role="dialog"] span')]
    .some(span => span.textContent.trim() === label && span.getClientRects().length), {}, text);
}

async function openStatusList(page, month) {
  await page.locator(actions).click();
  await clickText(page, 'Consolidar Resultado');
  await page.waitForFunction(expected => {
    const months = [...document.querySelectorAll('[role="dialog"] input[type="month"]')];
    return months.length === 2 && months.every(input => input.value === expected);
  }, {}, month);
  await throughHttp(page, 'GET', statusPath, () => clickText(page, 'Pesquisar'));
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('Synthetic main'));
}

async function runDailyResultJourney({ app, prisma, users, password, competence, centers, completeFiscalIntegration }) {
  const bundle = await bundleJourney({ reader: users.reader.email, operator: users.operator.email, password });
  const markup = await dashboardTestDocument('#root{height:100vh;margin:0}body{color:#171717}');
  const { month, storeId } = competence;
  const startPath = '/?' + new URLSearchParams({
    initialDate: month + '-01', finalDate: month + '-31', storeIds: String(storeId),
  });
  const results = () => prisma.monthlyResult.findMany({
    where: { storeId }, orderBy: { costCenterId: 'asc' },
  });
  const closing = () => prisma.monthlyResultConsolidation.findUnique({
    where: { storeId_month: { storeId, month: new Date(month + '-01') } },
  });

  await withApiBrowser({ app, markup, bundle, name: 'daily-result-journey', startPath }, async (page, origin) => {
    await page.waitForSelector('button');
    await throughHttp(page, 'GET', '/api/permissions/' + users.reader.id, () => clickText(page, 'Entrar como leitor'));
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Resultado Diário');
    assert.equal(await page.$(actions), null, 'Read-only operator must not see consolidation actions');

    await page.evaluate(() => localStorage.removeItem('accessToken'));
    await page.goto(origin + startPath, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button');
    await throughHttp(page, 'GET', '/api/permissions/' + users.operator.id, () => clickText(page, 'Entrar como operador'));
    await openStatusList(page, month);
    await statusBadge(page, 'Não consolidado');

    await throughHttp(page, 'POST', previewPath, () => page.locator(simulate).click(), 400);
    await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('2 dia(s) pendente(s)'));
    assert.deepEqual(await results(), []);
    assert.equal(await closing(), null);

    await completeFiscalIntegration();
    await throughHttp(page, 'POST', previewPath, () => page.locator(simulate).click(), 201);
    await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] h3')]
      .some(title => title.textContent.trim() === 'Prévia da consolidação'));
    await clickText(page, 'Confirmar consolidação');
    await clickText(page, 'Cancelar');
    assert.deepEqual(await results(), []);
    assert.equal(await closing(), null);

    await clickText(page, 'Confirmar consolidação');
    await throughHttp(page, 'POST', confirmPath, () => clickText(page, 'Confirmar'));
    await statusBadge(page, 'Consolidado');
    const persisted = await results();
    assert.deepEqual(persisted.map(row => [row.costCenterId, row.recCom]), [[centers[0], 90], [centers[1], 60]]);
    assert.equal((await closing()).consolidatedByUserId, users.operator.id);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await openStatusList(page, month);
    await statusBadge(page, 'Consolidado');
    await page.locator(reverse).click();
    await throughHttp(page, 'POST', reversePath, () => clickText(page, 'Estornar'));
    await statusBadge(page, 'Estornado');
    const reversed = await closing();
    assert.equal(reversed.status, 'REVERSED');
    assert.equal(reversed.reversedByUserId, users.operator.id);
    assert.deepEqual(await results(), persisted);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await openStatusList(page, month);
    await statusBadge(page, 'Estornado');
  });
  console.log('Daily result browser journey passed: fiscal gate, confirmation, reload and reversal with preserved rows.');
}

module.exports = { runDailyResultJourney };
