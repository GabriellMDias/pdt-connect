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

async function checkColumns(page, table, labels) {
  const columns = await page.$$eval(table + ' thead th', cells => cells.map(cell => {
    const caption = cell.querySelector('div.truncate');
    const title = caption?.textContent.trim();
    if (!title || title === 'Detalhes') return null;
    return {
      title,
      clipped: caption.scrollWidth > caption.clientWidth + 1,
      sort: cell.innerText.includes('⇅'),
      resize: !!cell.querySelector('[data-resize-handle="1"]'),
      filter: cell.querySelector('button[aria-haspopup="listbox"]')?.getAttribute('aria-label'),
    };
  }).filter(Boolean));
  assert.deepEqual(columns, labels.map(title => ({
    title, clipped: false, sort: true, resize: true, filter: 'Filtrar ' + title,
  })), table);
  assert.equal(await page.$eval(table, element => element.clientWidth <= element.parentElement.clientWidth), true,
    table + ' deve exibir todas as colunas antes de redimensionar na tela de 1440 px');
}

async function resizeFirstColumn(page, table) {
  const viewport = page.viewport();
  await page.setViewport({ ...viewport, width: 1100 });
  const widths = () => page.$$eval(table + ' thead th', cells => cells.map(cell => cell.getBoundingClientRect().width));
  const handle = await page.waitForSelector(table + ' th:first-child [data-resize-handle="1"]', { visible: true });
  await handle.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const before = await widths();
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 48, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction((selector, width) => document.querySelector(selector).getBoundingClientRect().width > width,
    {}, table + ' th', before[0] + 40);
  const after = await widths();
  assert.ok(Math.abs(after[0] - before[0] - 48) < 2);
  assert.ok(after.slice(1).every((width, i) => Math.abs(width - before[i + 1]) < 2), 'Somente a primeira coluna muda de largura');
  await page.setViewport(viewport);
}

async function filterColumn(page, table, label, option, expectedSelection) {
  const trigger = table + ' button[aria-label="Filtrar ' + label + '"]';
  const menu = '[role="listbox"][aria-multiselectable="true"]';
  await page.locator(trigger).click();
  await page.waitForSelector(menu, { visible: true });
  if (expectedSelection) {
    const selected = await page.$$eval(menu + ' button[role="option"][aria-selected="true"]',
      options => options.map(o => o.title));
    assert.deepEqual(selected, [expectedSelection]);
  }
  const action = option === null ? 'button[title="Limpar filtro"]' : 'button[role="option"][title="' + option + '"]';
  await page.locator(menu + ' ' + action).click();
  await page.waitForSelector(trigger + '[aria-pressed="' + (option !== null) + '"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector(menu, { hidden: true });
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
    const daily = 'table[aria-label="Resumo Diário"]';
    await contains(daily + ' tfoot', '1.719,55');
    const views = '[aria-label="Visualização"]';
    const tabs = views + ' button[aria-pressed]';
    const activeTab = tabs + '[aria-pressed="true"]';
    const openTab = async label => {
      await page.locator(views + ' ::-p-text(' + label + ')').click();
      await contains(activeTab, label);
    };
    assert.deepEqual(await page.$$eval(tabs, buttons => buttons.map(e => e.innerText)),
      ['Resumo Diário', 'Pagamentos', 'Recebimentos']);
    assert.equal(await page.$eval(activeTab, e => e.innerText), 'Resumo Diário');
    const warnings = /Saldo (?:provisório|parcial|para conferência)|contas? em conferência|conciliações (?:em aberto|não finalizadas)|O dia de hoje ainda está em andamento|Há baixas para conferir|Sem movimentações no período selecionado/i;
    const removedTerms = /Caixa ajustado|Líquido VR|Critério de recebimentos/i;
    const cards = () => page.$$eval('main strong', values => values
      .filter(value => value.innerText.startsWith('R$'))
      .map(value => [value.parentElement.innerText.replace(value.innerText, '').trim(), value.innerText]));
    assert.deepEqual(await cards(), [
      ['Saldo inicial', 'R$ 1.000,00'],
      ['Recebimentos', 'R$ 1.069,55'],
      ['Pagamentos', 'R$ 350,00'],
      ['Saldo final calculado', 'R$ 1.719,55'],
    ]);
    assert.doesNotMatch(await page.$eval('main', e => e.innerText), warnings);
    assert.equal(await page.$('[aria-label="Critério de recebimentos"]'), null);
    await page.hover('button[aria-label="Como o fluxo é calculado"]');
    await contains('[role="tooltip"]', 'Os recebimentos entram na data da baixa.');
    assert.doesNotMatch(await page.$eval('main', e => e.innerText), removedTerms);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role="tooltip"]', { hidden: true });
    await checkColumns(page, daily, ['Data', 'Saldo inicial', 'Recebimentos', 'Fornecedores', 'Adiantamentos', 'Total pago', 'Saldo operacional', 'Saldo final']);
    await resizeFirstColumn(page, daily);
    const chart = 'button[aria-label^="Abertura, R$"]';
    assert.equal(await page.$(chart), null);
    const download = await captureExports(page);
    const sheet = async () => {
      const workbook = XLSX.read(await download('Excel'));
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
      assert.doesNotMatch(rows.flat().join(' '), removedTerms);
      assert.doesNotMatch(rows.flat().join(' '), warnings);
      return rows;
    };
    const readPDF = async () => {
      const pdf = await download('PDF');
      assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
      const text = pdf.toString('latin1');
      assert.doesNotMatch(text, removedTerms);
      assert.doesNotMatch(text, warnings);
      return text;
    };
    const summary = await sheet();
    assert.deepEqual(summary[0].slice(3, 7), ['Fornecedores', 'Adiantamentos', 'Total pago', 'Saldo operacional']);
    assert.deepEqual(summary.at(-1).slice(0, 8), ['Período', 1000, 1069.55, 200, 150, 350, 719.55, 1719.55]);
    assert.match(summary.at(-1)[8], /Loja 01.*Consulta em/);
    assert.match(await readPDF(), /1\.719,55/);
    await filterColumn(page, daily, 'Data', '12/05/2025');
    await contains(daily + ' tfoot', 'Total filtrado');
    const daySummary = await sheet();
    assert.equal(daySummary.length, 3);
    assert.equal(daySummary[1][0], '12/05/2025');
    assert.deepEqual(daySummary.at(-1).slice(1, 8), daySummary[1].slice(1, 8));
    assert.equal((await cards()).at(-1)[1], 'R$ 1.719,55');
    await filterColumn(page, daily, 'Data', null);
    await click('Mostrar gráfico');
    await page.waitForSelector('button[aria-label="13/05/2025, R$ 1.719,55"]', { visible: true });
    await click('Ocultar gráfico');
    await page.waitForSelector(chart, { hidden: true });
    await page.locator('button ::-p-text(Saldo inicial)').click();
    await contains('[role="dialog"]', 'Banco Verde');
    await contains('[role="dialog"]', 'Contas com saldo');
    const opening = '[role="dialog"] table';
    await checkColumns(page, opening, ['Banco ou caixa', 'Contas com saldo', 'Em aberto', 'Conciliação', 'Saldo (R$)']);
    assert.doesNotMatch(await page.$eval('[role="dialog"]', e => e.innerText), warnings);
    await filterColumn(page, opening, 'Conciliação', 'Não finalizada');
    await contains(opening + ' tfoot', '1.100,25');
    const grouping = '[aria-label="Agrupamento do saldo inicial"]';
    await page.focus(grouping);
    await page.select(grouping, 'account');
    await contains(opening + ' tfoot', '1.000,00');
    await contains('[role="dialog"]', '09/05/2025');
    await contains('[role="dialog"]', 'Não finalizada');
    await checkColumns(page, opening, ['Banco ou caixa', 'Loja', 'Data do saldo', 'Conciliação', 'Saldo (R$)']);
    assert.doesNotMatch(await page.$eval('[role="dialog"]', e => e.innerText), warnings);
    await page.keyboard.press('Escape');
    await page.waitForSelector('[role="dialog"]', { hidden: true });

    const payments = 'table[aria-label="Pagamentos"]';
    const receipts = 'table[aria-label="Recebimentos"]';
    const checkEntryToolbar = async label => {
      assert.equal(await page.$eval(activeTab, e => e.innerText), label);
      assert.equal(await page.$('[aria-label="Tipo de lançamento"]'), null);
      assert.equal(await page.$('section input[type="search"], [aria-label="Buscar lançamentos"]'), null);
      assert.equal(await page.$('section select'), null, 'Dia e origem são filtros de coluna');
      assert.doesNotMatch(await page.$eval('section', e => e.innerText), /Valores em R\$|Lançamentos de/);
    };
    await openTab('Pagamentos');
    await contains(payments + ' tfoot', '350,00');
    await checkEntryToolbar('Pagamentos');
    await openTab('Resumo Diário');
    await page.locator('button[aria-label="Fornecedores em 10/05/2025, R$ 0,00"]').click();
    await contains('section', 'Nenhum lançamento');
    await checkEntryToolbar('Pagamentos');
    await filterColumn(page, payments, 'Data de pagamento', null, '10/05/2025');
    await contains(payments + ' tfoot', '200,00');
    await checkColumns(page, payments, ['Data de pagamento', 'Tipo', 'Documento', 'Fornecedor', 'Forma', 'Valor', 'Acréscimos', 'Deduções', 'Saída']);
    assert.equal((await cards()).length, 4);
    assert.doesNotMatch(await page.$eval('section', e => e.innerText), /Parcelas e acréscimos|Deduções e abatimentos|Adiantamentos pagos/);
    await filterColumn(page, payments, 'Data de pagamento', '10/05/2025');
    await contains(payments, 'Nenhum lançamento');
    await filterColumn(page, payments, 'Data de pagamento', null, '10/05/2025');
    await contains(payments + ' tfoot', '200,00');
    const suppliers = await sheet();
    assert.deepEqual(suppliers.slice(1, -1).map(row => row[5]), ['Fornecedor', 'Fornecedor']);
    assert.equal(suppliers.at(-1)[9], 200);
    await filterColumn(page, payments, 'Tipo', null, 'Fornecedor');
    await contains(payments + ' tfoot', '350,00');
    await openTab('Resumo Diário');
    await page.locator('button[aria-label="Adiantamentos em 10/05/2025, R$ 150,00"]').click();
    await contains(payments + ' tfoot', '150,00');
    await checkEntryToolbar('Pagamentos');
    await page.locator('button[aria-label="Detalhar 700 de 10/05/2025"]').click();
    await contains(payments, 'Restante em 13/05/2025 R$ 35,00');
    await filterColumn(page, payments, 'Data de pagamento', null, '10/05/2025');
    const advances = await sheet();
    assert.deepEqual(advances.slice(1, -1).map(row => row[5]), ['Adiantamento']);
    assert.equal(advances.at(-1)[9], 150);
    await filterColumn(page, payments, 'Tipo', null, 'Adiantamento');
    await contains(payments + ' tfoot', '350,00');
    await openTab('Resumo Diário');
    await page.locator('button[aria-label="Ver lançamentos de 11/05/2025"]').click();
    await contains(payments, 'Nenhum lançamento');
    await filterColumn(page, payments, 'Data de pagamento', null, '11/05/2025');
    await contains(payments + ' tfoot', '350,00');
    await openTab('Resumo Diário');
    await page.locator('button[aria-label="Ver lançamentos de 12/05/2025"]').click();
    await page.waitForSelector(payments + ' button[aria-label="Filtrar Data de pagamento"][aria-pressed="true"]');
    await page.locator('button[aria-label="Detalhar 1234-1 de 12/05/2025"]').click();
    await contains(payments, 'Adiantamento 700');
    await openTab('Recebimentos');
    await contains(receipts + ' tfoot', '344,55');
    await checkEntryToolbar('Recebimentos');
    await filterColumn(page, receipts, 'Data de baixa', null, '12/05/2025');
    await contains(receipts + ' tfoot', '1.069,55');
    assert.equal((await cards()).length, 4);
    assert.doesNotMatch(await page.$eval('main', e => e.innerText), warnings);
    const amounts = ['Valor da baixa', 'Ajustes', 'Valor recebido'];
    await checkColumns(page, receipts, ['Data de baixa', 'Origem', 'Documento', 'Forma', 'Tratamento', ...amounts]);
    assert.deepEqual(await page.$$eval(receipts + ' tfoot td', cells => cells.slice(5, 8).map(e => e.innerText)),
      ['1.428,05', '358,50', '1.069,55']);
    const exportedAmounts = [...amounts, 'Via caixa', 'Compensações', 'Taxas'];
    const allReceipts = await sheet();
    assert.deepEqual(allReceipts[0].slice(6, 12), exportedAmounts);
    assert.deepEqual(allReceipts.at(-1).slice(6, 12), [1428.05, 358.5, 1069.55, 300, 50, 8.5]);
    await filterColumn(page, receipts, 'Origem', 'Caixa');
    await contains(receipts + ' tfoot', '791,50');
    await contains(receipts + ' th:has([aria-label="Filtrar Origem"])', '⇅');
    const valueHeader = receipts + ' th:has([aria-label="Filtrar Valor recebido"])';
    await page.locator(valueHeader + ' div.truncate').click();
    await contains(valueHeader, '▲');
    const visibleAmounts = () => page.$$eval(receipts + ' tbody tr td:nth-child(8)', cells => cells.map(e => e.innerText));
    assert.deepEqual(await visibleAmounts(), ['196,50', '295,00', '300,00']);
    const cash = await sheet();
    assert.deepEqual(cash.slice(1, -1).map(row => row[3]), ['Caixa', 'Caixa', 'Caixa']);
    assert.deepEqual(cash.slice(1, -1).map(row => row[8]), [196.5, 295, 300]);
    assert.deepEqual(cash.at(-1).slice(6, 12), [800, 8.5, 791.5, 0, 0, 8.5]);
    await page.locator(valueHeader + ' div.truncate').click();
    await contains(valueHeader, '▼');
    assert.deepEqual(await visibleAmounts(), ['300,00', '295,00', '196,50']);
    await filterColumn(page, receipts, 'Forma', 'Cartão');
    await contains(receipts + ' tfoot', '491,50');
    const cardsOnly = await sheet();
    assert.deepEqual(cardsOnly.slice(1, -1).map(row => row[8]), [295, 196.5]);
    assert.deepEqual(cardsOnly.at(-1).slice(6, 12), [500, 8.5, 491.5, 0, 0, 8.5]);
    await filterColumn(page, receipts, 'Forma', null, 'Cartão');
    await contains(receipts + ' tfoot', '791,50');
    await filterColumn(page, receipts, 'Data de baixa', '12/05/2025');
    await contains(receipts + ' tfoot', '196,50');
    await page.locator('button[aria-label="Detalhar 1 de 12/05/2025"]').click();
    await contains(receipts, 'Taxas R$ 3,50');
    assert.doesNotMatch(await page.$eval(receipts, e => e.innerText), removedTerms);
    assert.equal(await page.$eval(receipts + ' button[aria-label="Filtrar Origem"]', e => e.getAttribute('aria-pressed')), 'true');
    assert.deepEqual((await sheet()).at(-1).slice(6, 12), [200, 3.5, 196.5, 0, 0, 3.5]);
    const receiptPDF = await readPDF();
    for (const label of exportedAmounts) assert.ok(receiptPDF.includes(label), label);
    assert.match(receiptPDF, /196,50/);
    await filterColumn(page, receipts, 'Data de baixa', null, '12/05/2025');
    await contains(receipts + ' tfoot', '791,50');
    await filterColumn(page, receipts, 'Origem', null);
    await contains(receipts + ' tfoot', '1.069,55');
    await filterColumn(page, receipts, 'Origem', 'Convênio');
    await contains(receipts + ' tfoot', '100,05');
    const filtered = await sheet();
    assert.equal(filtered.length, 3);
    assert.equal(filtered[1][3], 'Convênio');
    assert.equal(filtered.at(-1)[8], 100.05);
    await filterColumn(page, receipts, 'Forma', 'Cartão');
    await contains(receipts, 'Nenhum lançamento');
    await openTab('Resumo Diário');

    await erp.query('REVOKE SELECT ON banco FROM pdt_catalog');
    try {
      await consult(500);
      await contains('[role="alert"]', 'Não foi possível consultar');
      assert.equal(await page.$('table'), null);
    } finally { await erp.query('GRANT SELECT ON banco TO pdt_catalog'); }
    await consult(200);
    await contains('table tfoot', '1.719,55');
    assert.equal(await page.$(chart), null);
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await page.setViewport({ width: 390, height: 844 });
    await page.locator('button[aria-label="Ver lançamentos de 10/05/2025"]').click();
    await contains(payments, '700');
    await openTab('Recebimentos');
    await contains(receipts, 'Crédito rotativo');
    assert.deepEqual(await page.$$eval('table th', cells => cells
      .filter(cell => cell.scrollWidth > cell.clientWidth + 1)
      .map(cell => cell.innerText)), []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  });
  console.log('Fluxo de Caixa Real com resumo, saldo, compensações, filtros, exportações, erro e nova consulta verificados.');
}
module.exports = { runFluxoRealJourney };
