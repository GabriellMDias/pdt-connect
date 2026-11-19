const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { dailyResultConfigOpenApi } = require('../scripts/daily-result-config-openapi.cjs');
const { withoutConnections } = require('./support/openapi-contract.cjs');

test('daily result configuration exports six operations without opening connections', async () => {
  const [spec, repeated] = await withoutConnections(async () => [
    await dailyResultConfigOpenApi(), await dailyResultConfigOpenApi(),
  ]);
  assert.deepEqual(spec, repeated);
  const root = '/api/dre/daily-result-config';
  const expected = {
    [root]: { get: 200, post: 201 },
    [root + '/vrmaster-dre-options']: { get: 200 },
    [root + '/seed-default']: { post: 201 },
    [root + '/{id}']: { patch: 200, delete: 200 },
  };
  assert.deepEqual(Object.keys(spec.paths).sort(), Object.keys(expected).sort());
  const ajv = new Ajv({ strict: false });
  addFormats(ajv);
  const compile = schema => ajv.compile({ ...schema, components: spec.components });
  for (const [route, methods] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(spec.paths[route]).sort(), Object.keys(methods).sort());
    for (const [method, success] of Object.entries(methods)) {
      const operation = spec.paths[route][method];
      assert.ok(operation.summary);
      assert.deepEqual(operation.security, [{ bearer: [] }]);
      for (const status of [success, 401, 403]) {
        assert.ok(operation.responses[status]?.content['application/json'].schema);
      }
      for (const response of Object.values(operation.responses)) {
        compile(response.content['application/json'].schema);
      }
      for (const media of Object.values(operation.requestBody?.content ?? {})) compile(media.schema);
    }
  }
  assert.equal(spec.paths[root].get.parameters[0].name, 'includeInactive');
  const properties = spec.components.schemas.DailyResultLineConfigEntity.properties;
  const format = compile(properties.format);
  assert.equal(format(null), true);
  assert.equal(format('money'), true);
  assert.equal(format('currency'), false);
  const style = compile(properties.styleConfig);
  for (const value of [null, {}, ['synthetic'], 'synthetic', 0, false]) {
    assert.equal(style(value), true);
  }
});
