const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { dashboardTestDocument } = require('../src/features/dashboard-builder/browser-test-support.cjs');
const { clickText, withApiBrowser } = require('./api-browser-journey.cjs');

async function bundleJourney(login) {
  const result = await build({
    stdin: {
      resolveDir: __dirname, loader: 'tsx',
      contents: `
        import { createRoot } from 'react-dom/client';
        import { BrowserRouter } from 'react-router-dom';
        import { ToastContainer, toast } from 'react-toastify';
        import { AuthProvider } from '../src/context/AuthProvider';
        import { useAuth } from '../src/hooks/useAuth';
        import Page from '../src/pages/configuracoes/parameters/ParametersPage';
        window.successes = 0;
        window.warnings = 0;
        toast.onChange(event => {
          if (event.status === 'added' && event.type === 'success') window.successes++;
          if (event.status === 'added' && event.type === 'warning') window.warnings++;
        });
        function Entry() {
          const { isAuthenticated, loginUser } = useAuth();
          if (!isAuthenticated) return <button onClick={() => loginUser(LOGIN.email, LOGIN.password)}>Entrar</button>;
          return <Page />;
        }
        createRoot(document.getElementById('root')).render(
          <BrowserRouter><AuthProvider><Entry /><ToastContainer position="bottom-left" /></AuthProvider></BrowserRouter>
        );`,
    },
    bundle: true, platform: 'browser', jsx: 'automatic', write: false,
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}', LOGIN: JSON.stringify(login) },
    plugins: [{
      name: 'isolate-application-chrome',
      setup(builder) {
        builder.onResolve({ filter: /\/components\/Layout$/ }, () => ({ path: 'layout', namespace: 'parameters' }));
        builder.onLoad({ filter: /^layout$/, namespace: 'parameters' }, () => ({
          loader: 'jsx', resolveDir: __dirname,
          contents: 'export default ({ children }) => <main className="h-screen">{children}</main>',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

const both = '/api/parameters/SYN_BOTH';
const store = '/api/parameters/SYN_STORE';
const flag = '/api/parameters/SYN_FLAG';
const json = '/api/parameters/SYN_JSON';
const secret = '/api/parameters/sankhya.password';
const mask = '********';
const textarea = 'main textarea:enabled';
const search = 'input[aria-label="Buscar parametro"]';
const field = 'main input[type="text"][aria-label^="Texto de SYN_"]';
const save = 'Salvar alteracoes';
const fill = (page, value) => page.locator(field + ':enabled').fill(value);
const saveState = (page, successes, enabled = false) => page.waitForFunction((label, count, enabled) =>
  window.successes === count && [...document.querySelectorAll('button')]
    .some(button => button.innerText.trim() === label && button.disabled === !enabled), {}, save, successes, enabled);

async function chooseStore(page, id) {
  await page.waitForSelector('select:enabled option[value="' + id + '"]');
  await page.select('select', String(id));
}

async function selectStore(page, id, expected) {
  await chooseStore(page, id);
  await page.waitForFunction((field, id, expected) =>
    document.querySelector('select').value === id && document.querySelector(field + ':enabled')?.value === expected,
  {}, field, String(id), expected);
}

async function changeGlobal(page) {
  await selectStore(page, 9101, 'local A');
  await selectStore(page, 9102, 'global 0');

  // The third store has already read the old fallback. Only delay delivery to React.
  await page.evaluate(path => {
    const fetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const response = await fetch(input, init);
      const url = new URL(response.url);
      if (url.pathname === path && url.searchParams.get('storeId') === '9103') {
        window.fetch = fetch;
        await new Promise(resolve => { window.releaseFallback = resolve; });
      }
      return response;
    };
  }, both);
  const [stale] = await Promise.all([
    page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname === both && url.searchParams.get('storeId') === '9103';
    }),
    page.select('select', '9103'),
  ]);
  const fallback = await stale.json();
  assert.equal(fallback.source, 'GLOBAL');
  assert.equal(fallback.value, 'global 0');
  await page.waitForFunction(() => Boolean(window.releaseFallback));
  try {
    await selectStore(page, '', 'global 0');
    await fill(page, 'global 1');
    await clickText(page, save);
    await saveState(page, 1);
  } finally {
    await page.evaluate(() => window.releaseFallback());
  }
  await selectStore(page, 9103, 'global 1');
  await selectStore(page, 9101, 'local A');
  await selectStore(page, 9102, 'global 1');
}

async function firstStoreValue(page, removeDefinition, restoreDefinition) {
  await page.locator(search).fill('SYN_STORE');
  await page.waitForSelector(field + ':disabled');
  await page.waitForSelector('select:enabled option[value="9101"]');
  const missing = () => page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === store && url.searchParams.get('storeId') === '9101' && response.status() === 404;
  });
  // Missing definition and missing value are both 404. Only the second permits editing.
  await removeDefinition();
  await Promise.all([missing(), page.select('select', '9101')]);
  await page.waitForSelector('main [role="alert"]');
  assert.equal(await page.$(field + ':enabled'), null);
  await saveState(page, 2);
  await restoreDefinition();
  const [empty] = await Promise.all([missing(), clickText(page, 'Recarregar')]);
  assert.equal((await empty.json()).code, 'parameter_value_not_set');
  await page.waitForSelector(field + ':enabled');
  assert.equal(await page.$eval(field, input => input.value), '');
  assert.equal(await page.$('main [role="alert"]'), null);
  await fill(page, 'primeiro valor');
  await clickText(page, save);
  await saveState(page, 3);
}

async function firstStoreFlag(page) {
  await page.locator(search).fill('SYN_FLAG');
  const toggle = 'main button[role="switch"]';
  await page.waitForSelector(toggle + ':disabled');
  await page.waitForSelector('select:enabled option[value="9103"]');
  await page.select('select', '9103');
  await page.waitForSelector(toggle + ':enabled[aria-checked="false"]');
  await saveState(page, 3);
  // Untouched is unset. Turning the switch on and off explicitly chooses false.
  await page.locator(toggle).click();
  await page.locator(toggle + '[aria-checked="true"]').click();
  await page.waitForSelector(toggle + '[aria-checked="false"]');
  await saveState(page, 3, true);
  await clickText(page, save);
  await saveState(page, 4);
}

async function jsonResponse(page, path, method, status, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => {
      const url = new URL(r.url());
      return url.pathname + url.search === path && r.request().method() === method;
    }),
    action(),
  ]);
  assert.equal(response.status(), status);
  const body = await response.json();
  assert.ok(!JSON.stringify(body).includes('BROKEN_FIXTURE_'), 'Raw invalid JSON reached the browser.');
  return body;
}

async function invalidJson(page, source) {
  await page.waitForFunction(origin => [...document.querySelectorAll('main [role="alert"]')]
    .some(el => el.innerText.includes('JSON inválido no valor ' + origin)),
  {}, source === 'GLOBAL' ? 'global' : 'da loja');
  assert.equal(await page.$(textarea), null);
  assert.equal(await page.evaluate(() => document.body.innerHTML.includes('BROKEN_FIXTURE_') ||
    [...document.querySelectorAll('input, textarea')].some(el => el.value.includes('BROKEN_FIXTURE_'))), false);
}

async function readJsonStore(page, id, source, expected) {
  const invalid = expected === undefined;
  const result = await jsonResponse(page, json + '?storeId=' + id, 'GET', invalid ? 409 : 200, () => chooseStore(page, id));
  assert.equal(result.source, source);
  if (invalid) {
    assert.equal(result.code, 'parameter_invalid_json');
    await invalidJson(page, source);
  } else {
    assert.deepEqual(result.value, expected);
    await page.waitForSelector(textarea);
    assert.deepEqual(await page.$eval(textarea, input => JSON.parse(input.value)), expected);
  }
}

async function repairJson(page, patches, beforeRepair, afterGlobalRepair) {
  const start = patches.length;
  const edit = value => page.locator(textarea).fill(value);
  const submit = () => jsonResponse(page, json, 'PATCH', 200, () => clickText(page, save));
  await page.locator(search).fill('SYN_JSON');
  await invalidJson(page, 'GLOBAL');
  await readJsonStore(page, 9101, 'STORE', { from: 'A' });
  const original = await page.$eval(textarea, input => input.value);

  // Incomplete text must replace the last valid draft, even while its row is hidden.
  await edit('true');
  await saveState(page, 4, true);
  await edit('tru');
  await saveState(page, 4);
  await readJsonStore(page, 9102, 'STORE');
  await readJsonStore(page, 9103, 'GLOBAL');
  await clickText(page, 'Definir JSON da loja');
  await edit('true');
  await saveState(page, 4, true);
  await clickText(page, 'Cancelar substituição');
  await invalidJson(page, 'GLOBAL');
  await saveState(page, 4);
  await page.locator(search).fill('SYN_BOTH');
  await page.waitForSelector(field + ':enabled');
  await saveState(page, 4);
  await page.locator(search).fill('SYN_JSON');
  await invalidJson(page, 'GLOBAL');

  // Cancelling B must leave the separate global replacement ready to submit.
  await chooseStore(page, '');
  await invalidJson(page, 'GLOBAL');
  await clickText(page, 'Substituir JSON');
  await edit('{"fixed":true}');
  await saveState(page, 4, true);
  await chooseStore(page, 9102);
  await invalidJson(page, 'STORE');
  await clickText(page, 'Substituir JSON');
  await edit('false');
  await clickText(page, 'Cancelar substituição');
  await invalidJson(page, 'STORE');
  await saveState(page, 4, true);
  assert.deepEqual(patches.slice(start), []);
  await beforeRepair();
  const globalPatch = { path: json, value: '{"fixed":true}' };
  const warnings = await page.evaluate(() => window.warnings);
  const global = await submit();
  assert.equal(global.source, 'GLOBAL');
  assert.deepEqual(global.value, { fixed: true });
  await page.waitForFunction(previous => window.warnings === previous + 1, {}, warnings);
  await saveState(page, 4);
  assert.ok(await page.$eval('main', el => el.innerText.includes('pendente de correção em SYN_JSON (loja #9101)')),
    'The pending JSON warning must identify the hidden store.');
  assert.deepEqual(patches.slice(start), [globalPatch]);
  await afterGlobalRepair();

  // The hidden invalid draft survived the partial save. Its old valid version was never sent.
  await chooseStore(page, 9101);
  await page.waitForSelector(textarea);
  assert.equal(await page.$eval(textarea, input => input.value), 'tru');
  await edit(original);
  await saveState(page, 4);
  await chooseStore(page, 9103);
  await page.waitForSelector(textarea);
  assert.deepEqual(await page.$eval(textarea, input => JSON.parse(input.value)), { fixed: true });
  await chooseStore(page, 9102);
  await invalidJson(page, 'STORE');
  await clickText(page, 'Substituir JSON');
  await page.waitForSelector(textarea);
  assert.equal(await page.$eval(textarea, input => input.value), '');
  await edit('false');
  await saveState(page, 4, true);
  await edit('fals');
  await saveState(page, 4);
  await edit('null');
  const local = await submit();
  assert.equal(local.source, 'STORE');
  assert.equal(local.value, null);
  await saveState(page, 5);
  assert.equal(await page.$eval(textarea, input => input.value), 'null');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator(search).fill('SYN_JSON');
  await readJsonStore(page, 9102, 'STORE', null);
  await saveState(page, 0);
  assert.deepEqual(patches.slice(start), [globalPatch, { path: json, storeId: 9102, value: 'null' }]);
}

async function numericValues(page, patches, afterDecimal) {
  const start = patches.length;
  const intPath = '/api/parameters/SYN_INT';
  const decimalPath = '/api/parameters/SYN_DECIMAL';
  const integer = 'main input[type="text"][aria-label="Inteiro de SYN_INT"]:enabled';
  const decimal = 'main input[type="text"][aria-label="Decimal de SYN_DECIMAL"]:enabled';
  const value = async selector => {
    await page.waitForSelector(selector);
    return page.$eval(selector, input => input.value);
  };

  await page.locator(search).fill('SYN_INT');
  assert.equal(await value(integer), '7');
  const inherited = await jsonResponse(page, intPath + '?storeId=9101', 'GET', 200, () => chooseStore(page, 9101));
  assert.equal(inherited.source, 'GLOBAL');
  assert.equal(await value(integer), '7');
  await page.locator(integer).fill('007.00');
  assert.equal(await value(integer), '007.00');
  await saveState(page, 0);
  const error = await jsonResponse(page, intPath + '?storeId=9102', 'GET', 409, () => chooseStore(page, 9102));
  assert.equal(error.code, 'parameter_invalid_integer');
  assert.equal(error.source, 'STORE');
  await page.waitForFunction(() => [...document.querySelectorAll('main [role="alert"]')]
    .some(el => el.innerText.includes('Inteiro inválido no valor da loja')));
  assert.equal(await page.$(integer), null);
  await clickText(page, 'Substituir inteiro');
  assert.equal(await value(integer), '');
  await page.locator(integer).fill('42');
  await saveState(page, 0, true);
  for (const invalid of ['9007199254740993', '1.00000000000000001']) {
    await page.locator(integer).fill(invalid);
    assert.equal(await value(integer), invalid);
    await saveState(page, 0);
  }

  // While the invalid store draft is hidden, only the global decimal can be saved.
  await page.locator(search).fill('SYN_DECIMAL');
  assert.equal(await value(decimal), '12345678901234567890.1234567890123456789000');
  const decimalPatch = { path: decimalPath, value: '98765432109876543210.00000000000000000100' };
  await page.locator(decimal).fill('98765432109876543210,00000000000000000100');
  await saveState(page, 0, true);
  const updated = await jsonResponse(page, decimalPath, 'PATCH', 200, () => clickText(page, save));
  assert.equal(updated.source, 'GLOBAL');
  assert.equal(updated.value, decimalPatch.value);
  await page.waitForFunction(() => window.warnings === 1);
  await saveState(page, 0);
  assert.equal(await value(decimal), decimalPatch.value);
  assert.deepEqual(patches.slice(start), [decimalPatch]);
  await afterDecimal();

  await page.locator(search).fill('SYN_INT');
  assert.equal(await value(integer), '1.00000000000000001');
  const integerPatch = { path: intPath, storeId: 9102, value: '9007199254740991' };
  await page.locator(integer).fill(integerPatch.value);
  await saveState(page, 0, true);
  const repaired = await jsonResponse(page, intPath, 'PATCH', 200, () => clickText(page, save));
  assert.equal(repaired.source, 'STORE');
  assert.equal(repaired.value, Number.MAX_SAFE_INTEGER);
  await saveState(page, 1);
  assert.equal(await value(integer), integerPatch.value);
  await chooseStore(page, '');
  assert.equal(await value(integer), '7');
  assert.deepEqual(patches.slice(start), [decimalPatch, integerPatch]);
}

function checkMasked(body, source, marker) {
  assert.ok(!JSON.stringify(body).includes(marker), 'A raw protected value reached the browser.');
  const item = Array.isArray(body) ? body.find(row => row.code === 'sankhya.password') : body;
  assert.ok(item?.code === 'sankhya.password' && item.source === source && item.value === mask,
    'Expected only a mask for the requested scope.');
}

async function rotateSecret(page, patches, marker, replacement, beforeRotation) {
  const start = patches.length;
  const input = 'main input[type="password"]:enabled';
  const maskedEditor = async () => {
    await page.waitForFunction(mask => document.querySelector('main').innerText.includes(mask) ||
      [...document.querySelectorAll('main input:disabled')].some(el => el.value === mask), {}, mask);
    assert.equal(await page.$(input), null);
  };
  const openEditor = async () => {
    await clickText(page, 'Alterar segredo');
    await page.waitForSelector(input);
    assert.ok(await page.$eval(input, el => el.value === ''), 'A new secret draft must start empty.');
  };
  const readStore = async (id, source) => {
    const body = await jsonResponse(page, secret + '?storeId=' + id, 'GET', 200, () => chooseStore(page, id));
    checkMasked(body, source, marker);
    await maskedEditor();
  };

  await page.locator(search).fill('sankhya.password');
  await maskedEditor();
  await openEditor();
  await page.locator(input).fill(marker + '-discard-global');
  await saveState(page, 1, true);
  for (const reserved of [mask, '  ' + mask + '  ']) {
    await page.locator(input).fill(reserved);
    await saveState(page, 1);
  }
  await clickText(page, 'Cancelar alteração');
  await maskedEditor();

  // Cancel an override of the inherited value in A without touching B's draft.
  await readStore(9102, 'STORE');
  await openEditor();
  await page.locator(input).fill(replacement);
  await saveState(page, 1, true);
  await readStore(9101, 'GLOBAL');
  await openEditor();
  await page.locator(input).fill(marker + '-discard-store');
  await clickText(page, 'Cancelar alteração');
  await maskedEditor();
  await saveState(page, 1, true);
  await chooseStore(page, 9102);
  await page.waitForSelector(input);
  assert.ok(await page.$eval(input, (el, expected) => el.value === expected, replacement),
    'Switching stores must preserve the selected draft.');
  assert.equal(patches.length, start);
  await beforeRotation();

  const body = await jsonResponse(page, secret, 'PATCH', 200, () => clickText(page, save));
  checkMasked(body, 'STORE', marker);
  await saveState(page, 2);
  await maskedEditor();
  await chooseStore(page, '');
  await maskedEditor();
  assert.ok(patches.length === start + 1 && patches[start].exactRotation,
    'Only the explicit store replacement may be sent.');
}

async function runParametersJourney({
  app, login, failStore, afterPartial, removeDefinition, restoreDefinition, afterString, beforeRepair, afterGlobalRepair,
  afterStoreRepair, afterDecimal, marker, replacement, beforeRotation,
}) {
  const bundle = await bundleJourney(login);
  const markup = await dashboardTestDocument('#root{height:100vh;margin:0}body{color:#171717}');
  await withApiBrowser({ app, markup, bundle, name: 'parameters-journey' }, async page => {
    const patches = [];
    page.on('request', request => {
      if (request.method() === 'PATCH') {
        const path = new URL(request.url()).pathname;
        const body = JSON.parse(request.postData());
        // Keep protected request bodies out of assertion diagnostics, even on a wrong endpoint.
        if (path === secret || request.postData().includes(marker)) {
          patches.push({ exactRotation: path === secret && body.storeId === 9102 &&
            body.value === replacement && Object.keys(body).length === 2 });
        } else patches.push({ path, ...body });
      }
    });
    await page.waitForSelector('button');
    const list = await jsonResponse(page, '/api/parameters', 'GET', 200, () => clickText(page, 'Entrar'));
    checkMasked(list, 'GLOBAL', marker);
    const legacy = list.find(row => row.code === 'SYN_JSON');
    assert.equal(legacy.value, null);
    assert.equal(legacy.source, 'GLOBAL');
    assert.equal(legacy.valueError, 'parameter_invalid_json');
    await page.locator(search).fill('SYN_BOTH');
    await changeGlobal(page);
    assert.deepEqual(patches, [{ path: both, value: 'global 1' }]);

    await fill(page, 'local B');
    await selectStore(page, '', 'global 1');
    await fill(page, 'global 2');
    await failStore();
    await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname === both && r.request().method() === 'PATCH' && r.status() === 500),
      clickText(page, save),
    ]);
    await saveState(page, 1, true);
    const local = { path: both, value: 'local B', storeId: 9102 };
    assert.deepEqual(patches.slice(1).sort((a, b) => (a.storeId ?? 0) - (b.storeId ?? 0)),
      [{ path: both, value: 'global 2' }, local]);
    await afterPartial();
    await selectStore(page, 9102, 'local B');
    // Only the new inherited value cancels the override after the global write.
    await fill(page, 'global 1');
    await saveState(page, 1, true);
    await fill(page, 'global 2');
    await saveState(page, 1);
    await fill(page, 'local B');
    await clickText(page, save);
    await saveState(page, 2);
    assert.deepEqual(patches.slice(3), [local], 'Only the failed store should be retried.');
    await selectStore(page, 9103, 'global 2');
    await selectStore(page, 9101, 'local A');
    await firstStoreValue(page, removeDefinition, restoreDefinition);
    assert.deepEqual(patches.slice(4), [{ path: store, value: 'primeiro valor', storeId: 9101 }]);
    await afterString();
    await firstStoreFlag(page);
    assert.deepEqual(patches.slice(5), [{ path: flag, value: 'false', storeId: 9103 }]);
    await repairJson(page, patches, beforeRepair, afterGlobalRepair);
    await afterStoreRepair();
    await numericValues(page, patches, afterDecimal);
    await rotateSecret(page, patches, marker, replacement, beforeRotation);
  });
}

module.exports = { runParametersJourney };
