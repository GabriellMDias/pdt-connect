const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { root } = require('./runtime.cjs');
const { componentExample } = require('./source.cjs');
const owner = 'apps/web/src/components/inputs/DefaultButton.tsx';
const example = { label: 'Controlled action', source: 'apps/web/test/components/button.example.tsx', export: 'ButtonExample' };

test('component documentation reads the actual example and preserves normalized source without evaluating it', () => {
  const result = componentExample(owner, example);
  assert.equal(result.code, fs.readFileSync(path.join(root, example.source), 'utf8').replace(/\r\n/g, '\n').trimEnd());
  assert.match(result.code, /useState/);
  assert.equal(componentExample(owner, { label: 'Legacy snippet', code: '<DefaultButton />' }).code, '<DefaultButton />');
});
test('examples reject traversal, cross-app paths, ambiguous content, missing exports and incorrect owners', () => {
  for (const source of ['../../.env', 'apps/web/test/components/../../src/main.tsx', 'apps/mobile/test/components/button.example.tsx', 'C:/example.tsx']) {
    assert.throws(() => componentExample(owner, { ...example, source }), /owned test/);
  }
  assert.throws(() => componentExample(owner, { ...example, code: 'stale copy' }), /cannot coexist/);
  assert.throws(() => componentExample(owner, { ...example, export: 'Removed' }), /missing component export/);
  assert.throws(() => componentExample('apps/web/src/components/inputs/DefaultInput.tsx', example), /directly import/);
  assert.throws(() => componentExample(owner, { label: 'Empty' }), /provide inline code/);
  assert.throws(() => componentExample('apps/mobile/src/components/button.tsx', example), /only for Web/);
});
