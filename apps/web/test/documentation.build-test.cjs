const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { test } = require('node:test');

const web = resolve(__dirname, '..');
const repository = resolve(web, '../..');

test('the default product artifact excludes the documentation portal and its reference corpus', { timeout: 120000 }, async () => {
  const { build } = await import('vite');
  const bundle = await build({
    root: web,
    logLevel: 'error',
    build: { write: false },
  });
  for (const file of bundle.output) {
    assert.doesNotMatch(file.fileName, /(?:^|\/)(?:docs|documentation|references)(?:\/|[-.])/);
    const content = file.type === 'chunk' ? file.code : String(file.source);
    assert.doesNotMatch(content, /\/docs\/_data\/|data-pdt-component-examples|data-grid-keyboard-fixture|data-grid-focus-fixture|docs-table-catalog|gridDeleteFixture|multiSelectStateFixture/);
  }
  assert.ok(bundle.output.some(file => file.type === 'chunk' &&
    Object.keys(file.modules).some(id => id.endsWith('/src/main.tsx'))));
});

test('product builds reject direct imports of portal, generated references and synthetic examples', { timeout: 120000 }, async () => {
  const { build } = await import('vite');
  const inputs = [
    resolve(web, 'src/documentation/main.tsx'),
    resolve(repository, 'docs/references/database/schema.json'),
    resolve(web, 'test/components.fixture.tsx'),
    resolve(web, 'test/components/grid-form-delete.fixture.tsx'),
    resolve(web, 'test/components/grid-form-focus.fixture.tsx'),
    resolve(web, 'test/components/grid-form-keyboard.fixture.tsx'),
    resolve(web, 'test/components/multi-select-state.fixture.tsx'),
  ];
  for (const input of inputs) {
    await assert.rejects(build({
      root: web,
      logLevel: 'silent',
      build: { write: false, minify: false, rollupOptions: { input } },
    }), /Documentação interna importada no build do produto/);
  }
});

test('the documentation mode accepts only its local development entry point', async () => {
  const { build, preview } = await import('vite');
  await assert.rejects(build({
    root: web, mode: 'documentation', logLevel: 'silent', build: { write: false },
  }), /Use pnpm docs:serve/);
  await assert.rejects(async () => {
    const server = await preview({
      root: web, mode: 'documentation', logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 },
    });
    await server.close();
  }, /Use pnpm docs:serve/);
});
