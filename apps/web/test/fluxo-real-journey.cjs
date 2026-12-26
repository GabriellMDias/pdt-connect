const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('esbuild');
const XLSX = require('xlsx');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');
const { clickText, withApiBrowser } = require('./api-browser-journey.cjs');

async function bundleJourney(login) {
  const result = await build({
    entryPoints: [path.join(__dirname, 'fluxo-real-journey.fixture.tsx')],
    bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', write: false,
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}', JOURNEY_LOGIN: JSON.stringify(login) },
    plugins: [{
      name: 'isolate-application-chrome',
      setup(build) {
        build.onResolve({ filter: /\/components\/Layout$/ }, () => ({ path: 'layout', namespace: 'fluxo-real' }));
        build.onLoad({ filter: /^layout$/, namespace: 'fluxo-real' }, () => ({
          loader: 'jsx', resolveDir: __dirname,
          contents: 'export default function Layout({ children, title }) { return <main className="h-screen overflow-auto p-2"><h1>{title}</h1>{children}</main>; }',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

// Inspecionar os arquivos reais criados pelos exportadores sem gravar downloads.
async function captureExports(page) {
  const client = await page.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'deny' });
  await page.evaluate(() => {
    const create = URL.createObjectURL.bind(URL);
    window.exports = [];
    URL.createObjectURL = blob => {
      const reader = new FileReader();
      reader.onload = () => window.exports.push(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
      return create(blob);
    };
  });
  return async label => {
    await page.locator('button[title^="Exportar ' + label + '"]').click();
    await page.waitForFunction(() => window.exports.length > 0);
    return Buffer.from(await page.evaluate(() => window.exports.shift()), 'base64');
  };
}

async function runFluxoRealJourney({ app, users, password }, erp) {
  const bundle = await bundleJourney({ email: users.reader.email, password });
  const markup = await dashboardTestDocument('#root{height:100vh;margin:0}body{color:#171717;font-family:system-ui}');
  const startPath = '/?initialDate=2025-05-10&finalDate=2025-05-13&storeIds=1';
  await withApiBrowser({ app, markup, bundle, startPath, name: 'fluxo-real-journey' }, async (page) => {
    const click = text => clickText(page, text);
    const contains = (selector, text) => page.waitForFunction((selector, text) =>
      document.querySelector(selector)?.innerText.includes(text), {}, selector, text);
    const consult = async status => {
      const [response] = await Promise.all([
        page.waitForResponse(r => new URL(r.url()).pathname === '/api/financeiro/fluxo-real'),
        click('Consultar'),
      ]);
      assert.equal(response.status(), status);
    };
    await page.waitForSelector('button');
    await click('Entrar');
    await contains('[aria-label="Lojas"]', 'Loja 01');
    await consult(200);
    await contains('main', '1.719,55');
    const download = await captureExports(page);
    const sheet = async () => {
      const workbook = XLSX.read(await download('Excel'));
      return XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
    };
    const summary = await sheet();
    assert.deepEqual(summary.at(-1).slice(0, 8), ['Período', 1000, 1069.55, 200, 150, 350, 719.55, 1719.55]);
    assert.match(summary.at(-1)[8], /Loja 01.*provisório/);
    const pdf = await download('PDF');
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.match(pdf.toString('latin1'), /1\.719,55/);
    await click('Ocultar gráfico');
    await click('Mostrar gráfico');
    await page.locator('button ::-p-text(Saldo inicial)').click();
    await contains('[role="dialog"]', 'Banco Verde');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role="dialog"]', { hidden: true });

    await page.locator('button[aria-label="Ver lançamentos de 12/05/2025"]').click();
    const select = '[aria-label="Dia dos lançamentos"]';
    await page.waitForSelector(select);
    assert.equal(await page.$eval(select, e => e.value), '2025-05-12');
    await page.locator('button[aria-label^="Detalhar 1234-1 "]').click();
    await contains('table', 'Adiantamento 700');
    await click('Só adiantamentos');
    await contains('main', 'Nenhum lançamento');
    await page.select(select, '');
    await contains('table', '35,00');
    await click('Recebimentos');
    await contains('table', '1.069,55');
    const search = '[aria-label="Buscar lançamentos"]';
    await page.type(search, 'convenio');
    await contains('table', '100,05');
    const filtered = await sheet();
    assert.equal(filtered.length, 3);
    assert.equal(filtered[1][3], 'Convênio');
    assert.equal(filtered.at(-1)[10], 100.05);
    await page.type(search, 'ausente');
    await contains('main', 'Nenhum lançamento');
    await click('Resumo diário');

    await erp.query('REVOKE SELECT ON banco FROM pdt_catalog');
    try {
      await consult(500);
      await contains('[role="alert"]', 'Não foi possível consultar');
      assert.equal(await page.$('table'), null);
    } finally { await erp.query('GRANT SELECT ON banco TO pdt_catalog'); }
    await consult(200);
    await contains('main', '1.719,55');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await page.setViewport({ width: 390, height: 844 });
    await page.locator('button[aria-label="Ver lançamentos de 10/05/2025"]').click();
    await contains('table', '700');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  });
  console.log('Fluxo de Caixa Real com resumo, saldo, compensações, filtros, exportações, erro e nova consulta verificados.');
}
module.exports = { runFluxoRealJourney };
