const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { test } = require('node:test');
const puppeteer = require('puppeteer');

const web = resolve(__dirname, '..');
const specPath = 'references/api/display-device.openapi.json';

async function viteServer(t, mode) {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: web,
    mode,
    cacheDir: 'node_modules/.vite-documentation-test-' + mode,
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false },
    logLevel: 'error',
  });
  t.after(() => server.close());
  await new Promise((ready, fail) => {
    server.httpServer.once('error', fail);
    server.httpServer.listen(0, '127.0.0.1', ready);
  });
  return { base: 'http://127.0.0.1:' + server.httpServer.address().port, server };
}

test('the Web dev server navigates Markdown, search and OpenAPI in the browser', { timeout: 120000 }, async (t) => {
  const { base } = await viteServer(t, 'development');
  const browser = await puppeteer.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  const unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === base && !url.pathname.startsWith('/api/')) return request.continue();
    unexpected.push(url.pathname);
    return request.abort();
  });
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(base + '/docs');
  const heading = async expected => page.waitForFunction(
    expected => document.querySelector('main h1')?.textContent === expected, {}, expected);
  await heading('Documentação do PDT Connect');
  await page.click('.docs-quick-links a[href="/docs/api"]');
  await heading('Contratos da API');
  const anchor = 'contrato-verificável-do-dispositivo-display';
  await page.click('.docs-outline a[href="#' + encodeURIComponent(anchor) + '"]');
  assert.equal(decodeURIComponent(new URL(page.url()).hash.slice(1)), anchor);
  assert.equal(await page.$eval('[id="' + anchor + '"]', element => element.tagName), 'H2');

  await page.type('input[name="busca"]', 'dicionario');
  await page.keyboard.press('Enter');
  await heading('Resultados da busca');
  await page.waitForSelector('.docs-results a[href="/docs/database/data-dictionary"]');
  await page.waitForSelector('.docs-results a[href="/docs/references/api/data-dictionary.openapi.json"]');

  const navigate = async action => {
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), action()]);
  };
  const search = async text => {
    const input = await page.waitForSelector('input[type="search"]');
    await input.click({ clickCount: 3 });
    await input.type(text);
    await navigate(() => page.keyboard.press('Enter'));
    await heading('Resultados da busca');
  };
  const filter = async name => {
    const scopeLink = '.docs-search-scopes a[href$="escopo=' + name + '"]';
    await navigate(() => page.click(scopeLink));
    await page.waitForSelector(scopeLink + '[aria-current="page"]');
  };

  await search('specificStartLocal');
  await filter('database');
  const table = '.docs-results a[href="/docs/references/database/display#publicdisplaymediaplaylistassignment"]';
  await page.waitForSelector(table);
  assert.match(await page.$eval(table, element => element.closest('li').textContent), /specificStartLocal/);
  assert.equal(await page.$$eval('.docs-results a', links => links.every(link => link.pathname.startsWith('/docs/references/database/'))), true);
  await navigate(() => page.click(table));
  const tableHeading = await page.waitForSelector('#publicdisplaymediaplaylistassignment');
  assert.equal(await tableHeading.evaluate(element => element.textContent), 'public.DisplayMediaPlaylistAssignment');

  await search('SimpleTable');
  await filter('components');
  await page.waitForSelector('.docs-results a[href="/docs/references/components/web#simpletable"]');
  await filter('all');
  await search('/api/displays/content/manifest');
  await filter('api');
  const operationId = 'operacao-get/api/displays/content/manifest';
  const operationUrl = '/docs/' + specPath + '#' + encodeURIComponent(operationId);
  const operation = '.docs-results a[href="' + operationUrl + '"]';
  await page.waitForSelector(operation);
  assert.equal(await page.$eval('.docs-results a', element => element.getAttribute('href')), operationUrl);
  assert.match(await page.$eval(operation, element => element.textContent), /^GET /);

  await page.setViewport({ width: 390, height: 844 });
  await navigate(() => page.click(operation));
  await heading('Dispositivo Display');
  const manifest = await page.waitForSelector('[id="' + operationId + '"][open]');
  assert.match(await manifest.evaluate(element => element.textContent), /Respostas/);
  await page.click('.docs-mobile-nav > summary');
  await page.waitForSelector('.docs-mobile-nav a[aria-current="page"]', { visible: true });
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 8);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const weatherId = 'operacao-get/api/displays/weather';
  await page.goto(base + '/docs/' + specPath + '#' + encodeURIComponent(weatherId));
  const weather = await page.waitForSelector('[id="' + weatherId + '"][open]');
  assert.match(await weather.evaluate(element => element.textContent), /504/);
  assert.match(await weather.evaluate(element => element.textContent), /DisplayWeatherResponseEntity/);
  const importId = 'operacao-post/api/cost-centers/get-cost-center-type-vr';
  await page.goto(base + '/docs/references/api/cost-centers.openapi.json#' + encodeURIComponent(importId));
  await heading('Centros de custo');
  const imported = await page.waitForSelector('[id="' + importId + '"][open]');
  assert.match(await imported.evaluate(element => element.textContent), /CostCenterTypeVrGroupedEntity/);
  assert.match(await imported.evaluate(element => element.textContent), /cost-center-types:editar/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 13);
  const comparativeId = 'operacao-get/api/cost-center-comparative';
  await page.goto(base + '/docs/references/api/cost-center-comparative.openapi.json#' + encodeURIComponent(comparativeId));
  await heading('Comparativo de vendas por centro de custo');
  const comparative = await page.waitForSelector('[id="' + comparativeId + '"][open]');
  assert.match(await comparative.evaluate(element => element.textContent), /cost-center-comparative:consultar/);
  assert.match(await comparative.evaluate(element => element.textContent), /CostCenterComparativeEntity/);
  await page.click('.docs-reference > details:last-child > summary');
  const schemas = await page.waitForSelector('.docs-reference > details:last-child[open] pre');
  const models = JSON.parse(await schemas.evaluate(element => element.textContent));
  assert.equal(models.CostCenterComparativeEntity.properties.saleValuePastYearPeriodData.type, 'number');
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 1);
  const sankhyaId = 'operacao-post/api/snk-api/execute-query';
  await page.goto(base + '/docs/references/api/snk-api.openapi.json#' + encodeURIComponent(sankhyaId));
  await heading('Executor SQL Sankhya');
  const sankhya = await page.waitForSelector('[id="' + sankhyaId + '"][open]');
  assert.match(await sankhya.evaluate(element => element.textContent), /sem JWT/);
  assert.match(await sankhya.evaluate(element => element.textContent), /timeResultSet/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 1);
  const departmentsId = 'operacao-post/api/departments/get-departments-vr';
  await page.goto(base + '/docs/references/api/departments.openapi.json#' + encodeURIComponent(departmentsId));
  await heading('Departamentos');
  const departments = await page.waitForSelector('[id="' + departmentsId + '"][open]');
  assert.match(await departments.evaluate(element => element.textContent), /sem JWT/);
  assert.match(await departments.evaluate(element => element.textContent), /DepartmentVrEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  const storesId = 'operacao-get/api/stores/options';
  await page.goto(base + '/docs/references/api/stores.openapi.json#' + encodeURIComponent(storesId));
  await heading('Lojas');
  const stores = await page.waitForSelector('[id="' + storesId + '"][open]');
  assert.match(await stores.evaluate(element => element.textContent), /permissionCode/);
  assert.match(await stores.evaluate(element => element.textContent), /StoreEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 7);
  const expensesId = 'operacao-get/api/expenses/pre-expenses';
  await page.goto(base + '/docs/references/api/expenses.openapi.json#' + encodeURIComponent(expensesId));
  await heading('Despesas e pré-despesas');
  const expenses = await page.waitForSelector('[id="' + expensesId + '"][open]');
  assert.match(await expenses.evaluate(element => element.textContent), /interceptar.*400/);
  assert.match(await expenses.evaluate(element => element.textContent), /PreExpenseEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 10);
  const permissionsId = 'operacao-patch/api/permissions/{userId}';
  await page.goto(base + '/docs/references/api/permissions.openapi.json#' + encodeURIComponent(permissionsId));
  await heading('Permissões de usuário');
  const permissions = await page.waitForSelector('[id="' + permissionsId + '"][open]');
  assert.match(await permissions.evaluate(element => element.textContent), /Somente enable=false revoga/);
  assert.match(await permissions.evaluate(element => element.textContent), /UserPermissionEntity/);
  const permissionSchemas = await page.waitForSelector('.docs-reference > details:last-child');
  await (await permissionSchemas.$('summary')).click();
  assert.equal(await permissionSchemas.evaluate(element => element.open), true);
  assert.match(await permissionSchemas.$eval('pre', element => element.textContent), /UserPermissionGrantEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 3);
  const parametersId = 'operacao-get/api/parameters';
  await page.goto(base + '/docs/references/api/parameters.openapi.json#' + encodeURIComponent(parametersId));
  await heading('Parâmetros da aplicação');
  const parameters = await page.waitForSelector('[id="' + parametersId + '"][open]');
  const parameterText = await parameters.evaluate(element => element.textContent);
  for (const code of ['SMTP_PASSWORD', 'WEATHER_API_KEY', 'sankhya.password', 'sankhya.client_secret',
    'sankhya.x-token', 'backup.gdrive.client_secret', 'backup.gdrive.refresh_token']) {
    assert.ok(parameterText.includes(code), 'Missing masked parameter in the portal: ' + code);
  }
  assert.match(await parameters.evaluate(element => element.textContent), /ParameterListEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 3);
  const uploadId = 'operacao-post/api/display-updates/android/releases';
  const menuId = 'operacao-delete/api/launcher-menu/sections/{id}';
  await page.goto(base + '/docs/references/api/launcher-menu.openapi.json#' + encodeURIComponent(menuId));
  await heading('Seções compartilhadas de menu');
  const menu = await page.waitForSelector('[id="' + menuId + '"][open]');
  assert.match(await menu.evaluate(element => element.textContent), /inclusive lançadores desabilitados/);
  assert.match(await menu.evaluate(element => element.textContent), /LauncherMenuSectionDeletedEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 4);
  const accountId = 'operacao-patch/api/account/password';
  await page.goto(base + '/docs/references/api/account.openapi.json#' + encodeURIComponent(accountId));
  await heading('Conta do próprio usuário');
  const account = await page.waitForSelector('[id="' + accountId + '"][open]');
  assert.match(await account.evaluate(element => element.textContent), /não invalida o JWT comum/);
  assert.match(await account.evaluate(element => element.textContent), /AccountPasswordEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 2);
  const notificationsId = 'operacao-get/api/notifications/stream';
  await page.goto(base + '/docs/references/api/notifications.openapi.json#' + encodeURIComponent(notificationsId));
  await heading('Notificações e eventos SSE');
  const notifications = await page.waitForSelector('[id="' + notificationsId + '"][open]');
  assert.match(await notifications.evaluate(element => element.textContent), /text\/event-stream/);
  assert.match(await notifications.evaluate(element => element.textContent), /sem replay ou revalidação periódica/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  await page.goto(base + '/docs/references/api/display-release.openapi.json#' + encodeURIComponent(uploadId));
  await heading('Releases do PDT Display');
  const upload = await page.waitForSelector('[id="' + uploadId + '"][open]');
  assert.match(await upload.evaluate(element => element.textContent), /multipart\/form-data/);
  assert.match(await upload.evaluate(element => element.textContent), /display-releases:publicar/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 9);
  const mobileReleaseId = 'operacao-get/api/mobile-updates/android/latest';
  await page.goto(base + '/docs/references/api/mobile-release.openapi.json#' + encodeURIComponent(mobileReleaseId));
  await heading('Releases do PDT Mobile');
  const mobileRelease = await page.waitForSelector('[id="' + mobileReleaseId + '"][open]');
  assert.match(await mobileRelease.evaluate(element => element.textContent), /prioriza destaque, data de publicação/);
  assert.match(await mobileRelease.evaluate(element => element.textContent), /MobileLatestReleaseEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  const detailId = 'operacao-get/api/displays/{id}';
  await page.goto(base + '/docs/references/api/display-admin.openapi.json#' + encodeURIComponent(detailId));
  await heading('Administração do Display');
  const detail = await page.waitForSelector('[id="' + detailId + '"][open]');
  assert.match(await detail.evaluate(element => element.textContent), /displays:consultar/);
  assert.match(await detail.evaluate(element => element.textContent), /storageFreePercentage/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 8);
  const deleteId = 'operacao-delete/api/displays/{id}';
  await page.goto(base + '/docs/references/api/display-admin.openapi.json#' + encodeURIComponent(deleteId));
  const deletion = await page.waitForSelector('[id="' + deleteId + '"][open]');
  assert.match(await deletion.evaluate(element => element.textContent), /displays:editar/);
  assert.match(await deletion.evaluate(element => element.textContent), /removedDevices/);
  const playlistOrderId = 'operacao-patch/api/displays/{displayId}/playlists/order';
  await page.goto(base + '/docs/references/api/display-playlist.openapi.json#' + encodeURIComponent(playlistOrderId));
  await heading('Playlists associadas ao Display');
  const playlistOrder = await page.waitForSelector('[id="' + playlistOrderId + '"][open]');
  assert.match(await playlistOrder.evaluate(element => element.textContent), /inclusive os inativos/);
  assert.match(await playlistOrder.evaluate(element => element.textContent), /ReorderDisplayPlaylistAssignmentsDto/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  const mediaPreviewId = 'operacao-get/api/display-media/{id}/content';
  await page.goto(base + '/docs/references/api/display-media.openapi.json#' + encodeURIComponent(mediaPreviewId));
  await heading('Catálogo de mídias e playlists do Display');
  const mediaPreview = await page.waitForSelector('[id="' + mediaPreviewId + '"][open]');
  assert.match(await mediaPreview.evaluate(element => element.textContent), /private, max-age=3600/);
  assert.match(await mediaPreview.evaluate(element => element.textContent), /"format": "binary"/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 12);
  const availableId = 'operacao-get/api/displays/{displayId}/product-listings/available';
  await page.goto(base + '/docs/references/api/display-product-listing-assignment.openapi.json#' + encodeURIComponent(availableId));
  await heading('Listas de produtos vinculadas ao Display');
  const availableOperation = await page.waitForSelector('[id="' + availableId + '"][open]');
  assert.match(await availableOperation.evaluate(element => element.textContent), /display-product-listings:consultar/);
  assert.match(await availableOperation.evaluate(element => element.textContent), /DisplayAvailableProductListingsEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  const selectionId = 'operacao-post/api/display-product-listings/{id}/products/select-filtered';
  await page.goto(base + '/docs/references/api/display-product-listing-catalog.openapi.json#' + encodeURIComponent(selectionId));
  await heading('Cadastro de listas de produtos do Display');
  const selectionOperation = await page.waitForSelector('[id="' + selectionId + '"][open]');
  assert.match(await selectionOperation.evaluate(element => element.textContent), /ProductListingFilteredEntity/);
  assert.match(await selectionOperation.evaluate(element => element.textContent), /ProductFilterDto/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 12);
  const restoreId = 'operacao-post/api/dre/daily-result-config/seed-default';
  await page.goto(base + '/docs/references/api/daily-result-config.openapi.json#' + encodeURIComponent(restoreId));
  await heading('Cadastro do Resultado Diário');
  const restoreOperation = await page.waitForSelector('[id="' + restoreId + '"][open]');
  assert.match(await restoreOperation.evaluate(element => element.textContent), /DailyResultDefaultsEntity/);
  assert.match(await restoreOperation.evaluate(element => element.textContent), /preserva as linhas customizadas/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 6);
  const simulationId = 'operacao-post/api/dre/consolidation/dry-run';
  await page.goto(base + '/docs/references/api/daily-result-consolidation.openapi.json#' + encodeURIComponent(simulationId));
  await heading('Consolidação do Resultado Diário');
  const simulationOperation = await page.waitForSelector('[id="' + simulationId + '"][open]');
  assert.match(await simulationOperation.evaluate(element => element.textContent), /DailyResultConsolidationPreviewEntity/);
  assert.match(await simulationOperation.evaluate(element => element.textContent), /FiscalConsolidationErrorEntity/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 4);
  const adjustmentId = 'operacao-put/api/dre/daily-result-edit-values';
  await page.goto(base + '/docs/references/api/daily-result-edit-values.openapi.json#' + encodeURIComponent(adjustmentId));
  await heading('Ajustes manuais do Resultado Diário');
  const adjustmentOperation = await page.waitForSelector('[id="' + adjustmentId + '"][open]');
  assert.match(await adjustmentOperation.evaluate(element => element.textContent), /DailyResultEditReceiptEntity/);
  assert.match(await adjustmentOperation.evaluate(element => element.textContent), /mesma transação/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 2);
  const detailsId = 'operacao-get/api/dre/result-lines/{lineId}/details';
  await page.goto(base + '/docs/references/api/result-line-details.openapi.json#' + encodeURIComponent(detailsId));
  await heading('Detalhamento do Resultado Diário');
  const detailsOperation = await page.waitForSelector('[id="' + detailsId + '"][open]');
  assert.match(await detailsOperation.evaluate(element => element.textContent), /ResultLineDetailsEntity/);
  assert.match(await detailsOperation.evaluate(element => element.textContent), /fonte por loja e competência/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 2);
  const resultsId = 'operacao-get/api/dre/unified';
  await page.goto(base + '/docs/references/api/dre-results.openapi.json#' + encodeURIComponent(resultsId));
  await heading('Apuração do Resultado Diário');
  const resultsOperation = await page.waitForSelector('[id="' + resultsId + '"][open]');
  assert.match(await resultsOperation.evaluate(element => element.textContent), /DreByCostCenterEntity/);
  assert.match(await resultsOperation.evaluate(element => element.textContent), /cada loja e competência/);
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 3);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
});

test('the table catalog covers all generated tables and navigates each database independently', { timeout: 120000 }, async (t) => {
  const { base } = await viteServer(t, 'documentation');
  const endpoint = base + '/docs/_data/page?path=';
  const catalog = await fetch(endpoint + encodeURIComponent('/docs/database/tables')).then(result => result.json());
  const schema = JSON.parse(await readFile(resolve(web, '../../docs/references/database/schema.json'), 'utf8'));
  const identity = table => [table.store, table.schema, table.name].join('/');
  assert.deepEqual(catalog.tables.map(identity).sort(), schema.tables.map(identity).sort());
  assert.equal(new Set(catalog.tables.map(identity)).size, schema.tables.length);
  await Promise.all(catalog.tables.map(async table => {
    const route = '/docs/database/tables/' + [table.store, table.schema, table.name].map(encodeURIComponent).join('/');
    const response = await fetch(endpoint + encodeURIComponent(route));
    assert.equal(response.status, 200, route);
    const page = await response.json();
    const physical = schema.tables.find(candidate => identity(candidate) === identity(table));
    assert.equal(table.columnCount, physical.columns.length, route);
    assert.equal(page.entry.title, table.schema + '.' + table.name);
    assert.equal(page.entry.file, table.reference.file);
    assert.equal((page.html.match(/<tr>/g) ?? []).length, physical.columns.length + 1, route);
    assert.ok(page.html.includes(table.owner), route);
    assert.ok(page.html.includes(table.classification), route);
    assert.equal(page.tables, undefined);
  }));

  const browser = await puppeteer.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  const unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === base && !url.pathname.startsWith('/api/')) return request.continue();
    unexpected.push(url.pathname);
    return request.abort();
  });
  const navigate = async action => Promise.all([page.waitForNavigation(), action()]);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(base + '/docs/database');
  await navigate(async () => (await page.waitForSelector('article a[href="/docs/database/tables"]')).click());
  await page.waitForSelector('.docs-table-catalog');
  assert.equal(await page.$$eval('.docs-table-catalog li', rows => rows.length), 24);
  const initial = await page.$$eval('.docs-table-catalog a', links => links.map(link => link.href));
  await navigate(() => page.click('nav[aria-label="Paginação das tabelas"] a[rel="next"]'));
  await page.waitForSelector('.docs-table-catalog');
  const next = await page.$$eval('.docs-table-catalog a', links => links.map(link => link.href));
  assert.equal(next.length, 24);
  assert.equal(next.some(link => initial.includes(link)), false);
  const cases = [
    ['api', 'Display', 'public', 1440],
    ['api', 'ParameterValue', 'public', 390],
    ['mobile', 'catalog_products', 'main', 390],
    ['display', 'product_listings', 'main', 390],
    ['integration', 'top_restricao', 'pdtconnect', 1440],
  ];
  for (const [store, name, schemaName, width] of cases) {
    await page.setViewport({ width, height: 900 });
    await page.select('select[name="banco"]', store);
    const input = await page.waitForSelector('input[name="filtro"]');
    await input.click({ clickCount: 3 });
    await input.type(name);
    await navigate(() => page.click('.docs-table-filter button'));
    const detail = '/docs/database/tables/' + store + '/' + schemaName + '/' + name;
    await page.waitForSelector('.docs-table-catalog a[href="' + detail + '"]');
    assert.equal(await page.$$eval('.docs-table-catalog a', (links, prefix) =>
      links.every(link => link.pathname.startsWith(prefix)), '/docs/database/tables/' + store + '/'), true);
    await navigate(() => page.click('.docs-table-catalog a[href="' + detail + '"]'));
    await page.waitForFunction(expected => document.querySelector('main h1')?.textContent === expected, {}, schemaName + '.' + name);
    await page.waitForSelector('article table');
    if (name === 'ParameterValue') {
      const trigger = schema.tables.find(item => identity(item) === 'api/public/ParameterValue')
        .triggers.find(item => item.name === 'parameter_store_key_on_renumber');
      assert.match(trigger.definition, /EXECUTE FUNCTION sync_parameter_store_key\(\)/);
      const statements = await page.$$eval('article code', elements => elements.map(element => element.textContent));
      assert.ok(statements.includes(trigger.definition), 'The table page must render the trigger from the database catalog.');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (width === 390) {
      const scrolled = await page.$eval('article table', table => {
        table.scrollLeft = 100;
        return table.scrollLeft;
      });
      assert.ok(scrolled > 0, 'Wide column dictionaries must scroll within the table.');
    }
    await navigate(() => page.click('nav[aria-label="Navegação da tabela"] a'));
    await page.waitForSelector('.docs-table-catalog');
    assert.equal(await page.$eval('select[name="banco"]', select => select.value), store);
  }
  await page.type('input[name="filtro"]', 'zz_no_matching_table');
  await navigate(() => page.click('.docs-table-filter button'));
  await page.waitForFunction(() => document.querySelector('main')?.textContent.includes('Nenhuma tabela encontrada.'));
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
});

test('registered Web examples run in isolated previews from the component catalog', { timeout: 120000 }, async (t) => {
  const { base } = await viteServer(t, 'development');
  const browser = await puppeteer.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto(base + '/docs/references/components/web#defaultbutton');
  const link = await page.waitForSelector('article a[href="/docs/components/previews?exemplo=ButtonExample"]');
  await Promise.all([page.waitForNavigation(), link.click()]);
  const buttonFrame = await (await page.waitForSelector('iframe[title="Demonstração de DefaultButton"]')).contentFrame();
  const submit = await buttonFrame.waitForSelector('button[type="submit"]');
  await submit.click();
  await buttonFrame.waitForFunction(() => document.querySelector('output[aria-label="Envios confirmados"]')?.textContent === '1');
  assert.deepEqual(await buttonFrame.evaluate(async url => {
    let parentBlocked = false;
    try { void parent.document.body; } catch (error) { parentBlocked = error.name === 'SecurityError'; }
    const networkBlocked = await fetch(url).then(() => false, () => true);
    return { origin: self.origin, parentBlocked, networkBlocked };
  }, base + '/docs/_data/index?preview-probe=1'), {
    origin: 'null', parentBlocked: true, networkBlocked: true,
  });
  assert.equal(requests.some(url => url.includes('preview-probe=1')), false);

  const metadata = JSON.parse(await readFile(resolve(web, 'components.docs.json'), 'utf8'));
  const ids = Object.values(metadata.components).flatMap(component =>
    (component.examples ?? []).filter(example => example.source).map(example => example.export));
  assert.equal(await page.$$eval('nav[aria-label="Demonstrações de componentes"] a', links => links.length), ids.length);
  for (const id of ids.filter(id => id !== 'ButtonExample')) {
    const target = 'nav[aria-label="Demonstrações de componentes"] a[href="?exemplo=' + id + '"]';
    await Promise.all([page.waitForNavigation(), page.click(target)]);
    const preview = await page.waitForSelector('iframe[src="/docs/_preview/' + id + '"]');
    await preview.scrollIntoView();
    const frame = await preview.contentFrame();
    await frame.waitForSelector('[data-pdt-component-examples] [data-example]');
    assert.equal(await frame.$$eval('[data-example]', examples => examples.length), 1);
    if (id === 'ConfirmModalExample') {
      await frame.click('button::-p-text(Abrir exclusão sintética)');
      await frame.click('[role="dialog"] button::-p-text(Excluir)');
      await frame.waitForSelector('[role="dialog"] button:disabled');
      assert.equal(await frame.$eval('output[aria-label="Tentativas de confirmação"]', output => output.textContent), '1');
      await frame.click('button::-p-text(Falhar confirmação sintética)');
      await frame.waitForFunction(() => document.querySelector('output[aria-label="Resposta de confirmação"]')?.textContent.startsWith('Falha sintética'));
      await frame.click('[role="dialog"] button::-p-text(Excluir)');
      await frame.click('button::-p-text(Concluir confirmação sintética)');
      await frame.waitForSelector('[role="dialog"]', { hidden: true });
      await frame.waitForFunction(() => document.querySelector('output[aria-label="Efeitos confirmados"]')?.textContent === '1');
    }
    if (id === 'NotificationDetailsExample') {
      await frame.click('button::-p-text(Abrir sem destinatário)');
      assert.equal(await frame.$('[role="dialog"]'), null);
      await frame.click('button::-p-text(Ver aviso sintético)');
      await frame.waitForSelector('[role="dialog"] h2');
      assert.equal(await frame.$eval('[role="dialog"] h2', heading => heading.textContent), 'Aviso sintético <b>literal</b>');
      const close = await frame.waitForSelector('[role="dialog"] button[aria-label="Fechar"]');
      await close.focus(); await page.keyboard.press('Enter');
      await frame.waitForSelector('[role="dialog"]', { hidden: true });
      assert.equal(await frame.$eval('output[aria-label="Leitura do aviso"]', output => output.textContent), 'Não lida');
    }
    if (id === 'MultiSelectExample') {
      const trigger = await frame.waitForSelector('button[aria-label="Seleção local sintética"]');
      await trigger.focus(); await page.keyboard.press('Enter');
      await frame.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar Seleção local sintética');
      await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift');
      await frame.waitForFunction(() => document.activeElement?.textContent === 'Selecionar todas');
      await page.keyboard.press('Enter');
      await frame.waitForFunction(() => document.querySelector('output[aria-label="Valores locais"]')?.textContent === 'string:1,string:2,string:4');
      await page.keyboard.press('Tab');
      await frame.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Limpar seleção');
      await page.keyboard.press('Space');
      await frame.waitForFunction(() => document.querySelector('output[aria-label="Valores locais"]')?.textContent === 'vazia');
      await page.keyboard.press('Escape');
      await frame.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Seleção local sintética');
      await frame.waitForSelector('[role="listbox"]', { hidden: true });
      await page.reload();
      const fresh = await (await page.waitForSelector('iframe[src="/docs/_preview/MultiSelectExample"]')).contentFrame();
      await fresh.waitForFunction(() => document.querySelector('output[aria-label="Valores locais"]')?.textContent === 'number:1');
    }
    if (id === 'GridFormExample') {
      const finishRead = await frame.waitForSelector('button::-p-text(Concluir consulta sintética)');
      await frame.waitForFunction(() => !Array.from(document.querySelectorAll('button'))
        .find(button => button.textContent === 'Concluir consulta sintética')?.disabled);
      await finishRead.click();
      await frame.waitForFunction(() => document.querySelectorAll('tbody tr').length === 3);
      const include = await frame.waitForSelector('button[aria-label="Incluir"]');
      await include.click();
      const formRegion = await frame.waitForSelector('::-p-aria([name="Novo registro"][role="region"])');
      await frame.waitForFunction(element => document.activeElement === element, {}, formRegion);
      await page.keyboard.press('Tab');
      const description = await frame.waitForSelector('input[aria-label="Descrição do cadastro sintético"]');
      await frame.waitForFunction(element => document.activeElement === element, {}, description);
      await (await frame.waitForSelector('button::-p-text(Cancelar cadastro)')).click();
      await frame.waitForFunction(() => document.activeElement === document.querySelector('section[aria-label="Grade: Cadastro sintético"]'));
      await page.keyboard.press('Tab');
      await frame.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Buscar');
      await (await frame.waitForSelector('button[aria-label="Incluir"]')).click();
      await frame.waitForFunction(() => document.activeElement?.getAttribute('aria-labelledby') && document.activeElement.textContent.includes('Novo registro'));
      await page.keyboard.press('Tab');
      const freshDescription = await frame.waitForSelector('input[aria-label="Descrição do cadastro sintético"]');
      await frame.waitForFunction(element => document.activeElement === element, {}, freshDescription);
      await freshDescription.type('Criado no portal');
      await (await frame.waitForSelector('button[type="submit"]')).click();
      const finishWrite = await frame.waitForSelector('button::-p-text(Concluir gravação sintética)');
      await frame.waitForFunction(() => !Array.from(document.querySelectorAll('button'))
        .find(button => button.textContent === 'Concluir gravação sintética')?.disabled);
      await finishWrite.click();
      await frame.waitForFunction(() => document.querySelector('tbody #row-4')?.textContent.includes('Criado no portal'));
      await frame.focus('thead button:not(:disabled)');
      for (let index = 0; index < 4; index++) await page.keyboard.press('Tab');
      await frame.waitForFunction(() => document.activeElement === document.querySelector('tbody #row-4'));
      await page.keyboard.press('Space');
      await frame.waitForSelector('tbody #row-4[aria-selected="true"]');
      await frame.click('button[title="Excluir"]');
      await frame.waitForSelector('::-p-aria([name="Confirmar exclusão"][role="dialog"])');
      await frame.waitForFunction(() => document.activeElement?.getAttribute('title') === 'Cancelar');
      await page.keyboard.press('Escape');
      await frame.waitForSelector('[role="dialog"]', { hidden: true });
      await frame.waitForFunction(() => document.activeElement?.getAttribute('title') === 'Excluir');
      assert.ok(await frame.$('tbody #row-4'));
      assert.equal(await frame.$eval('output[aria-label="Efeitos do cadastro"]', output => output.textContent), '1');
      await page.reload();
      const fresh = await (await page.waitForSelector('iframe[src="/docs/_preview/GridFormExample"]')).contentFrame();
      await fresh.waitForSelector('output[aria-label="Efeitos do cadastro"]');
      assert.equal(await fresh.$eval('output[aria-label="Efeitos do cadastro"]', output => output.textContent), '0');
    }
  }
});

test('the explicit documentation mode serves only catalogued references and previews', { timeout: 30000 }, async (t) => {
  const { base } = await viteServer(t, 'documentation');
  const home = await fetch(base, { redirect: 'manual' });
  assert.equal(home.status, 302);
  assert.equal(home.headers.get('location'), '/docs');
  assert.equal((await fetch(base + '/api/health/live')).status, 404);
  const response = await fetch(base + '/docs/_data/file?path=' + encodeURIComponent(specPath));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition'), /^attachment/);
  const expected = await readFile(resolve(web, '../../docs', specPath), 'utf8');
  assert.equal(await response.text(), expected);
  const index = await fetch(base + '/docs/_data/index').then(result => result.json());
  const contracts = index.filter(entry => entry.kind === 'openapi');
  const manifest = JSON.parse(await readFile(resolve(web, '../../docs/references/manifest.json'), 'utf8'));
  const files = manifest.files.map(entry => entry.file).filter(file => file.endsWith('.openapi.json'));
  assert.deepEqual(contracts.map(entry => entry.file).sort(), files.sort());
  const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);
  for (const { file, operations } of contracts) {
    assert.match(file, /^docs\/references\/api\/[\w-]+\.openapi\.json$/);
    const { paths } = JSON.parse(await readFile(resolve(web, '../..', file), 'utf8'));
    const count = Object.values(paths).flatMap(path => Object.keys(path)).filter(method => methods.has(method)).length;
    assert.ok(count > 0, file);
    assert.equal(operations, count, file);
  }
  const broad = await fetch(base + '/docs/_data/search?busca=api').then(result => result.json());
  assert.ok(broad.total > 40);
  assert.equal(broad.hits.length, 40);
  const empty = await fetch(base + '/docs/_data/search?busca=zz_no_matching_section').then(result => result.json());
  assert.deepEqual(empty, { total: 0, hits: [] });
  assert.equal((await fetch(base + '/docs/_data/file?path=../../.env')).status, 404);
  assert.equal((await fetch(base + '/docs/_data/file?path=README.md')).status, 404);
  assert.equal((await fetch(base + '/docs/_data/index', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/docs/_preview/UnknownExample')).status, 404);
  const absolute = resolve(web, '../../docs', specPath).replaceAll('\\', '/');
  assert.equal((await fetch(base + '/@fs/' + absolute)).status, 403);
});

test('standard Web development serves /docs alongside the product and preserves the API proxy', { timeout: 30000 }, async (t) => {
  const { base, server } = await viteServer(t, 'development');
  const html = async path => {
    const response = await fetch(base + path, { redirect: 'manual', headers: { Accept: 'text/html' } });
    assert.equal(response.status, 200, path);
    return response.text();
  };
  for (const path of ['/', '/login', '/docs-extra']) {
    const page = await html(path);
    assert.match(page, /src\/main\.tsx/);
    assert.doesNotMatch(page, /src\/documentation\/main\.tsx/);
  }
  assert.equal(server.config.server.proxy['/api'].target, 'http://localhost:4495');
  for (const path of ['/docs', '/docs/', '/docs/api?busca=Display']) {
    const page = await html(path);
    assert.match(page, /src\/documentation\/main\.tsx/);
    assert.doesNotMatch(page, /src\/main\.tsx/);
  }
  const index = await fetch(base + '/docs/_data/index', { headers: { Origin: 'http://localhost:5888' } });
  assert.equal(index.status, 200);
  assert.equal(index.headers.get('access-control-allow-origin'), null);
  assert.ok((await index.json()).some(entry => entry.file === 'docs/README.md'));
  assert.equal((await fetch(base + '/docs/_data/index', { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/docs/_data/file?path=README.md')).status, 404);
  const absolute = resolve(web, '../../docs', specPath).replaceAll('\\', '/');
  assert.equal((await fetch(base + '/@fs/' + absolute)).status, 403);

  const sent = t.mock.method(server.ws, 'send', () => {});
  server.watcher.emit('all', 'change', resolve(web, '../../docs/README.md'));
  assert.deepEqual(sent.mock.calls.map(call => call.arguments[0]), [
    { type: 'custom', event: 'pdt:documentation-changed' },
  ]);
});
