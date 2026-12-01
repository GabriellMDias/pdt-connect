const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const puppeteer = require('../../api/node_modules/puppeteer');

async function clickText(page, text) {
  const candidates = await page.$$('button');
  for (const button of candidates) {
    if ((await button.evaluate((b) => b.textContent.trim())) === text && await button.isVisible()) {
      await button.evaluate((b) => b.scrollIntoView({ block: 'center' }));
      await page.waitForFunction((b) => {
        const box = b.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x+box.width/2, box.y+box.height/2);
        return !b.disabled && (hit === b || b.contains(hit));
      }, {}, button);
      await button.click(); return;
    }
  }
  throw new Error(`Button not found: ${text}`);
}

async function withApiBrowser({ app, markup, bundle, name, startPath = '/' }, action) {
  await app.listen(0, '127.0.0.1');
  const apiPort = app.getHttpServer().address().port;
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      const proxy = http.request({ host: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: req.headers }, (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
      proxy.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(proxy); return;
    }
    if (req.url === '/bundle.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(bundle); return; }
    if (new URL(req.url, 'http://127.0.0.1').pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset="utf-8">${markup}<script src="/bundle.js"></script>`); return; }
    res.writeHead(404); res.end();
  });
  let browser, page;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
    });
    const origin = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(origin+'/')).status, 200);
    browser = await puppeteer.launch({ headless: true, args: ['--no-proxy-server'] });
    page = await browser.newPage();
    await page.bringToFront();
    page.setDefaultTimeout(30000); await page.setViewport({ width: 1440, height: 1000 });
    const errors = []; page.on('pageerror', (error) => errors.push(error.message));
    // Forward actual requests through Node: some managed Windows Chromium builds
    // cannot reach loopback sockets. Responses still come from the real HTTP API.
    const transportErrors = [];
    await page.setRequestInterception(true);
    page.on('request', async (req) => {
      const url = new URL(req.url());
      if (url.protocol === 'data:') {
        await req.continue();
        return;
      }
      if (url.origin !== origin) {
        transportErrors.push('Unexpected external origin: ' + url.origin);
        await req.abort();
        return;
      }
      try {
        const response = await fetch(req.url(), { method: req.method(), headers: req.headers(),
          body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData() });
        const headers = Object.fromEntries(response.headers);
        for (const key of ['content-encoding', 'content-length', 'transfer-encoding', 'connection']) delete headers[key];
        await req.respond({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
      } catch { transportErrors.push('Fixture HTTP forwarding failed'); if (!req.isInterceptResolutionHandled()) await req.abort(); }
    });
    const pending = new Set();
    page.on('request', (r) => pending.add(r.url()));
    page.on('requestfinished', (r) => pending.delete(r.url()));
    page.on('requestfailed', (r) => pending.delete(r.url()));
    console.log('Browser fixture: loading the real API/client journey.');
    try { await page.goto(origin + startPath, { waitUntil: 'domcontentloaded' }); }
    catch (e) { throw new Error(`${e.message}; pending fixture URLs: ${[...pending].join(', ')}; browser errors: ${errors.join(', ')}`); }
    await action(page, origin);
    assert.deepEqual(errors, []);
    assert.deepEqual(transportErrors, []);
  } catch (error) {
    if (page && !page.isClosed()) {
      const target = path.resolve(__dirname, '../../../.temp', name + '.png');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      await page.screenshot({ path: target, fullPage: true });
    }
    throw error;
  } finally {
    try { await browser?.close(); }
    finally {
      server.closeAllConnections();
      if (server.listening) await new Promise((resolve) => server.close(resolve));
    }
  }
}

module.exports = { clickText, withApiBrowser };
