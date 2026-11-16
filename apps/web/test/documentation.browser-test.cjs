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
    cacheDir: 'node_modules/.vite-documentation-test',
    server: { host: '127.0.0.1', port: 0, strictPort: true, hmr: false },
    logLevel: 'error',
  });
  t.after(() => server.close());
  await new Promise((ready, fail) => {
    server.httpServer.once('error', fail);
    server.httpServer.listen(0, '127.0.0.1', ready);
  });
  return 'http://127.0.0.1:' + server.httpServer.address().port;
}

test('local documentation navigates Markdown, search and OpenAPI in the browser', { timeout: 120000 }, async (t) => {
  const base = await viteServer(t, 'documentation');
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
  assert.equal(await page.$$eval('.docs-method', methods => methods.length), 7);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
});

test('registered Web examples run in isolated previews from the component catalog', { timeout: 120000 }, async (t) => {
  const base = await viteServer(t, 'documentation');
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
    const frame = await (await page.waitForSelector('iframe[src="/docs/_preview/' + id + '"]')).contentFrame();
    await frame.waitForSelector('[data-pdt-component-examples] [data-example]');
    assert.equal(await frame.$$eval('[data-example]', examples => examples.length), 1);
  }
});

test('the explicit documentation mode serves only catalogued references and previews', { timeout: 30000 }, async (t) => {
  const base = await viteServer(t, 'documentation');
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
  assert.equal(index.filter(entry => entry.kind === 'openapi').length, 4);
  assert.equal(index.reduce((total, entry) => total + (entry.operations ?? 0), 0), 33);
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

test('standard Web development keeps the documentation endpoints disabled', { timeout: 30000 }, async (t) => {
  const base = await viteServer(t, 'development');
  const response = await fetch(base + '/docs', { headers: { Accept: 'text/html' } });
  const html = await response.text();
  assert.match(html, /src\/main\.tsx/);
  assert.doesNotMatch(html, /src\/documentation\/main\.tsx/);
  const index = await fetch(base + '/docs/_data/index', { headers: { Accept: 'application/json' } });
  assert.equal(index.status, 404);
  const search = await fetch(base + '/docs/_data/search?busca=Display', { headers: { Accept: 'application/json' } });
  assert.equal(search.status, 404);
  const preview = await fetch(base + '/docs/_preview/ButtonExample', { headers: { Accept: 'application/json' } });
  assert.equal(preview.status, 404);
});
