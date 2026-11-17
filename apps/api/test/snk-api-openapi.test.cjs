const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const { snkApiOpenApi } = require('../scripts/snk-api-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('the Sankhya export preserves the anonymous POST and dynamic query result without connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [await snkApiOpenApi(), await snkApiOpenApi()]);
  assert.deepEqual(spec, repeated);
  const route = '/api/snk-api/execute-query';
  assert.deepEqual(Object.keys(spec.paths), [route]);
  assert.deepEqual(Object.keys(spec.paths[route]), ['post']);
  const operation = spec.paths[route].post;
  assert.equal(operation.security, undefined);
  assert.match(operation.description, /sem JWT/);
  assert.deepEqual(Object.keys(operation.responses), ['201', '400', '401', '404', '500']);
  const ajv = new Ajv({ strict: false, allErrors: true });
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const response of Object.values(operation.responses)) compile(response.content['application/json'].schema);
  const input = compile(operation.requestBody.content['application/json'].schema);
  assert.equal(input({ sql: 'SELECT 1' }), true);
  assert.equal(input({ sql: '     ' }), true);
  assert.equal(input({ sql: '1234' }), false);
  assert.equal(input({}), false);
  const result = compile(operation.responses['201'].content['application/json'].schema);
  assert.equal(result({ meta: [], rows: [], objects: [] }), true);
  assert.equal(result({ meta: [{ name: 'VALUE', order: 1, userType: 'CUSTOM' }],
    rows: [[{ nested: true }]], objects: [{ VALUE: { nested: true } }], timeQuery: '1ms' }), true);
  assert.equal(result({ meta: [], rows: {}, objects: [] }), false);
  assert.equal(result({ meta: [], rows: [] }), false);
});
