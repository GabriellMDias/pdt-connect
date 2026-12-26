const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { dreResultsOpenApi } = require('../scripts/dre-results-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('DRE aggregate reads generate a stable contract from the controller without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await dreResultsOpenApi(), await dreResultsOpenApi()]);
  assert.deepEqual(spec, repeated);
  assert.deepEqual(Object.keys(spec.paths).sort(), [
    '/api/dre/consolidated-dre', '/api/dre/not-consolidated-dre', '/api/dre/unified',
  ]);
  const ajv = new Ajv({ strict: false });
  for (const suffix of ['not-consolidated-dre', 'unified']) {
    assert.match(spec.paths['/api/dre/' + suffix].get.description, /dre\.prov_perda_secos.*500/);
  }
  for (const methods of Object.values(spec.paths)) {
    assert.deepEqual(Object.keys(methods), ['get']);
    const { get } = methods;
    assert.ok(get.summary);
    assert.deepEqual(get.security, [{ bearer: [] }]);
    assert.ok(get.parameters.every(param => param.in === 'query'));
    assert.deepEqual(get.parameters.map(param => param.name).sort(), ['costCenterId', 'finalDate', 'initialDate', 'storeId']);
    assert.deepEqual(get.parameters.filter(param => param.required).map(param => param.name).sort(),
      ['finalDate', 'initialDate', 'storeId']);
    for (const param of get.parameters.filter(param => param.name.endsWith('Id'))) {
      assert.equal(param.style, 'form');
      assert.equal(param.explode, true);
      assert.equal(param.schema.type, 'array');
    }
    assert.deepEqual(Object.keys(get.responses).sort(), ['200', '400', '401', '403', '500']);
    for (const response of Object.values(get.responses)) {
      ajv.compile({ ...response.content['application/json'].schema, components: spec.components });
    }
  }
});
