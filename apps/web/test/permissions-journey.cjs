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
        import { BrowserRouter, useLocation } from 'react-router-dom';
        import { ToastContainer, toast } from 'react-toastify';
        import { AuthProvider } from '../src/context/AuthProvider';
        import { useAuth } from '../src/hooks/useAuth';
        import Page from '../src/pages/configuracoes/permissions/PermissionsPage';
        import ScreenPermissionsModal from '../src/components/modals/ScreenPermissionsModal';
        const codes = ['synthetic:global', 'synthetic:store'];
        const adminCodes = ['permissions:editar'];
        window.successes = 0;
        toast.onChange(event => {
          if (event.status === 'added' && event.type === 'success') window.successes++;
        });
        function Entry() {
          const { isAuthenticated, loginUser, token, userId } = useAuth();
          const { hash } = useLocation();
          if (!isAuthenticated) return <button onClick={() => loginUser(LOGIN.email, LOGIN.password)}>Entrar</button>;
          if (location.search === '?modal') return <ScreenPermissionsModal open title="Teste de acessos"
            token={token} currentUserId={userId} requiredPermissions={hash === '#admin' ? adminCodes : codes} onClose={() => {}} />;
          return <Page />;
        }
        createRoot(document.getElementById('root')).render(
          <BrowserRouter><AuthProvider><Entry /><ToastContainer /></AuthProvider></BrowserRouter>
        );`,
    },
    bundle: true, platform: 'browser', jsx: 'automatic', write: false,
    loader: { '.gif': 'dataurl', '.svg': 'text' },
    define: { 'process.env.NODE_ENV': '"test"', 'import.meta.env': '{}', LOGIN: JSON.stringify(login) },
    plugins: [{
      name: 'isolate-application-chrome',
      setup(builder) {
        builder.onResolve({ filter: /\/components\/Layout$/ }, () => ({ path: 'layout', namespace: 'permissions' }));
        builder.onLoad({ filter: /^layout$/, namespace: 'permissions' }, () => ({
          loader: 'jsx', resolveDir: __dirname,
          contents: 'export default ({ children }) => <main className="h-screen">{children}</main>',
        }));
      },
    }],
  });
  return result.outputFiles[0].text;
}

// Delay delivery of one real response. All requests and bodies still pass through the API.
function installResponseHold(path, method) {
  const fetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await fetch(input, init);
    if (new URL(response.url).pathname === path && (init?.method ?? 'GET') === method &&
        (method === 'GET' || JSON.parse(init.body).storeId == null)) {
      window.fetch = fetch;
      await new Promise(resolve => { window.releaseResponse = resolve; });
    }
    return response;
  };
}
const holdResponse = (page, path, method) => page.evaluate(installResponseHold, path, method);
const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const selectUser = (page, user) => page.locator('button ::-p-text(' + user.name + ')').click();
const store = 'button[aria-haspopup="listbox"]';
const permissionSearch = 'input[placeholder="Codigo, nome ou grupo..."]';
const modalSearch = 'input[placeholder="Buscar usuário..."]';
const checkbox = account => 'input[aria-label="Acesso geral global para ' + account.name + '"]';
const release = page => page.evaluate(() => { window.releaseResponse(); delete window.releaseResponse; });
const missing = (page, user, method = 'GET') => page.waitForResponse(r =>
  new URL(r.url()).pathname === '/api/permissions/' + user.id && r.request().method() === method && r.status() === 404);
const unavailable = page => page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')]
  .some(el => /não está mais disponível/i.test(el.innerText)));
const legacyNotice = page => page.waitForFunction(() =>
  /Vínculos por loja preservados/i.test(document.body.innerText) && document.body.innerText.includes('#9102'));

async function assertLocked(page, toggle, label) {
  assert.ok(await page.$$eval('button:disabled', (controls, label) => controls.some(b => b.textContent.trim() === label), label),
    'Saving must remain disabled while requests or confirmation are pending.');
  for (const selector of [toggle, store]) {
    assert.ok(await page.$eval(selector, el => el.matches(':disabled') || Boolean(el.closest('[inert]'))),
      'The editor must stay locked until permissions are confirmed.');
  }
}

async function finishPending(page, toggle) {
  await page.waitForFunction(() => Boolean(window.releaseResponse));
  try {
    await paint(page);
    await assertLocked(page, toggle, 'Salvando...');
  } finally {
    await release(page);
  }
}

async function checkGlobalToggle(page) {
  await page.locator(permissionSearch).fill('synthetic:store');
  const toggle = 'button[role="switch"]';
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 1, {}, toggle);
  await page.locator(toggle + '[aria-checked="false"]').click();
  await page.locator(toggle + '[aria-checked="true"]').click();
  await page.waitForSelector(store + ':enabled');
  assert.equal(await page.$eval(store, button => button.title), '9101', 'Undoing Global must preserve the store.');
  assert.ok(await page.$$eval('button:disabled', buttons => buttons.some(b => b.textContent.trim() === 'Salvar')));
}

async function checkUserSwitch(page, users) {
  await selectUser(page, users.other);
  await page.waitForSelector(store + ':enabled:not([title])');
  // Only target has store 9101. Neither a stale selection nor a stale copy may transfer it.
  for (const [action, destination] of [['read', users.other], ['copy', users.editor]]) {
    await holdResponse(page, '/api/permissions/' + users.target.id, 'GET');
    if (action === 'read') await selectUser(page, users.target);
    else {
      await page.select('select', String(users.target.id));
      await clickText(page, 'Copiar');
    }
    await page.waitForFunction(() => Boolean(window.releaseResponse));
    await selectUser(page, destination);
    await page.waitForSelector(store + ':enabled:not([title])');
    await release(page);
    await paint(page);
    assert.equal(await page.$eval('h2', heading => heading.textContent.trim()), destination.name);
    assert.equal(await page.$eval(store, button => button.title), '', 'Stale ' + action + ' overwrote the new user.');
    assert.ok(await page.$$eval('button:disabled', buttons => buttons.some(b => b.textContent.trim() === 'Salvar')));
  }
}

async function checkRemovedUsers(page, users, removeUser, patches) {
  const start = patches.length;
  const successes = await page.evaluate(() => window.successes);
  await selectUser(page, users.target);
  await page.waitForSelector(store + ':enabled[title="9101"]');
  await page.locator(permissionSearch).fill('synthetic:');
  await legacyNotice(page);
  const toggle = 'button[role="switch"]';
  await page.locator(toggle).click();
  await page.select('select', String(users.source.id));
  await removeUser('source');
  await Promise.all([missing(page, users.source), clickText(page, 'Copiar')]);
  await unavailable(page);
  assert.equal(await page.$eval(toggle, button => button.getAttribute('aria-checked')), 'true');
  assert.equal(await page.$eval(store, button => button.title), '9101');
  assert.ok(await page.$$eval('button:enabled', buttons => buttons.some(b => b.textContent.trim() === 'Salvar')));
  await clickText(page, 'Descartar');

  // A deleted account is not a successful revocation of all its permissions.
  await selectUser(page, users.removed);
  await page.locator(toggle + '[aria-checked="true"]').click();
  await removeUser('removed');
  await Promise.all([missing(page, users.removed, 'PATCH'), clickText(page, 'Salvar')]);
  await unavailable(page);
  await selectUser(page, users.target);
  await page.waitForSelector(store + ':enabled[title="9101"]');
  assert.equal(await page.evaluate(() => window.successes), successes);
  assert.deepEqual(patches.slice(start), [
    { path: '/api/permissions/' + users.removed.id, permissionsCode: ['synthetic:global'], enable: false },
  ]);
}

async function openWithStaleList(page, origin, users, removeUser) {
  await page.evaluateOnNewDocument(installResponseHold, '/api/users', 'GET');
  await page.goto(origin + '/?modal');
  await page.waitForFunction(() => Boolean(window.releaseResponse));
  await removeUser('missing');
  await Promise.all([missing(page, users.missing), release(page)]);
  await unavailable(page);
  await page.waitForSelector(checkbox(users.other) + ':enabled');
  assert.equal(await page.$(checkbox(users.missing)), null);
}

async function checkRemovalAfterCommit(page, users, removeUser, patches, revokeConcurrentGrant) {
  const start = patches.length;
  const successes = await page.evaluate(() => window.successes);
  const path = '/api/permissions/' + users.leaving.id;
  await page.click(modalSearch, { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.waitForSelector(checkbox(users.leaving) + ':enabled');
  await page.locator(checkbox(users.leaving)).click();
  await page.locator(checkbox(users.other)).click();
  const otherPath = '/api/permissions/' + users.other.id;
  await holdResponse(page, path, 'PATCH');
  await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === otherPath && r.request().method() === 'PATCH' && r.ok()),
    clickText(page, 'Salvar permissões'),
  ]);
  await page.waitForFunction(() => Boolean(window.releaseResponse));
  // Two PATCHes succeeded. Before the GETs, one account disappears and the other grant changes.
  await removeUser('leaving');
  await revokeConcurrentGrant();
  await Promise.all([missing(page, users.leaving), release(page)]);
  await unavailable(page);
  await page.waitForSelector(checkbox(users.other) + ':enabled');
  assert.equal(await page.$(checkbox(users.leaving)), null);
  assert.equal(await page.evaluate(() => window.successes), successes);
  const survivor = { path: otherPath, permissionsCode: ['synthetic:global'], enable: true };
  const byPath = (a, b) => a.path.localeCompare(b.path);
  assert.deepEqual(patches.slice(start).sort(byPath), [survivor, { ...survivor, path }].sort(byPath));
  assert.equal(await page.$eval(checkbox(users.other), el => el.checked), true);
  await clickText(page, 'Salvar permissões');
  await page.waitForFunction(count => window.successes === count + 1, {}, successes);
  assert.deepEqual(patches.slice(start + 2), [survivor]);
  assert.ok(await page.$$eval('button:disabled', buttons => buttons.some(b => b.textContent.trim() === 'Salvar permissões')));

  // Reuse the mounted modal with another screen's permissions.
  await page.evaluate(() => { location.hash = 'admin'; });
  await page.waitForSelector('input[aria-label="Administrar acessos global para ' + users.other.name + '"]:enabled');
  assert.equal(await page.$(checkbox(users.other)), null);
}

async function runPermissionsJourney({ app, users, password, failStore, afterPartial, afterRetry, failRead, restoreRead, removeUser, revokeConcurrentGrant }) {
  const bundle = await bundleJourney({ email: users.editor.email, password });
  const markup = await dashboardTestDocument('#root{height:100vh;margin:0}body{color:#171717}');
  await withApiBrowser({ app, markup, bundle, name: 'permissions-journey' }, async (page, origin) => {
    const patches = [];
    page.on('request', request => {
      if (request.method() === 'PATCH') {
        patches.push({ path: new URL(request.url()).pathname, ...JSON.parse(request.postData()) });
      }
    });
    await page.waitForSelector('button');
    await clickText(page, 'Entrar');
    for (const user of [users.target, users.other]) {
      const modal = user === users.other;
      const path = '/api/permissions/' + user.id;
      const save = modal ? 'Salvar permissões' : 'Salvar';
      const toggle = modal ? checkbox(user) : 'button[role="switch"]';
      const state = () => page.$eval(toggle, control => control.checked ?? control.getAttribute('aria-checked') === 'true');
      const response = (method, status) => page.waitForResponse(r =>
        new URL(r.url()).pathname === path && r.request().method() === method && r.status() === status);
      const globalGrant = { path, permissionsCode: ['synthetic:global'], enable: true };
      const storeGrant = { path, permissionsCode: ['synthetic:store'], enable: true, storeId: 9101 };
      const expected = [globalGrant, storeGrant];
      if (modal) {
        await openWithStaleList(page, origin, users, removeUser);
        await page.waitForSelector(checkbox(users.editor) + ':disabled');
        await page.locator(checkbox(users.partner)).click();
        expected.push({ ...globalGrant, path: '/api/permissions/' + users.partner.id });
        // Saving a filtered grid must also cover the other edited user.
        await page.locator(modalSearch).fill(user.name);
        await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1);
      } else {
        await selectUser(page, user);
        await page.locator(permissionSearch).fill('synthetic:');
      }
      await page.waitForSelector(store);
      await legacyNotice(page);
      await page.locator(toggle).click();
      await page.locator(store).click();
      await page.waitForSelector('[role="option"]');
      await clickText(page, 'Loja A (#9101)');
      await page.keyboard.press('Escape');
      await page.waitForSelector(store + '[title="9101"]');
      assert.equal(await state(), true);

      const start = patches.length;
      await failStore(user.id);
      await holdResponse(page, path, 'PATCH');
      await Promise.all([response('PATCH', 500), clickText(page, save)]);
      await finishPending(page, toggle);
      const byScope = (a, b) => a.path.localeCompare(b.path) || (a.storeId ?? 0) - (b.storeId ?? 0);
      assert.deepEqual(patches.slice(start).sort(byScope), expected.sort(byScope));
      const next = patches.length;
      await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')]
        .some(el => /permissões pendentes/i.test(el.innerText)));
      assert.equal(await page.evaluate(() => window.successes), 0);
      assert.equal(await state(), true);
      assert.equal(await page.$eval(store, button => button.title), '9101');
      await afterPartial(user.id);
      await holdResponse(page, path, 'GET');
      await clickText(page, save);
      await finishPending(page, toggle);
      await page.waitForFunction(() => window.successes === 1);
      assert.deepEqual(patches.slice(next), [storeGrant], 'Retry must only send the missing scope.');
      await afterRetry(user.id);

      await failRead(user.id);
      await page.locator(toggle).click();
      await Promise.all([response('GET', 403), clickText(page, save)]);
      await page.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')]
        .some(el => el.innerText.includes('Recarregar')));
      assert.equal(await page.evaluate(() => window.successes), 1);
      assert.equal(await state(), false);
      assert.equal(await page.$eval(store, button => button.title), '9101');
      await assertLocked(page, toggle, save);
      await restoreRead(user.id);
      await Promise.all([response('GET', 200), clickText(page, 'Recarregar')]);
      await page.waitForFunction(label => [...document.querySelectorAll('button:disabled')]
        .some(el => el.textContent.trim() === label) && ![...document.querySelectorAll('[role="alert"]')]
        .some(el => el.innerText.includes('Recarregar')), {}, save);
      assert.equal(await page.$eval(toggle, el => el.matches(':disabled') || Boolean(el.closest('[inert]'))), false);
      assert.deepEqual(patches.slice(next + 1), [{ ...globalGrant, enable: false }]);
      assert.equal(await state(), false);
      assert.equal(await page.$eval(store, button => button.title), '9101');
      await legacyNotice(page);
      if (!modal) {
        await checkGlobalToggle(page);
        await checkUserSwitch(page, users);
        assert.equal(patches.length, next + 2, 'Draft edits and switches must not send writes.');
        await checkRemovedUsers(page, users, removeUser, patches);
      } else {
        await checkRemovalAfterCommit(page, users, removeUser, patches, revokeConcurrentGrant);
      }
    }
  });
}

module.exports = { runPermissionsJourney };
