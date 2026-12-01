const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { parametersOpenApi } = require('../scripts/parameters-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('parameters export effective JSON values, nullable list state and the textual input without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await parametersOpenApi(), await parametersOpenApi()]);
  assert.deepEqual(spec, repeated);
  const expected = {
    '/api/parameters': { get: [200, 401, 403, 500] },
    '/api/parameters/{code}': { get: [200, 401, 403, 404, 500], patch: [200, 400, 401, 403, 404, 500] },
  };
  const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, statuses] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      assert.deepEqual(Object.keys(operation.responses), statuses.map(String));
      for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
    }
  }
  const effective = compile({ $ref: '#/components/schemas/ParameterEffectiveEntity' });
  const entry = { code: 'SYNTHETIC_JSON', type: 'JSON', scope: 'BOTH', source: 'GLOBAL', value: null };
  for (const value of [null, 2, true, false, 'text', [1, null, { nested: true }], { value: [false] }]) assert.equal(effective({ ...entry, value }), true);
  assert.equal(effective({ ...entry, source: null }), false);
  assert.equal(effective({ ...entry, type: 'UNKNOWN' }), false);
  const missing = { ...entry }; delete missing.value; assert.equal(effective(missing), false);
  const list = compile({ $ref: '#/components/schemas/ParameterListEntity' });
  assert.equal(list({ ...entry, source: null, description: 'Synthetic', group: null, groupName: null }), true);
  const input = compile(spec.paths['/api/parameters/{code}'].patch.requestBody.content['application/json'].schema);
  assert.equal(input({ value: 'true', storeId: 1 }), true);
  assert.equal(input({ value: '{"nested":true}', storeId: null }), true);
  for (const body of [{}, { value: true }, { value: {} }, { value: '' }, { value: '1', storeId: '1' }]) assert.equal(input(body), false);
  assert.match(spec.paths['/api/parameters'].get.description, /SMTP_PASSWORD e WEATHER_API_KEY/);
  assert.equal(spec.paths['/api/parameters/{code}'].patch.responses['201'], undefined);
});
