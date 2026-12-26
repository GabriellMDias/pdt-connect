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
    '/api/parameters': { get: [200, 400, 401, 403, 500] },
    '/api/parameters/{code}': { get: [200, 400, 401, 403, 404, 409, 500], patch: [200, 400, 401, 403, 404, 409, 500] },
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
      const selectors = operation.parameters.filter(parameter => parameter.in === 'query' && parameter.name === 'storeId');
      assert.equal(selectors.length, method === 'get' ? 1 : 0);
      if (method === 'get') {
        const [{ required, schema }] = selectors;
        assert.equal(required, false);
        assert.equal(schema.type, 'integer');
        assert.equal(schema.minimum, 1);
        assert.equal(schema.maximum, 2147483647);
        const accepts = compile(schema);
        for (const id of [1, 2147483647]) assert.equal(accepts(id), true);
        for (const id of [null, 0, -1, 1.1, 2147483648]) assert.equal(accepts(id), false);
      }
    }
  }
  assert.match(spec.paths['/api/parameters/{code}'].patch.responses['409'].description, /tenantKey.*storeId/);
  const notFound = compile(spec.paths['/api/parameters/{code}'].get.responses[404].content['application/json'].schema);
  const missingDefinition = { statusCode: 404, message: 'Missing definition' };
  assert.equal(notFound(missingDefinition), true);
  assert.equal(notFound({ ...missingDefinition, code: 'parameter_value_not_set' }), true);
  assert.equal(notFound({ ...missingDefinition, code: 'unknown' }), false);
  const conflict = compile(spec.paths['/api/parameters/{code}'].get.responses[409].content['application/json'].schema);
  const invalidValue = { statusCode: 409, message: 'Invalid stored value', code: 'parameter_invalid_json', source: 'GLOBAL' };
  for (const field of Object.keys(invalidValue)) {
    const partial = { ...invalidValue };
    delete partial[field];
    assert.equal(conflict(partial), false, field + ' must be required');
  }
  for (const invalid of [{ code: 'parameter_value_not_set' }, { code: 'unknown' }, { source: null }, { source: 'OTHER' }]) {
    assert.equal(conflict({ ...invalidValue, ...invalid }), false);
  }
  const effective = compile({ $ref: '#/components/schemas/ParameterEffectiveEntity' });
  assert.equal(Object.hasOwn(spec.components.schemas.ParameterEffectiveEntity.properties, 'valueError'), false);
  const entry = { code: 'SYNTHETIC_JSON', type: 'JSON', scope: 'BOTH', source: 'GLOBAL', value: null };
  for (const value of [null, 2, true, false, 'text', [1, null, { nested: true }], { value: [false] }]) assert.equal(effective({ ...entry, value }), true);
  assert.equal(effective({ ...entry, source: null }), false);
  assert.equal(effective({ ...entry, type: 'UNKNOWN' }), false);
  const missing = { ...entry }; delete missing.value; assert.equal(effective(missing), false);
  const list = compile({ $ref: '#/components/schemas/ParameterListEntity' });
  const listed = { ...entry, description: 'Synthetic', group: null, groupName: null };
  assert.equal(list({ ...listed, source: null }), true);
  assert.equal(list(listed), true);
  for (const [type, valueError] of [['JSON', 'parameter_invalid_json'], ['INT', 'parameter_invalid_integer']]) {
    for (const source of ['GLOBAL', 'STORE']) {
      assert.equal(conflict({ ...invalidValue, code: valueError, source }), true);
      assert.equal(list({ ...listed, type, source, valueError }), true);
    }
  }
  for (const valueError of ['unknown', 'parameter_value_not_set', null]) {
    assert.equal(list({ ...listed, valueError }), false);
  }
  const input = compile(spec.paths['/api/parameters/{code}'].patch.requestBody.content['application/json'].schema);
  assert.equal(input({ value: 'true' }), true);
  for (const storeId of [null, 1, 2147483647]) assert.equal(input({ value: '{"nested":true}', storeId }), true);
  for (const body of [{}, { value: true }, { value: {} }, { value: '' }]) assert.equal(input(body), false);
  for (const storeId of [0, -1, 1.1, 2147483648, true, '1', [1], {}]) {
    assert.equal(input({ value: '1', storeId }), false);
  }
  const description = spec.paths['/api/parameters'].get.description;
  const words = new Set(description.match(/[\w-]+(?:\.[\w-]+)*/g));
  for (const code of ['SMTP_PASSWORD', 'WEATHER_API_KEY', 'sankhya.password', 'sankhya.client_secret',
    'sankhya.x-token', 'backup.gdrive.client_secret', 'backup.gdrive.refresh_token']) {
    assert.ok(words.has(code), 'Missing masked parameter in list description: ' + code);
  }
  const patch = spec.paths['/api/parameters/{code}'].patch;
  assert.match(patch.description, /dre\.prov_perda_secos.*ponto ou vírgula/);
  assert.equal(patch.responses['201'], undefined);
});
