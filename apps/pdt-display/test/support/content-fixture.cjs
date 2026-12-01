const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { loadSource } = require('../../../../scripts/documentation/runtime.cjs');
const { sqliteAdapter } = require('../../../../scripts/testing/sqlite.cjs');

const credential = Object.freeze({
  displayId: '40000000-0000-4000-8000-000000000001',
  deviceIdentifier: 'fixture-tv',
  deviceToken: 'fixture-device-token',
  name: null,
  linkedAt: null,
});
const authorization = `Bearer ${credential.deviceToken}`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function fileSystem(root, origin) {
  class Entry {
    constructor(...parts) {
      this.uri = path.resolve(...parts.map((part) => part instanceof Entry ? part.uri : part));
      const relative = path.relative(root, this.uri);
      assert(!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
    }
    get exists() { return fs.existsSync(this.uri); }
  }

  class Directory extends Entry {
    create() { fs.mkdirSync(this.uri, { recursive: true }); }
    list() {
      return fs.readdirSync(this.uri, { withFileTypes: true }).map((entry) => {
        const Type = entry.isDirectory() ? Directory : File;
        return new Type(this, entry.name);
      });
    }
  }

  class File extends Entry {
    get size() { return this.exists ? fs.statSync(this.uri).size : 0; }
    async text() { return fs.readFileSync(this.uri, 'utf8'); }
    write(content) { fs.writeFileSync(this.uri, content); }
    delete() { fs.unlinkSync(this.uri); }
    copy(destination) { fs.copyFileSync(this.uri, destination.uri); }
    move(destination) { fs.renameSync(this.uri, destination.uri); }
    static async downloadFileAsync(url, target, { headers }) {
      assert.equal(new URL(url).origin, origin);
      const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Falha no download da fixture (${response.status})`);
      }
      target.write(Buffer.from(await response.arrayBuffer()));
      return target;
    }
  }

  const capacity = {
    document: new Directory(root),
    totalDiskSpace: 1024 ** 3,
    availableDiskSpace: 512 * 1024 ** 2,
  };
  return { File, Directory, Paths: capacity };
}

async function createContentFixture(t, { apiUrl } = {}) {
  if (apiUrl !== undefined) {
    const url = new URL(apiUrl);
    assert.equal(url.protocol, 'http:');
    assert.equal(url.hostname, '127.0.0.1');
    assert.ok(url.port);
    assert.equal(url.pathname, '/api');
    assert.equal(url.username + url.password + url.search + url.hash, '');
  }
  const temporaryRoot = fs.realpathSync(tmpdir());
  const root = fs.mkdtempSync(path.join(temporaryRoot, 'pdt-display-content-'));
  const requests = [];
  const unexpected = [];
  const downloads = new Map();
  let manifest;
  let server;
  let db;
  t.after(async () => {
    try {
      if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    } finally {
      try { db?.close(); }
      finally {
        assert.equal(path.dirname(fs.realpathSync(root)), temporaryRoot);
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
    assert.deepEqual(unexpected, [], 'Only the synthetic Display HTTP routes may be used');
  });

  if (apiUrl === undefined) {
    server = createServer((request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      requests.push(url);
      if (request.method !== 'GET' || request.headers.authorization !== authorization) {
        unexpected.push('Unexpected method or credential');
        response.writeHead(403).end();
        return;
      }
      if (url.pathname === '/api/displays/content/manifest') {
        response.setHeader('Content-Type', 'application/json');
        if (!manifest) {
          response.writeHead(503).end(JSON.stringify({ code: 'fixture_unavailable', message: 'Fixture indisponível' }));
          return;
        }
        response.end(JSON.stringify(manifest));
        return;
      }
      if (downloads.has(url.pathname)) {
        const bytes = downloads.get(url.pathname);
        if (bytes === null) response.writeHead(503).end();
        else response.end(bytes);
        return;
      }
      unexpected.push(url.pathname);
      response.writeHead(404).end();
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  const origin = apiUrl ? new URL(apiUrl).origin : `http://127.0.0.1:${server.address().port}`;
  const nativeFiles = fileSystem(root, origin);
  const databaseFile = path.join(root, 'pdt-display-products.db');

  function openApp() {
    db = new DatabaseSync(databaseFile);
    const database = sqliteAdapter(db);
    const options = {
      mocks: {
        'expo-constants': { expoConfig: { extra: { API_URL: `${origin}/api` } } },
        'expo-file-system': nativeFiles,
        'expo-sqlite': {
          openDatabaseAsync: async (name) => {
            assert.equal(name, path.basename(databaseFile));
            return database;
          },
        },
        '../../modules/pdt-display-device-health': {
          sha256File: async (uri) => sha256(fs.readFileSync(new nativeFiles.File(uri).uri)),
        },
      },
    };
    const cache = new Map();
    const load = (name) => loadSource(`apps/pdt-display/src/${name}.ts`, options, cache);
    return {
      sync: load('content/content-sync'),
      store: load('content/content-store'),
      products: load('content/product-database'),
      activation: load('content/content-activation'),
      player: load('player/player-domain'),
      telemetry: load('player/player-telemetry'),
      storage: load('storage/index'),
    };
  }

  return {
    requests,
    setManifest(value) { assert(server, 'Real API fixtures do not accept synthetic responses'); manifest = value; },
    setDownload(url, bytes) { assert(server, 'Real API fixtures do not accept synthetic downloads'); downloads.set(`/api${url}`, bytes); },
    get db() { return db; },
    openApp() {
      db?.close();
      return openApp();
    },
  };
}

module.exports = { createContentFixture, credential, sha256 };
