// Load selected source files without booting an application or reading .env.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire, Module } = require('node:module');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'apps/api/package.json'));
const ts = apiRequire('typescript');

function loadSource(file, { aliases = {}, mocks = {} } = {}, cache = new Map()) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file);
  cache.set(file, mod);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod.require = (id) => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    let target = id.startsWith('.') ? path.resolve(path.dirname(file), id) : null;
    for (const [prefix, replacement] of Object.entries(aliases)) {
      if (id.startsWith(prefix)) target = path.resolve(root, replacement, id.slice(prefix.length));
    }
    if (target) {
      if (!target.startsWith(root+path.sep)) throw new Error(`Source import outside repository: ${id}`);
      for (const suffix of ['', '.ts', '/index.ts']) {
        const candidate = target + suffix;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return loadSource(candidate, { aliases, mocks }, cache);
        }
      }
    }
    throw new Error(`Import not allowed in documentation sandbox: ${id} (${file})`);
  };
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true, esModuleInterop: true },
  });
  mod._compile(compiled.outputText, file);
  return mod.exports;
}

function files(directory, predicate = () => true) {
  return fs.readdirSync(path.join(root, directory), { withFileTypes: true })
    .flatMap((entry) => entry.isDirectory()
      ? files(`${directory}/${entry.name}`, predicate)
      : predicate(entry.name) ? [`${directory}/${entry.name}`] : []).sort();
}

module.exports = { root, apiRequire, ts, loadSource, files };
